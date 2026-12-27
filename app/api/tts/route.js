// POST /api/tts — recorded teacher voice for one lesson line. Body: { text, lang }.
// 200 audio/wav when the line is recorded; 202 when it is queued for the nightly free recording job.
// Set TTS_LIVE=1 (paid Gemini plan) to record missing lines on the spot instead.
import { getRequestUser, getSupabaseAdmin } from '../../../lib/server-auth'
import { getSecret } from '../../../lib/tutor-context'
import { TTS_BUCKET, TTS_MAX_CHARS, normLang, ttsPath, synthesize, saveAudio, QuotaError } from '../../../lib/tts'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const json = (body, status) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
const wav = (buf) => new Response(buf, { status: 200, headers: { 'Content-Type': 'audio/wav', 'Cache-Control': 'private, max-age=31536000, immutable' } })

export async function POST(request) {
  try {
    const { user } = await getRequestUser(request)
    if (!user) return json({ error: 'Please log in' }, 401)

    const body = await request.json().catch(() => ({}))
    const lang = normLang(body.lang)
    const text = String(body.text || '').trim()
    if (!text) return json({ error: 'No text' }, 400)
    if (text.length > TTS_MAX_CHARS) return json({ error: `Text longer than ${TTS_MAX_CHARS} characters` }, 400)

    const db = getSupabaseAdmin()
    const path = ttsPath(lang, text)
    const cached = await db.storage.from(TTS_BUCKET).download(path)
    if (cached.data) return wav(Buffer.from(await cached.data.arrayBuffer()))

    if (process.env.TTS_LIVE === '1') {
      const { value: apiKey } = await getSecret('GEMINI_API_KEY', db)
      if (apiKey) {
        try {
          const audio = await synthesize(apiKey, text, lang)
          await saveAudio(db, path, audio)
          await db.from('tts_queue').upsert({ path, lang, text, status: 'done', done_at: new Date().toISOString() })
          return wav(audio)
        } catch (e) {
          if (!(e instanceof QuotaError)) console.error('tts live error', e.message)
        }
      }
    }

    await db.from('tts_queue').upsert({ path, lang, text }, { onConflict: 'path', ignoreDuplicates: true })
    return json({ queued: true }, 202)
  } catch (e) {
    console.error('tts error', e)
    return json({ error: 'Voice is unavailable right now' }, 502)
  }
}
