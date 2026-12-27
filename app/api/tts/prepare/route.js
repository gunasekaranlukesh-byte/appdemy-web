// POST /api/tts/prepare — a lesson registers all of its lines. Body: { lang, texts: string[] }.
// Missing lines join the free recording queue. Returns { ready, total } so the lesson only
// switches to the recorded voice once every line exists (no voice changes mid-lesson).
import { getRequestUser, getSupabaseAdmin } from '../../../../lib/server-auth'
import { TTS_MAX_CHARS, normLang, ttsPath } from '../../../../lib/tts'

export const dynamic = 'force-dynamic'

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

export async function POST(request) {
  try {
    const { user } = await getRequestUser(request)
    if (!user) return json({ error: 'Please log in' }, 401)
    const body = await request.json().catch(() => ({}))
    const lang = normLang(body.lang)
    const texts = [...new Set((Array.isArray(body.texts) ? body.texts : []).map((t) => String(t || '').trim()).filter((t) => t && t.length <= TTS_MAX_CHARS))].slice(0, 400)
    if (!texts.length) return json({ ready: 0, total: 0 })

    const db = getSupabaseAdmin()
    const rows = texts.map((text) => ({ path: ttsPath(lang, text), lang, text }))
    await db.from('tts_queue').upsert(rows, { onConflict: 'path', ignoreDuplicates: true })
    const { data } = await db.from('tts_queue').select('path,status').in('path', rows.map((r) => r.path))
    const ready = (data || []).filter((r) => r.status === 'done').length
    return json({ ready, total: rows.length })
  } catch (e) {
    console.error('tts prepare error', e)
    return json({ ready: 0, total: 0, error: 'unavailable' }, 200)
  }
}
