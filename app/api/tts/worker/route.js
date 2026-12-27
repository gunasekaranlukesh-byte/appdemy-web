// GET /api/tts/worker — records queued lesson lines within the Gemini free allowance.
// Runs nightly from Vercel Cron (vercel.json), just after Google resets daily quotas (midnight Pacific).
// It records one line at a time with a gap between calls and stops at the first quota error,
// so it never pays anything; remaining lines carry over to the next night.
// If CRON_SECRET is set in Vercel, only Vercel Cron (or a caller with that secret) can run it.
import { getSupabaseAdmin } from '../../../../lib/server-auth'
import { getSecret } from '../../../../lib/tutor-context'
import { synthesize, saveAudio, QuotaError } from '../../../../lib/tts'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

const GAP_MS = Number(process.env.TTS_GAP_MS || 21000) // ~3 requests a minute
const BUDGET_MS = 270000
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export async function GET(request) {
  const secret = process.env.CRON_SECRET
  if (secret && request.headers.get('authorization') !== `Bearer ${secret}`) return json({ error: 'unauthorized' }, 401)

  const started = Date.now()
  const db = getSupabaseAdmin()
  const { value: apiKey } = await getSecret('GEMINI_API_KEY', db)
  if (!apiKey) return json({ error: 'No Gemini API key configured' }, 503)

  let done = 0, failed = 0, stoppedBy = 'queue empty'
  while (Date.now() - started < BUDGET_MS - GAP_MS) {
    const { data: next } = await db.from('tts_queue').select('path,lang,text,attempts').eq('status', 'pending').lt('attempts', 5)
      .order('created_at', { ascending: true }).limit(1).maybeSingle()
    if (!next) { stoppedBy = 'queue empty'; break }
    try {
      const audio = await synthesize(apiKey, next.text, next.lang)
      await saveAudio(db, next.path, audio)
      await db.from('tts_queue').update({ status: 'done', done_at: new Date().toISOString(), last_error: null }).eq('path', next.path)
      done++
    } catch (e) {
      if (e instanceof QuotaError) { stoppedBy = 'free allowance used up for now'; break }
      failed++
      const attempts = next.attempts + 1
      await db.from('tts_queue').update({ attempts, last_error: String(e.message).slice(0, 300), status: attempts >= 5 ? 'failed' : 'pending' }).eq('path', next.path)
    }
    await sleep(GAP_MS)
    stoppedBy = 'time budget'
  }

  const { count: remaining } = await db.from('tts_queue').select('path', { count: 'exact', head: true }).eq('status', 'pending')
  return json({ recorded: done, failed, remaining: remaining || 0, stoppedBy, seconds: Math.round((Date.now() - started) / 1000) })
}
