// POST /api/tts — recorded teacher voice for one lesson line. Body: { text, lang }.
// 200 audio when the line is recorded; 202 when it is queued for recording.
import { getRequestUser, getSupabaseAdmin } from '../../../lib/server-auth'
import { TTS_BUCKET, TTS_MAX_CHARS, normLang, ttsConfig, ttsPath } from '../../../lib/tts'

export const dynamic = 'force-dynamic'
export const fetchCache = 'force-no-store'

const json = (body, status) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}))
    const lang = normLang(body.lang)
    const text = String(body.text || '').trim()
    if (!text) return json({ error: 'No text' }, 400)
    if (text.length > TTS_MAX_CHARS) return json({ error: `Text longer than ${TTS_MAX_CHARS} characters` }, 400)

    const db = getSupabaseAdmin()
    const cfg = await ttsConfig(db)
    const path = ttsPath(cfg, lang, text)
    const cached = await db.storage.from(TTS_BUCKET).download(path)
    if (cached.data) {
      return new Response(Buffer.from(await cached.data.arrayBuffer()), { status: 200, headers: { 'Content-Type': cfg.mime, 'Cache-Control': 'private, max-age=31536000, immutable' } })
    }
    // Already-recorded lines are public lesson audio (no login needed, so an expired session never
    // drops a lesson back to the device voice). Queueing a new recording spends credits, so that needs a login.
    const { user } = await getRequestUser(request)
    if (!user) return json({ error: 'Please log in' }, 401)
    const { error } = await db.from('tts_queue').upsert({ path, lang, text }, { onConflict: 'path', ignoreDuplicates: true })
    if (error) console.error('tts enqueue failed', error.message)
    return json({ queued: true }, 202)
  } catch (e) {
    console.error('tts error', e)
    return json({ error: 'Voice is unavailable right now' }, 502)
  }
}
