// POST /api/tts/prepare — a lesson registers all of its lines. Body: { lang, texts: string[] }.
// Missing lines join the recording queue. With ElevenLabs (paid credits, fast) the missing lines are also
// recorded right away, a few at a time, within this request. Returns { ready, total, provider };
// the lesson only switches to the recorded voice once every line exists (no voice change mid-lesson).
import { getRequestUser, getSupabaseAdmin } from '../../../../lib/server-auth'
import { TTS_MAX_CHARS, normLang, ttsConfig, ttsPath, recordLine, QuotaError } from '../../../../lib/tts'

export const dynamic = 'force-dynamic'
export const fetchCache = 'force-no-store'
export const maxDuration = 60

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
    const cfg = await ttsConfig(db)
    const rows = texts.map((text) => ({ path: ttsPath(cfg, lang, text), lang, text }))
    const up = await db.from('tts_queue').upsert(rows, { onConflict: 'path', ignoreDuplicates: true })
    if (up.error) console.error('tts prepare enqueue failed', up.error.message)

    const status = async () => {
      const { data, error } = await db.from('tts_queue').select('path,lang,text,status,attempts').in('path', rows.map((r) => r.path))
      if (error) console.error('tts prepare read failed', error.message)
      return data || []
    }
    let list = await status()

    if (cfg.provider === 'elevenlabs') {
      const started = Date.now()
      const todo = list.filter((r) => r.status === 'pending' && (r.attempts || 0) < 5)
      let quota = false
      while (todo.length && !quota && Date.now() - started < 45000) {
        const batch = todo.splice(0, 2) // ElevenLabs Starter allows 3 recordings at once; leave room for the nightly job
        await Promise.all(batch.map((r) => recordLine(db, cfg, r).catch((e) => { if (e instanceof QuotaError) quota = true })))
      }
      list = await status()
    }

    const ready = list.filter((r) => r.status === 'done').length
    return json({ ready, total: rows.length, provider: cfg.provider })
  } catch (e) {
    console.error('tts prepare error', e)
    return json({ ready: 0, total: 0, error: 'unavailable' }, 200)
  }
}
