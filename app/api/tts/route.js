// POST /api/tts — natural teacher voice for lesson narration (Gemini TTS).
// Body: { text, lang: 'en' | 'ta' }. Returns audio/wav.
// Every line is generated once and cached in Supabase Storage, so repeat plays are instant and free.
// The Gemini key stays on the server (env GEMINI_API_KEY or Admin → AI Teacher).
import { createHash } from 'crypto'
import { getRequestUser, getSupabaseAdmin } from '../../../lib/server-auth'
import { getSecret } from '../../../lib/tutor-context'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const MODEL = process.env.TTS_MODEL || 'gemini-3.8-flash-tts'
const VOICE = { en: process.env.TTS_VOICE_EN || 'Sulafat', ta: process.env.TTS_VOICE_TA || 'Sulafat' }
const STYLE = {
  en: process.env.TTS_STYLE_EN || 'warm, friendly teacher explaining to a 15-year-old, clear and unhurried',
  ta: process.env.TTS_STYLE_TA || 'warm, friendly Tamil teacher explaining to a 15-year-old, clear and unhurried',
}
const BUCKET = 'tts-cache'
const MAX_CHARS = 600

const json = (body, status) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
const wav = (buf, hit) => new Response(buf, { status: 200, headers: { 'Content-Type': 'audio/wav', 'Cache-Control': 'private, max-age=31536000, immutable', 'X-TTS-Cache': hit ? 'hit' : 'miss' } })

async function synthesize(apiKey, text, lang) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text, speech_metadata: { style: STYLE[lang] } }] }],
      generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { voice: VOICE[lang] } } },
    }),
  })
  if (!res.ok) throw new Error(`Gemini TTS ${res.status}: ${(await res.text()).slice(0, 300)}`)
  const data = await res.json()
  const part = data?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)
  if (!part) throw new Error('Gemini TTS returned no audio')
  let buf = Buffer.from(part.inlineData.data, 'base64')
  // Older TTS models return raw 24 kHz PCM; wrap it so browsers can play it.
  if (buf.subarray(0, 4).toString('ascii') !== 'RIFF') buf = pcmToWav(buf, 24000)
  return buf
}

function pcmToWav(pcm, rate) {
  const h = Buffer.alloc(44)
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8); h.write('fmt ', 12)
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24)
  h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([h, pcm])
}

export async function POST(request) {
  try {
    const { user } = await getRequestUser(request)
    if (!user) return json({ error: 'Please log in' }, 401)

    const body = await request.json().catch(() => ({}))
    const lang = body.lang === 'ta' ? 'ta' : 'en'
    const text = String(body.text || '').trim()
    if (!text) return json({ error: 'No text' }, 400)
    if (text.length > MAX_CHARS) return json({ error: `Text longer than ${MAX_CHARS} characters` }, 400)

    const db = getSupabaseAdmin()
    const key = createHash('sha256').update([MODEL, VOICE[lang], STYLE[lang], lang, text].join('|')).digest('hex')
    const path = `${MODEL}/${lang}/${key}.wav`

    const cached = await db.storage.from(BUCKET).download(path)
    if (cached.data) return wav(Buffer.from(await cached.data.arrayBuffer()), true)

    const { value: apiKey } = await getSecret('GEMINI_API_KEY', db)
    if (!apiKey) return json({ error: 'Natural voice needs the Gemini API key (Admin → AI Teacher).' }, 503)

    const audio = await synthesize(apiKey, text, lang)

    let up = await db.storage.from(BUCKET).upload(path, audio, { contentType: 'audio/wav', upsert: true })
    if (up.error && /bucket/i.test(up.error.message || '')) {
      await db.storage.createBucket(BUCKET, { public: false }).catch(() => {})
      up = await db.storage.from(BUCKET).upload(path, audio, { contentType: 'audio/wav', upsert: true })
    }
    if (up.error) console.error('tts cache upload failed', up.error.message)

    return wav(audio, false)
  } catch (e) {
    console.error('tts error', e)
    return json({ error: 'Voice is unavailable right now' }, 502)
  }
}
