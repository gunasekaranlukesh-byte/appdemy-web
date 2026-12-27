// Shared helpers for the lesson narration voice (Gemini TTS + Supabase Storage cache + free queue).
import { createHash } from 'crypto'

export const TTS_MODEL = process.env.TTS_MODEL || 'gemini-3.8-flash-tts'
export const TTS_BUCKET = 'tts-cache'
export const TTS_MAX_CHARS = 600
const VOICE = { en: process.env.TTS_VOICE_EN || 'Sulafat', ta: process.env.TTS_VOICE_TA || 'Sulafat' }
const STYLE = {
  en: process.env.TTS_STYLE_EN || 'warm, friendly teacher explaining to a 15-year-old, clear and unhurried',
  ta: process.env.TTS_STYLE_TA || 'warm, friendly Tamil teacher explaining to a 15-year-old, clear and unhurried',
}

export const normLang = (l) => (l === 'ta' ? 'ta' : 'en')

/** Storage path for one line. Changing model, voice or style gives a new path (a fresh recording). */
export function ttsPath(lang, text) {
  const key = createHash('sha256').update([TTS_MODEL, VOICE[lang], STYLE[lang], lang, text].join('|')).digest('hex')
  return `${TTS_MODEL}/${lang}/${key}.wav`
}

export class QuotaError extends Error {}

export async function synthesize(apiKey, text, lang) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${TTS_MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text, speech_metadata: { style: STYLE[lang] } }] }],
      generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { voice: VOICE[lang] } } },
    }),
  })
  if (res.status === 429) throw new QuotaError((await res.text()).slice(0, 300))
  if (!res.ok) throw new Error(`Gemini TTS ${res.status}: ${(await res.text()).slice(0, 300)}`)
  const data = await res.json()
  const part = data?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)
  if (!part) throw new Error('Gemini TTS returned no audio')
  let buf = Buffer.from(part.inlineData.data, 'base64')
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

export async function saveAudio(db, path, audio) {
  let up = await db.storage.from(TTS_BUCKET).upload(path, audio, { contentType: 'audio/wav', upsert: true })
  if (up.error && /bucket/i.test(up.error.message || '')) {
    await db.storage.createBucket(TTS_BUCKET, { public: false }).catch(() => {})
    up = await db.storage.from(TTS_BUCKET).upload(path, audio, { contentType: 'audio/wav', upsert: true })
  }
  if (up.error) throw new Error(`cache upload failed: ${up.error.message}`)
}
