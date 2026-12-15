'use client'
// Browser client for the Gemini Live API (real-time voice). Mic → 16 kHz PCM16 → WebSocket → 24 kHz PCM16 → speakers.
// Connects with a short-lived token from /api/ai-teacher/live-token; the API key never reaches the browser.

const WORKLET = `
class PcmCapture extends AudioWorkletProcessor {
  process(inputs) {
    const ch = inputs[0] && inputs[0][0]
    if (ch) this.port.postMessage(ch.slice(0))
    return true
  }
}
registerProcessor('pcm-capture', PcmCapture)
`

const IN_RATE = 16000
const OUT_RATE = 24000
const CHUNK_SAMPLES = 1600 // 100 ms at 16 kHz
// Echo protection. While the teacher is talking (and for a short tail after), the mic also
// hears the teacher through the iPad speaker. We learn that echo level and only treat sound
// as the student interrupting when it is clearly louder AND sustained, then forward it
// (including the buffered start, so the first syllable isn't lost).
const BARGE_MIN_RMS = 0.06 // never treat quieter sound as an interruption
const BARGE_FACTOR = 2.8 // must be this many times louder than the learned echo level
const BARGE_SUSTAIN_CHUNKS = 3 // ~300 ms of continuous loud speech
const ECHO_TAIL_SEC = 0.35 // room/speaker echo lingers briefly after playback ends

function toBase64(bytes) {
  let bin = ''
  const step = 0x8000
  for (let i = 0; i < bytes.length; i += step) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + step))
  return btoa(bin)
}

function fromBase64(b64) {
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

export const liveSupported = () =>
  typeof window !== 'undefined' && !!(navigator.mediaDevices?.getUserMedia && (window.AudioContext || window.webkitAudioContext) && window.WebSocket)

export class GeminiLiveSession {
  /**
   * @param {object} o
   * @param {string} o.token  ephemeral token (auth_tokens/...)
   * @param {string} o.wsUrl  constrained Live endpoint
   * @param {object} o.setup  setup config (model, systemInstruction, …) — also locked server-side
   * Callbacks: onState(state), onCaption({role,text}), onTurn({student,teacher}), onLevel(n), onError(msg), onEnd()
   */
  constructor(o) {
    Object.assign(this, o)
    this.state = 'idle'
    this.muted = false
    this.allowBargeIn = o.allowBargeIn !== false
    this.echoLevel = 0.02
    this.bargeHold = []
    this.bargedIn = false
    this.suppressAudio = false
    this.lastPlayEnd = -Infinity
    this.playing = new Set()
    this.nextPlayTime = 0
    this.pending = new Float32Array(0)
    this.studentText = ''
    this.teacherText = ''
    this.handle = null
    this.closedByUser = false
  }

  setState(s) {
    this.state = s
    this.onState?.(s)
  }

  /** Must be called from a tap/click (iOS audio unlock). */
  async start() {
    this.setState('connecting')
    const AC = window.AudioContext || window.webkitAudioContext
    this.ctx = new AC()
    await this.ctx.resume()

    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    })
    const src = this.ctx.createMediaStreamSource(this.stream)
    this.inAnalyser = this.ctx.createAnalyser()
    this.inAnalyser.fftSize = 512
    src.connect(this.inAnalyser)

    this.outGain = this.ctx.createGain()
    this.outAnalyser = this.ctx.createAnalyser()
    this.outAnalyser.fftSize = 512
    this.outGain.connect(this.outAnalyser)
    this.outAnalyser.connect(this.ctx.destination)

    try {
      const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }))
      await this.ctx.audioWorklet.addModule(url)
      this.node = new AudioWorkletNode(this.ctx, 'pcm-capture')
      this.node.port.onmessage = (e) => this.onMic(e.data)
    } catch {
      // Older Safari: fall back to ScriptProcessor
      this.node = this.ctx.createScriptProcessor(2048, 1, 1)
      this.node.onaudioprocess = (e) => this.onMic(e.inputBuffer.getChannelData(0).slice(0))
    }
    src.connect(this.node)
    // keep the graph pulling without making the mic audible
    const mute = this.ctx.createGain()
    mute.gain.value = 0
    this.node.connect(mute).connect(this.ctx.destination)

    this.levelTimer = setInterval(() => this.onLevel?.(this.level()), 60)
    this.connect()
  }

  connect(resumeHandle) {
    const ws = new WebSocket(`${this.wsUrl}?access_token=${encodeURIComponent(this.token)}`)
    this.ws = ws
    ws.onopen = () => {
      const setup = { ...this.setup }
      if (resumeHandle) setup.sessionResumption = { handle: resumeHandle }
      ws.send(JSON.stringify({ setup }))
    }
    ws.onmessage = async (e) => {
      const raw = typeof e.data === 'string' ? e.data : await e.data.text()
      let msg
      try { msg = JSON.parse(raw) } catch { return }
      this.handleMessage(msg, !!resumeHandle)
    }
    ws.onerror = () => {}
    ws.onclose = (e) => {
      if (this.ws !== ws) return
      if (this.closedByUser) return
      if (this.reconnecting) return
      if (e.code !== 1000) this.onError?.(e.reason || 'The live session was disconnected.')
      this.stop(false)
    }
  }

  handleMessage(msg, resumed) {
    if (msg.setupComplete) {
      this.setState('listening')
      if (!resumed) {
        // Ask the teacher to greet first, like Gemini does when you open Live
        this.send({ clientContent: { turns: [{ role: 'user', parts: [{ text: '(The student just joined the voice session. Greet them now.)' }] }], turnComplete: true } })
      }
      return
    }
    if (msg.sessionResumptionUpdate?.resumable && msg.sessionResumptionUpdate.newHandle) {
      this.handle = msg.sessionResumptionUpdate.newHandle
    }
    if (msg.goAway && this.handle) {
      // Server is about to close this connection: resume transparently
      this.reconnecting = true
      const old = this.ws
      this.connect(this.handle)
      setTimeout(() => { try { old.close() } catch {} this.reconnecting = false }, 500)
      return
    }
    const sc = msg.serverContent
    if (!sc) return

    if (sc.interrupted) this.flushPlayback()

    for (const part of sc.modelTurn?.parts || []) {
      if (part.inlineData?.data) this.play(part.inlineData.data)
    }
    if (sc.inputTranscription?.text) {
      this.studentText += sc.inputTranscription.text
      this.onCaption?.({ role: 'student', text: this.studentText })
    }
    if (sc.outputTranscription?.text) {
      this.teacherText += sc.outputTranscription.text
      this.onCaption?.({ role: 'teacher', text: this.teacherText })
    }
    if (sc.turnComplete || sc.interrupted) {
      this.suppressAudio = false
      this.bargedIn = false
      if (this.studentText.trim() || this.teacherText.trim()) {
        this.onTurn?.({ student: this.studentText.trim(), teacher: this.teacherText.trim(), interrupted: !!sc.interrupted })
      }
      this.studentText = ''
      this.teacherText = ''
    }
  }

  send(obj) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(obj))
  }

  sendText(text) {
    this.flushPlayback()
    this.suppressAudio = false
    this.studentText = text
    this.onCaption?.({ role: 'student', text })
    this.send({ realtimeInput: { text } })
  }

  setMuted(m) {
    this.muted = m
    if (m) this.send({ realtimeInput: { audioStreamEnd: true } })
  }

  onMic(float32) {
    if (this.muted || this.ws?.readyState !== WebSocket.OPEN || this.state === 'connecting') return
    // Downsample to 16 kHz
    const ratio = this.ctx.sampleRate / IN_RATE
    const outLen = Math.floor(float32.length / ratio)
    const down = new Float32Array(outLen)
    for (let i = 0; i < outLen; i++) {
      const start = Math.floor(i * ratio)
      const end = Math.min(float32.length, Math.floor((i + 1) * ratio))
      let sum = 0
      for (let j = start; j < end; j++) sum += float32[j]
      down[i] = sum / Math.max(1, end - start)
    }
    const merged = new Float32Array(this.pending.length + down.length)
    merged.set(this.pending)
    merged.set(down, this.pending.length)
    this.pending = merged
    while (this.pending.length >= CHUNK_SAMPLES) {
      const chunk = this.pending.subarray(0, CHUNK_SAMPLES)
      this.pending = this.pending.slice(CHUNK_SAMPLES)
      if (this.teacherAudible() && !this.bargedIn) {
        let sq = 0
        for (let i = 0; i < chunk.length; i++) sq += chunk[i] * chunk[i]
        const rms = Math.sqrt(sq / chunk.length)
        if (!this.allowBargeIn) continue // half-duplex: ignore the mic while the teacher talks
        const threshold = Math.max(BARGE_MIN_RMS, this.echoLevel * BARGE_FACTOR)
        if (rms > threshold) {
          this.bargeHold.push(chunk.slice())
          if (this.bargeHold.length < BARGE_SUSTAIN_CHUNKS) continue
          // Sustained, clearly-louder sound: the student is talking. Forward what we held.
          this.bargedIn = true
          const held = this.bargeHold
          this.bargeHold = []
          held.forEach((c) => this.sendPcm(c))
          continue
        }
        // Just echo: learn its level and drop it
        this.echoLevel = this.echoLevel * 0.9 + rms * 0.1
        this.bargeHold = []
        continue
      }
      this.sendPcm(chunk)
    }
  }

  /** True while teacher audio is playing or its echo may still be in the room. */
  teacherAudible() {
    return this.playing.size > 0 || (this.ctx && this.ctx.currentTime < this.lastPlayEnd + ECHO_TAIL_SEC)
  }

  sendPcm(chunk) {
    const pcm = new Int16Array(chunk.length)
    for (let i = 0; i < chunk.length; i++) {
      const s = Math.max(-1, Math.min(1, chunk[i]))
      pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff
    }
    this.send({ realtimeInput: { audio: { data: toBase64(new Uint8Array(pcm.buffer)), mimeType: `audio/pcm;rate=${IN_RATE}` } } })
  }

  setAllowBargeIn(on) {
    this.allowBargeIn = on
  }

  /** "Stop" button: silence the teacher now and drop the rest of its current answer. */
  interrupt() {
    this.suppressAudio = true
    this.flushPlayback()
  }

  play(b64) {
    if (this.suppressAudio) return
    const bytes = fromBase64(b64)
    const samples = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2))
    const buf = this.ctx.createBuffer(1, samples.length, OUT_RATE)
    const ch = buf.getChannelData(0)
    for (let i = 0; i < samples.length; i++) ch[i] = samples[i] / 0x8000
    const node = this.ctx.createBufferSource()
    node.buffer = buf
    node.connect(this.outGain)
    const now = this.ctx.currentTime
    this.nextPlayTime = Math.max(this.nextPlayTime, now + 0.03)
    node.start(this.nextPlayTime)
    this.nextPlayTime += buf.duration
    this.lastPlayEnd = this.nextPlayTime
    this.playing.add(node)
    this.setState('speaking')
    node.onended = () => {
      this.playing.delete(node)
      if (!this.playing.size && this.state === 'speaking') this.setState('listening')
    }
  }

  flushPlayback() {
    this.playing.forEach((n) => { try { n.stop() } catch {} })
    this.playing.clear()
    this.nextPlayTime = 0
    this.lastPlayEnd = -Infinity
    this.bargedIn = false
    this.bargeHold = []
    if (this.state === 'speaking') this.setState('listening')
  }

  level() {
    const a = this.playing.size ? this.outAnalyser : this.inAnalyser
    if (!a) return 0
    const d = new Uint8Array(a.fftSize)
    a.getByteTimeDomainData(d)
    let sq = 0
    for (let i = 0; i < d.length; i++) { const v = (d[i] - 128) / 128; sq += v * v }
    return Math.min(1, Math.sqrt(sq / d.length) * 4)
  }

  stop(byUser = true) {
    if (this.state === 'ended') return
    this.closedByUser = byUser
    clearInterval(this.levelTimer)
    this.flushPlayback()
    try { this.ws?.close(1000) } catch {}
    this.stream?.getTracks().forEach((t) => t.stop())
    try { this.ctx?.close() } catch {}
    this.setState('ended')
    this.onEnd?.()
  }
}
