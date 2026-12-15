'use client'
import { useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { GeminiLiveSession, liveSupported } from '../../lib/gemini-live'
import { Mic, MicOff, PhoneOff, Send, Loader2, Sparkles, MessageSquareText, Radio, Square, Headphones } from 'lucide-react'

const STATE_LABEL = {
  idle: 'Tap to start talking',
  connecting: 'Connecting…',
  listening: 'Listening… ask your doubt',
  speaking: 'Teacher is explaining — speak anytime to interrupt',
  ended: 'Session ended',
}

async function authed(path, body) {
  const { data: { session } } = await supabase.auth.getSession()
  return fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` },
    body: JSON.stringify(body),
  })
}

/** Animated orb that pulses with the voice level, Gemini-style. */
function Orb({ state, level }) {
  const s = 1 + (state === 'speaking' || state === 'listening' ? level * 0.35 : 0)
  const colors = state === 'speaking' ? ['#FF4A13', '#B8563B', '#FFB199'] : state === 'listening' ? ['#22c55e', '#A5BAC2', '#86efac'] : ['#A5BAC2', '#E4E9EB', '#cbd5e1']
  return (
    <div className="relative w-56 h-56 sm:w-64 sm:h-64 flex items-center justify-center">
      <div className="absolute inset-0 rounded-full blur-2xl opacity-60 transition-all duration-150" style={{ background: `radial-gradient(circle, ${colors[2]} 0%, transparent 70%)`, transform: `scale(${s * 1.1})` }} />
      <div
        className={`relative w-40 h-40 sm:w-48 sm:h-48 rounded-full shadow-2xl transition-transform duration-100 ${state === 'connecting' ? 'animate-pulse' : ''}`}
        style={{ transform: `scale(${s})`, background: `conic-gradient(from ${Date.now() / 20 % 360}deg, ${colors[0]}, ${colors[1]}, ${colors[2]}, ${colors[0]})` }}
      >
        <div className="absolute inset-3 rounded-full bg-white/25 backdrop-blur-sm flex items-center justify-center">
          {state === 'connecting' ? <Loader2 className="w-10 h-10 text-white animate-spin" /> : <Sparkles className="w-10 h-10 text-white" />}
        </div>
      </div>
    </div>
  )
}

export default function LiveTeacher({ chapterId, onSwitchToText }) {
  const [state, setState] = useState('idle')
  const [level, setLevel] = useState(0)
  const [captions, setCaptions] = useState({ student: '', teacher: '' })
  const [turns, setTurns] = useState([])
  const [muted, setMuted] = useState(false)
  const [error, setError] = useState('')
  const [chapter, setChapter] = useState(null)
  const [showTranscript, setShowTranscript] = useState(false)
  const [text, setText] = useState('')
  const [secondsLeft, setSecondsLeft] = useState(null)
  // Voice interrupt: on = speak over the teacher to interrupt (best with earphones);
  // off = the mic is ignored while the teacher talks, use the Stop button instead.
  const [voiceInterrupt, setVoiceInterrupt] = useState(() => {
    try { return localStorage.getItem('apd-voice-interrupt') !== 'off' } catch { return true }
  })
  const sessionRef = useRef(null)
  const metaRef = useRef({ sessionId: null, unsaved: [] })
  const timerRef = useRef(null)
  const endRef = useRef(null)

  useEffect(() => () => { sessionRef.current?.stop(); clearInterval(timerRef.current) }, [])
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [turns, showTranscript])

  const flush = async (ended = false) => {
    const { sessionId, unsaved } = metaRef.current
    if (!sessionId || (!unsaved.length && !ended)) return
    metaRef.current.unsaved = []
    try { await authed('/api/ai-teacher/transcript', { sessionId, turns: unsaved, ended }) } catch {}
  }

  const start = async () => {
    setError('')
    setTurns([])
    setCaptions({ student: '', teacher: '' })
    setState('connecting')
    try {
      const res = await authed('/api/ai-teacher/live-token', { chapterId })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not start')
      metaRef.current = { sessionId: data.sessionId, unsaved: [] }
      setChapter(data.chapter)

      const live = new GeminiLiveSession({
        token: data.token,
        wsUrl: data.wsUrl,
        setup: data.setup,
        allowBargeIn: voiceInterrupt,
        onState: setState,
        onLevel: setLevel,
        onCaption: ({ role, text: t }) => setCaptions((c) => ({ ...c, [role]: t, ...(role === 'student' ? { teacher: '' } : {}) })),
        onTurn: ({ student, teacher }) => {
          const add = []
          if (student) add.push({ role: 'student', text: student })
          if (teacher) add.push({ role: 'teacher', text: teacher })
          setTurns((t) => [...t, ...add])
          metaRef.current.unsaved.push(...add)
          flush()
        },
        onError: (m) => setError(m),
        onEnd: () => {
          clearInterval(timerRef.current)
          setSecondsLeft(null)
          flush(true)
        },
      })
      sessionRef.current = live
      await live.start()

      const endAt = Date.now() + data.maxMinutes * 60 * 1000
      timerRef.current = setInterval(() => {
        const left = Math.max(0, Math.round((endAt - Date.now()) / 1000))
        setSecondsLeft(left)
        if (left === 0) live.stop()
      }, 1000)
    } catch (e) {
      sessionRef.current?.stop()
      setState('idle')
      setError(e.name === 'NotAllowedError' ? 'Please allow microphone access to talk to the teacher.' : e.message)
    }
  }

  const end = () => sessionRef.current?.stop()
  const stopTeacher = () => sessionRef.current?.interrupt()
  const toggleVoiceInterrupt = () => {
    const next = !voiceInterrupt
    setVoiceInterrupt(next)
    sessionRef.current?.setAllowBargeIn(next)
    try { localStorage.setItem('apd-voice-interrupt', next ? 'on' : 'off') } catch {}
  }
  const toggleMute = () => {
    const m = !muted
    setMuted(m)
    sessionRef.current?.setMuted(m)
  }
  const sendText = (e) => {
    e.preventDefault()
    if (!text.trim()) return
    sessionRef.current?.sendText(text.trim())
    setText('')
  }

  const active = ['listening', 'speaking'].includes(state)

  if (!liveSupported()) {
    return (
      <div className="bg-white rounded-2xl border border-brand-grey p-8 text-center">
        <p className="font-semibold">Live voice isn&apos;t supported in this browser.</p>
        <p className="text-sm text-brand-clay mt-1">Use Safari on iPad/iPhone or Chrome on Android/desktop.</p>
        {onSwitchToText && <button onClick={onSwitchToText} className="mt-4 text-brand-orange font-semibold text-sm">Use step-by-step teacher instead</button>}
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full rounded-2xl overflow-hidden border border-brand-grey bg-gradient-to-b from-white to-orange-50/40">
      <div className="flex items-center justify-between px-4 pt-3 text-xs text-brand-clay">
        <span className="flex items-center gap-1.5">
          <Radio className={`w-3.5 h-3.5 ${active ? 'text-red-500 animate-pulse' : ''}`} />
          {active ? 'Live' : 'Gemini Live'}{chapter ? ` · ${chapter.subject} · ${chapter.title}` : ''}
        </span>
        {secondsLeft != null && active && <span>{Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')} left</span>}
      </div>

      <div className="flex-1 flex flex-col items-center justify-center px-4 py-4 min-h-0">
        {showTranscript ? (
          <div className="w-full max-w-2xl h-full overflow-y-auto space-y-3 py-2">
            {turns.length === 0 && <p className="text-center text-sm text-brand-clay">The conversation will appear here.</p>}
            {turns.map((t, i) => (
              <div key={i} className={`flex ${t.role === 'student' ? 'justify-end' : ''}`}>
                <p className={`max-w-[85%] px-4 py-2.5 rounded-2xl text-sm ${t.role === 'student' ? 'bg-brand-orange text-white rounded-br-sm' : 'bg-white border border-brand-grey rounded-tl-sm'}`}>{t.text}</p>
              </div>
            ))}
            <div ref={endRef} />
          </div>
        ) : (
          <>
            <button onClick={state === 'idle' || state === 'ended' ? start : undefined} className="focus:outline-none" aria-label="Start live teacher">
              <Orb state={state} level={level} />
            </button>
            <p className="mt-2 text-sm font-medium text-brand-granite text-center">{STATE_LABEL[state]}</p>
            <div className="mt-4 w-full max-w-2xl min-h-[96px] text-center space-y-2">
              {captions.student && <p className="text-sm text-brand-clay italic">“{captions.student}”</p>}
              {captions.teacher && <p className="text-lg sm:text-xl leading-relaxed text-brand-granite">{captions.teacher.slice(-320)}</p>}
            </div>
          </>
        )}
      </div>

      {error && <div className="mx-4 mb-2 p-2.5 rounded-lg bg-red-50 text-sm text-red-700">{error}</div>}

      <div className="px-4 pb-4">
        {active ? (
          <>
            <form onSubmit={sendText} className="flex items-center bg-white border border-brand-grey rounded-full pl-4 pr-1 mb-3">
              <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Or type here…" className="flex-1 min-w-0 py-2.5 text-sm outline-none bg-transparent" />
              <button type="submit" disabled={!text.trim()} className="p-2 text-brand-orange disabled:opacity-30"><Send className="w-5 h-5" /></button>
            </form>
            <div className="flex justify-center mb-3">
              <button onClick={toggleVoiceInterrupt} className={`text-xs font-medium px-3 py-1.5 rounded-full border flex items-center gap-1.5 ${voiceInterrupt ? 'bg-white border-brand-grey text-brand-granite' : 'bg-brand-granite text-white border-brand-granite'}`}>
                <Headphones className="w-3.5 h-3.5" />
                {voiceInterrupt ? 'Voice interrupt: on' : 'Voice interrupt: off · use Stop'}
              </button>
            </div>
            <div className="flex items-center justify-center gap-4">
              {state === 'speaking' && (
                <button onClick={stopTeacher} className="w-12 h-12 rounded-full bg-brand-granite text-white flex items-center justify-center shadow" title="Stop the teacher">
                  <Square className="w-5 h-5" />
                </button>
              )}
              <button onClick={() => setShowTranscript((s) => !s)} className={`w-12 h-12 rounded-full flex items-center justify-center border ${showTranscript ? 'bg-brand-granite text-white border-brand-granite' : 'bg-white border-brand-grey'}`} title="Transcript">
                <MessageSquareText className="w-5 h-5" />
              </button>
              <button onClick={toggleMute} className={`w-16 h-16 rounded-full flex items-center justify-center shadow-lg ${muted ? 'bg-yellow-400 text-brand-granite' : 'bg-white text-brand-granite border border-brand-grey'}`} title={muted ? 'Unmute' : 'Mute'}>
                {muted ? <MicOff className="w-7 h-7" /> : <Mic className="w-7 h-7" />}
              </button>
              <button onClick={end} className="w-12 h-12 rounded-full bg-red-600 text-white flex items-center justify-center shadow" title="End">
                <PhoneOff className="w-5 h-5" />
              </button>
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <button onClick={start} disabled={state === 'connecting'} className="px-8 py-3.5 rounded-full bg-brand-orange text-white font-semibold shadow-lg flex items-center gap-2 disabled:opacity-60">
              {state === 'connecting' ? <Loader2 className="w-5 h-5 animate-spin" /> : <Mic className="w-5 h-5" />}
              {state === 'ended' ? 'Start again' : 'Start talking'}
            </button>
            {state === 'ended' && turns.length > 0 && (
              <button onClick={() => setShowTranscript(true)} className="text-xs text-brand-clay underline">View conversation</button>
            )}
            <p className="text-xs text-brand-clay text-center max-w-sm">Talk naturally in Tamil or English. The teacher only answers questions from your syllabus{chapterId ? ' and this chapter' : ''}.</p>
          </div>
        )}
      </div>
    </div>
  )
}
