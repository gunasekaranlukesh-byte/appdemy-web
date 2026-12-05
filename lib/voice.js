'use client'
// Browser voice helpers for the AI teacher: speech-to-text and sentence-by-sentence text-to-speech.
// Uses the built-in Web Speech API (Safari on iPad/iPhone, Chrome on Android/desktop). No extra cost.

export function getRecognition() {
  if (typeof window === 'undefined') return null
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition
  return SR ? new SR() : null
}

export const canListen = () => typeof window !== 'undefined' && !!(window.SpeechRecognition || window.webkitSpeechRecognition)
export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window

let voicesCache = []
function loadVoices() {
  if (!canSpeak()) return []
  const v = window.speechSynthesis.getVoices()
  if (v.length) voicesCache = v
  return voicesCache
}
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  loadVoices()
  window.speechSynthesis.onvoiceschanged = loadVoices
}

/** Best voice for the language, preferring Indian accents. Returns null if none fits. */
export function pickVoice(lang) {
  const voices = loadVoices()
  if (lang === 'ta') return voices.find((v) => v.lang?.toLowerCase().startsWith('ta')) || null
  return (
    voices.find((v) => v.lang === 'en-IN') ||
    voices.find((v) => v.lang?.startsWith('en-IN')) ||
    voices.find((v) => v.lang === 'en-GB') ||
    voices.find((v) => v.lang?.startsWith('en')) ||
    null
  )
}

export const hasVoiceFor = (lang) => !!pickVoice(lang)

/** iOS only allows speech after a user gesture: call this inside a tap handler once. */
export function unlockSpeech() {
  if (!canSpeak()) return
  const u = new SpeechSynthesisUtterance(' ')
  u.volume = 0
  window.speechSynthesis.speak(u)
}

const clean = (t) =>
  t
    .replace(/[*#_`>|]/g, '')
    .replace(/\(([^)]*[²³√π][^)]*)\)/g, '') // drop "(x²)" symbol duplicates; the words were already said
    .replace(/\s+/g, ' ')
    .trim()

/**
 * Speaks text as it streams in. Call push() with new chunks, finish() at the end.
 * Complete sentences are queued immediately so the teacher starts talking within a second.
 */
export class Speaker {
  constructor({ lang = 'en', rate = 0.95, onStart, onEnd } = {}) {
    this.lang = lang
    this.rate = rate
    this.buffer = ''
    this.pending = 0
    this.stopped = false
    this.onStart = onStart
    this.onEnd = onEnd
    this.voice = pickVoice(lang)
  }

  push(chunk) {
    if (this.stopped || !canSpeak() || !this.voice) return
    this.buffer += chunk
    // Speak every complete sentence (ends with . ! ? । or a newline). No regex lookbehind: older iPad Safari lacks it.
    const re = /[.!?।]+\s+|\n+/g
    let last = 0
    let m
    while ((m = re.exec(this.buffer))) {
      this.say(this.buffer.slice(last, m.index + m[0].length))
      last = m.index + m[0].length
    }
    this.buffer = this.buffer.slice(last)
  }

  finish() {
    if (this.buffer.trim()) this.say(this.buffer)
    this.buffer = ''
    if (this.pending === 0) this.onEnd?.()
  }

  say(sentence) {
    const text = clean(sentence)
    if (!text || this.stopped) return
    const u = new SpeechSynthesisUtterance(text)
    u.voice = this.voice
    u.lang = this.voice?.lang || (this.lang === 'ta' ? 'ta-IN' : 'en-IN')
    u.rate = this.rate
    u.onstart = () => this.onStart?.()
    u.onend = u.onerror = () => {
      this.pending -= 1
      if (this.pending <= 0 && !this.buffer) this.onEnd?.()
    }
    this.pending += 1
    window.speechSynthesis.speak(u)
  }

  stop() {
    this.stopped = true
    if (canSpeak()) window.speechSynthesis.cancel()
    this.pending = 0
    this.onEnd?.()
  }
}

/** Speak a complete answer (used for "replay"). */
export function speakAll(text, opts) {
  const s = new Speaker(opts)
  s.push(text)
  s.finish()
  return s
}
