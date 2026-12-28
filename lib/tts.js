// Lesson narration voice: ElevenLabs (when its key is saved) or Gemini TTS, cached per line in Supabase Storage.
import { createHash } from 'crypto'
import { getAiSettings, getSecret } from './tutor-context'

export const TTS_BUCKET = 'tts-cache'
export const TTS_MAX_CHARS = 600
export const normLang = (l) => (l === 'ta' ? 'ta' : 'en')
export class QuotaError extends Error {}
/** The provider is busy with other recordings right now (e.g. ElevenLabs' parallel-request limit). Retry shortly. */
export class BusyError extends Error {}

const GEMINI_MODEL = process.env.TTS_MODEL || 'gemini-3.8-flash-tts'
const GEMINI_VOICE = { en: process.env.TTS_VOICE_EN || 'Sulafat', ta: process.env.TTS_VOICE_TA || 'Sulafat' }
const GEMINI_STYLE = {
  en: process.env.TTS_STYLE_EN || 'warm, friendly teacher explaining to a 15-year-old, clear and unhurried',
  ta: process.env.TTS_STYLE_TA || 'warm, friendly Tamil teacher explaining to a 15-year-old, clear and unhurried',
}
const EL_MODEL = process.env.ELEVENLABS_MODEL || 'eleven_v4'
const EL_SETTINGS = { stability: 0.5, similarity_boost: 0.8, style: 0.15, use_speaker_boost: true }
const EL_PREFERRED = ['Sarah', 'Rachel', 'Aria', 'Alice', 'Matilda', 'Jessica']

let defaultElVoice = null
async function elevenDefaultVoice(key) {
  if (defaultElVoice) return defaultElVoice
  const r = await fetch('https://api.elevenlabs.io/v1/voices', { headers: { 'xi-api-key': key } })
  if (!r.ok) throw new Error(`ElevenLabs voices ${r.status}`)
  const voices = (await r.json())?.voices || []
  const byName = (n) => voices.find((v) => (v.name || '').toLowerCase().startsWith(n.toLowerCase()))
  const pick = EL_PREFERRED.map(byName).find(Boolean) || voices[0]
  if (!pick) throw new Error('No ElevenLabs voices on this account')
  defaultElVoice = pick.voice_id
  return defaultElVoice
}

/** Which engine and voice to use right now. ElevenLabs wins when its key is configured. */
export async function ttsConfig(db) {
  const { value: elKey } = await getSecret('ELEVENLABS_API_KEY', db)
  if (elKey) {
    const s = await getAiSettings(db)
    const en = s.lessonVoiceEn || (await elevenDefaultVoice(elKey))
    const ta = s.lessonVoiceTa || en
    return { provider: 'elevenlabs', key: elKey, model: s.lessonModel || EL_MODEL, voice: { en, ta }, style: { en: '', ta: '' }, ext: 'mp3', mime: 'audio/mpeg', gapMs: 1200 }
  }
  const { value: gKey } = await getSecret('GEMINI_API_KEY', db)
  return { provider: 'gemini', key: gKey, model: GEMINI_MODEL, voice: GEMINI_VOICE, style: GEMINI_STYLE, ext: 'wav', mime: 'audio/wav', gapMs: Number(process.env.TTS_GAP_MS || 21000) }
}

export const ttsPrefix = (cfg) => (cfg.provider === 'gemini' ? `${cfg.model}/` : `${cfg.provider}/${cfg.model}/`)

/** Storage path for one line. A different engine, voice or style gives a different path (fresh recording). */
export function ttsPath(cfg, lang, text) {
  const key = createHash('sha256').update([cfg.model, cfg.voice[lang], cfg.style[lang], lang, text].join('|')).digest('hex')
  return `${ttsPrefix(cfg)}${lang}/${key}.${cfg.ext}`
}

export async function synthesize(cfg, text, lang) {
  if (!cfg.key) throw new Error('No voice API key configured')
  if (cfg.provider === 'elevenlabs') {
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(cfg.voice[lang])}?output_format=mp3_44100_128`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'xi-api-key': cfg.key, Accept: 'audio/mpeg' },
      // v3/v4 take a simpler stability-only setting; older models use the full voice settings
      body: JSON.stringify({ text, model_id: cfg.model, voice_settings: /^eleven_v[34]/.test(cfg.model) ? { stability: 0.5 } : EL_SETTINGS }),
    })
    if (!res.ok) {
      const body = (await res.text()).slice(0, 300)
      if (/concurrent_limit_exceeded|too_many_concurrent/i.test(body)) throw new BusyError(body)
      if (res.status === 429 || /quota_exceeded|insufficient|credits/i.test(body)) throw new QuotaError(body)
      throw new Error(`ElevenLabs ${res.status}: ${body}`)
    }
    return Buffer.from(await res.arrayBuffer())
  }
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${cfg.model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cfg.key },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text, speech_metadata: { style: cfg.style[lang] } }] }],
      generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { voice: cfg.voice[lang] } } },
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

export async function saveAudio(db, path, audio, mime) {
  let up = await db.storage.from(TTS_BUCKET).upload(path, audio, { contentType: mime, upsert: true })
  if (up.error && /bucket/i.test(up.error.message || '')) {
    await db.storage.createBucket(TTS_BUCKET, { public: false }).catch(() => {})
    up = await db.storage.from(TTS_BUCKET).upload(path, audio, { contentType: mime, upsert: true })
  }
  if (up.error) throw new Error(`cache upload failed: ${up.error.message}`)
}

/** Record one queued line and mark it done (or count a failed attempt). Throws QuotaError when the allowance is used up. */
export async function recordLine(db, cfg, row) {
  try {
    let audio
    for (let attempt = 0; ; attempt++) {
      try { audio = await synthesize(cfg, row.text, row.lang); break }
      catch (e) { if (e instanceof BusyError && attempt < 6) { await new Promise((r) => setTimeout(r, 1500 * (attempt + 1))); continue } throw e }
    }
    await saveAudio(db, row.path, audio, cfg.mime)
    const { error } = await db.from('tts_queue').update({ status: 'done', done_at: new Date().toISOString(), last_error: null }).eq('path', row.path)
    if (error) throw new Error(`queue update failed: ${error.message}`)
    return true
  } catch (e) {
    if (e instanceof QuotaError) throw e
    if (e instanceof BusyError) return 'busy'
    const attempts = (row.attempts || 0) + 1
    await db.from('tts_queue').update({ attempts, last_error: String(e.message).slice(0, 300), status: attempts >= 5 ? 'failed' : 'pending' }).eq('path', row.path)
    return String(e.message).slice(0, 300)
  }
}
