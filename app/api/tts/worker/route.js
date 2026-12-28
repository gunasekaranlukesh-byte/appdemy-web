// GET /api/tts/worker — records queued lesson lines. Runs nightly from Vercel Cron (vercel.json).
// Gemini (free plan): one line at a time with a gap, stopping at the first quota error.
// ElevenLabs: quick gap; stops when the account's credits run out.
// ?check=1 reports what the server can see without recording anything.
// If CRON_SECRET is set in Vercel, only Vercel Cron (or a caller with that secret) can run it.
import { getSupabaseAdmin } from '../../../../lib/server-auth'
import { ttsConfig, ttsPrefix, recordLine, QuotaError } from '../../../../lib/tts'

export const dynamic = 'force-dynamic'
export const fetchCache = 'force-no-store'
export const revalidate = 0
export const maxDuration = 300

const BUDGET_MS = 270000
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export async function GET(request) {
  const secret = process.env.CRON_SECRET
  if (secret && request.headers.get('authorization') !== `Bearer ${secret}`) return json({ error: 'unauthorized' }, 401)

  const started = Date.now()
  const db = getSupabaseAdmin()
  const cfg = await ttsConfig(db)
  const prefix = ttsPrefix(cfg)

  if (new URL(request.url).searchParams.get('check') === '1') {
    const all = await db.from('tts_queue').select('path', { count: 'exact', head: true })
    const mine = await db.from('tts_queue').select('path', { count: 'exact', head: true }).eq('status', 'pending').like('path', `${prefix}%`)
    return json({ check: true, provider: cfg.provider, keyConfigured: !!cfg.key, queueRows: all.count, pendingForThisVoice: mine.count, error: all.error?.message || mine.error?.message || null })
  }
  if (!cfg.key) return json({ error: 'No voice API key configured' }, 503)

  let done = 0, failed = 0, stoppedBy = 'queue empty', lastError = null
  while (Date.now() - started < BUDGET_MS - cfg.gapMs) {
    const { data: next, error } = await db.from('tts_queue').select('path,lang,text,attempts').eq('status', 'pending').lt('attempts', 5)
      .like('path', `${prefix}%`).order('created_at', { ascending: true }).limit(1).maybeSingle()
    if (error) return json({ error: 'queue read failed', detail: error.message, code: error.code }, 500)
    if (!next) { stoppedBy = 'queue empty'; break }
    try {
      const r = await recordLine(db, cfg, next)
      if (r === true) done++
      else { failed++; lastError = r }
    } catch (e) {
      if (e instanceof QuotaError) { stoppedBy = 'allowance used up for now'; lastError = String(e.message).slice(0, 300); break }
      throw e
    }
    stoppedBy = 'time budget'
    await sleep(cfg.gapMs)
  }

  const { count: remaining, error: cErr } = await db.from('tts_queue').select('path', { count: 'exact', head: true }).eq('status', 'pending').like('path', `${prefix}%`)
  const result = { provider: cfg.provider, recorded: done, failed, remaining: cErr ? null : remaining || 0, stoppedBy, lastError, seconds: Math.round((Date.now() - started) / 1000) }
  console.log('tts worker', JSON.stringify(result))
  return json(result)
}
