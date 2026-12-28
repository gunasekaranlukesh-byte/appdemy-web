// GET/POST /api/admin/ai-settings — admins configure the AI teacher and its API keys.
// Keys are write-only: they're stored server-side and never sent back to the browser.
import { getRequestUser, getSupabaseAdmin } from '../../../../lib/server-auth'
import { DEFAULT_AI_SETTINGS, getAiSettings, getSecret } from '../../../../lib/tutor-context'

export const dynamic = 'force-dynamic'

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
const SECRET_NAMES = ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'ELEVENLABS_API_KEY']
const KEY_LABEL = { GEMINI_API_KEY: 'Gemini', ANTHROPIC_API_KEY: 'Claude', ELEVENLABS_API_KEY: 'ElevenLabs' }
const PROVIDERS = ['claude', 'gemini', 'both']
const LESSON_MODELS = ['eleven_v4', 'eleven_v3', 'eleven_multilingual_v2', 'eleven_flash_v2_5']
const SCOPES = ['syllabus', 'chapter']

async function requireAdmin(request) {
  const { user, profile } = await getRequestUser(request)
  if (!user || !profile || !['admin', 'super_admin'].includes(profile.role)) return null
  return { user, profile }
}

async function keyStatus(db) {
  const out = {}
  for (const name of SECRET_NAMES) {
    const { value, source } = await getSecret(name, db)
    out[name] = { configured: !!value, source, last4: value ? value.slice(-4) : null }
  }
  return out
}

async function testKey(name, value) {
  try {
    if (name === 'GEMINI_API_KEY') {
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/auth_tokens', {
        method: 'POST',
        headers: { 'x-goog-api-key': value, 'Content-Type': 'application/json' },
        body: JSON.stringify({ uses: 1, expireTime: new Date(Date.now() + 2 * 60 * 1000).toISOString(), newSessionExpireTime: new Date(Date.now() + 60 * 1000).toISOString() }),
      })
      const b = await r.json().catch(() => ({}))
      return r.ok && b.name ? { ok: true } : { ok: false, message: b?.error?.message || `Gemini returned ${r.status}` }
    }
    if (name === 'ANTHROPIC_API_KEY') {
      const r = await fetch('https://api.anthropic.com/v1/models?limit=1', { headers: { 'x-api-key': value, 'anthropic-version': '2023-06-01' } })
      const b = await r.json().catch(() => ({}))
      return r.ok ? { ok: true } : { ok: false, message: b?.error?.message || `Anthropic returned ${r.status}` }
    }
    if (name === 'ELEVENLABS_API_KEY') {
      const r = await fetch('https://api.elevenlabs.io/v1/models', { headers: { 'xi-api-key': value } })
      const b = await r.json().catch(() => ({}))
      return r.ok ? { ok: true } : { ok: false, message: b?.detail?.message || `ElevenLabs returned ${r.status}` }
    }
  } catch (e) {
    return { ok: false, message: e.message }
  }
  return { ok: false, message: 'Unknown key' }
}

export async function GET(request) {
  if (!(await requireAdmin(request))) return json({ error: 'Admins only' }, 403)
  const db = getSupabaseAdmin()
  return json({ settings: await getAiSettings(db), keys: await keyStatus(db) })
}

export async function POST(request) {
  const auth = await requireAdmin(request)
  if (!auth) return json({ error: 'Admins only' }, 403)
  const db = getSupabaseAdmin()
  const body = await request.json().catch(() => ({}))

  // Test a saved (or newly typed) key without saving it
  if (body.test && SECRET_NAMES.includes(body.test)) {
    const value = body.value || (await getSecret(body.test, db)).value
    if (!value) return json({ ok: false, message: 'No key saved yet' })
    return json(await testKey(body.test, value))
  }

  // Save / remove keys
  if (body.secrets && typeof body.secrets === 'object') {
    for (const [name, value] of Object.entries(body.secrets)) {
      if (!SECRET_NAMES.includes(name)) continue
      if (value === null) {
        await db.from('app_secrets').delete().eq('name', name)
      } else if (typeof value === 'string' && value.trim().length >= 20) {
        const check = await testKey(name, value.trim())
        if (!check.ok) return json({ error: `That ${KEY_LABEL[name]} key didn't work: ${check.message}` }, 400)
        await db.from('app_secrets').upsert({ name, value: value.trim(), updated_at: new Date().toISOString(), updated_by: auth.user.id })
      } else {
        return json({ error: 'That key looks too short' }, 400)
      }
    }
  }

  // Save settings
  if (body.settings && typeof body.settings === 'object') {
    const cur = await getAiSettings(db)
    const s = body.settings
    const next = {
      ...DEFAULT_AI_SETTINGS,
      ...cur,
      ...(PROVIDERS.includes(s.provider) ? { provider: s.provider } : {}),
      ...(SCOPES.includes(s.scope) ? { scope: s.scope } : {}),
      ...(typeof s.geminiModel === 'string' && /^[a-z0-9.\-]+$/i.test(s.geminiModel) ? { geminiModel: s.geminiModel } : {}),
      ...(typeof s.geminiVoice === 'string' && /^[A-Za-z]+$/.test(s.geminiVoice) ? { geminiVoice: s.geminiVoice } : {}),
      ...(Number.isFinite(+s.liveDailyFree) ? { liveDailyFree: Math.max(0, Math.min(100, +s.liveDailyFree)) } : {}),
      ...(Number.isFinite(+s.liveDailyPaid) ? { liveDailyPaid: Math.max(0, Math.min(500, +s.liveDailyPaid)) } : {}),
      ...(Number.isFinite(+s.liveMinutes) ? { liveMinutes: Math.max(2, Math.min(30, +s.liveMinutes)) } : {}),
      ...(LESSON_MODELS.includes(s.lessonModel) ? { lessonModel: s.lessonModel } : {}),
      ...(typeof s.lessonVoiceEn === 'string' && /^[A-Za-z0-9]{0,40}$/.test(s.lessonVoiceEn.trim()) ? { lessonVoiceEn: s.lessonVoiceEn.trim() } : {}),
      ...(typeof s.lessonVoiceTa === 'string' && /^[A-Za-z0-9]{0,40}$/.test(s.lessonVoiceTa.trim()) ? { lessonVoiceTa: s.lessonVoiceTa.trim() } : {}),
    }
    await db.from('app_settings').upsert({ key: 'ai_teacher', value: next, updated_at: new Date().toISOString(), updated_by: auth.user.id })
  }

  return json({ settings: await getAiSettings(db), keys: await keyStatus(db) })
}
