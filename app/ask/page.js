'use client'
import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useAppStore } from '../../lib/store'
import { supabase, curriculum } from '../../lib/supabase'
import { Speaker, speakAll, getRecognition, canListen, canSpeak, hasVoiceFor, unlockSpeech } from '../../lib/voice'
import TeacherAvatar from '../../components/ai/TeacherAvatar'
import LiveTeacher from '../../components/ai/LiveTeacher'
import { Mic, MicOff, Send, Camera, X, Square, RotateCcw, UserRound, Volume2, VolumeX, Plus, Loader2 } from 'lucide-react'

const SUGGESTIONS = {
  en: ['Explain Pythagoras theorem with an example', "What is Newton's third law?", 'How do I find the LCM of two numbers?', 'What is photosynthesis?'],
  ta: ['பித்தாகரஸ் தேற்றத்தை உதாரணத்துடன் விளக்குங்கள்', 'நியூட்டனின் மூன்றாம் விதி என்றால் என்ன?', 'ஒளிச்சேர்க்கை என்றால் என்ன?', 'மீ.சி.ம எப்படி கண்டுபிடிப்பது?'],
}
const FOLLOW_UPS = {
  en: ['Explain it more simply', 'Give me another example', 'Give me a practice question'],
  ta: ['இன்னும் எளிமையாக விளக்குங்கள்', 'இன்னொரு உதாரணம் கொடுங்கள்', 'ஒரு பயிற்சி கேள்வி கொடுங்கள்'],
}
const LABELS = {
  en: { idle: 'Tap the mic and ask your doubt', listening: 'Listening…', thinking: 'Thinking…', speaking: 'Explaining…', placeholder: 'Type your doubt…' },
  ta: { idle: 'மைக்கை அழுத்தி உங்கள் சந்தேகத்தைக் கேளுங்கள்', listening: 'கேட்கிறேன்…', thinking: 'யோசிக்கிறேன்…', speaking: 'விளக்குகிறேன்…', placeholder: 'உங்கள் சந்தேகத்தை எழுதுங்கள்…' },
}

async function resizeImage(file, max = 1280) {
  const img = await new Promise((resolve, reject) => {
    const i = new Image()
    i.onload = () => resolve(i)
    i.onerror = reject
    i.src = URL.createObjectURL(file)
  })
  const scale = Math.min(1, max / Math.max(img.width, img.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(img.width * scale)
  canvas.height = Math.round(img.height * scale)
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', 0.85)
}

function StepTeacher({ tabs }) {
  const router = useRouter()
  const params = useSearchParams()
  const { profile, lang: appLang } = useAppStore()

  const [lang, setLang] = useState(appLang === 'ta' ? 'ta' : 'en')
  const [state, setState] = useState('idle') // idle | listening | thinking | speaking
  const [messages, setMessages] = useState([]) // {role:'student'|'ai', text, image?}
  const [input, setInput] = useState('')
  const [interim, setInterim] = useState('')
  const [image, setImage] = useState(null)
  const [sessionId, setSessionId] = useState(params.get('session'))
  const [chapter, setChapter] = useState(null)
  const [voiceOn, setVoiceOn] = useState(true)
  const [error, setError] = useState('')
  const [handedOver, setHandedOver] = useState(false)

  const speakerRef = useRef(null)
  const recRef = useRef(null)
  const abortRef = useRef(null)
  const endRef = useRef(null)
  const fileRef = useRef(null)
  const unlocked = useRef(false)

  const L = LABELS[lang]
  const chapterId = params.get('chapter')

  useEffect(() => {
    if (chapterId) curriculum.getChapter(chapterId).then(setChapter)
  }, [chapterId])

  // Load an existing AI conversation
  useEffect(() => {
    const id = params.get('session')
    if (!id) return
    supabase
      .from('doubt_messages')
      .select('content, type, sent_at')
      .eq('session_id', id)
      .order('sent_at')
      .then(({ data }) => setMessages((data || []).map((m) => ({ role: m.type === 'ai' ? 'ai' : 'student', text: m.content }))))
  }, [])

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages, interim])

  useEffect(() => () => {
    speakerRef.current?.stop()
    recRef.current?.abort?.()
    abortRef.current?.abort()
  }, [])

  const ensureUnlocked = () => {
    if (!unlocked.current) {
      unlockSpeech()
      unlocked.current = true
    }
  }

  const stopSpeaking = () => {
    speakerRef.current?.stop()
    speakerRef.current = null
    setState((s) => (s === 'speaking' ? 'idle' : s))
  }

  const ask = useCallback(async (text, img = image) => {
    const question = (text || '').trim()
    if (!question && !img) return
    ensureUnlocked()
    stopSpeaking()
    setError('')
    setInput('')
    setInterim('')
    setImage(null)
    setMessages((m) => [...m, { role: 'student', text: question || '📷 Photo question', image: img }, { role: 'ai', text: '' }])
    setState('thinking')

    const speaker = voiceOn && canSpeak()
      ? new Speaker({ lang, onStart: () => setState('speaking'), onEnd: () => setState((s) => (s === 'speaking' || s === 'thinking' ? 'idle' : s)) })
      : null
    speakerRef.current = speaker

    try {
      const { data: { session } } = await supabase.auth.getSession()
      const controller = new AbortController()
      abortRef.current = controller
      const res = await fetch('/api/ai-teacher', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` },
        body: JSON.stringify({ message: question, image: img, lang, sessionId, chapterId }),
      })
      if (!res.ok) {
        const e = await res.json().catch(() => ({}))
        throw new Error(e.error || 'Something went wrong')
      }
      const sid = res.headers.get('X-Session-Id')
      if (sid && sid !== sessionId) {
        setSessionId(sid)
        const url = new URL(window.location.href)
        url.searchParams.set('session', sid)
        window.history.replaceState(null, '', url)
      }

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let full = ''
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        const chunk = decoder.decode(value, { stream: true })
        full += chunk
        speaker?.push(chunk)
        setMessages((m) => {
          const copy = [...m]
          copy[copy.length - 1] = { role: 'ai', text: full }
          return copy
        })
      }
      if (speaker) speaker.finish()
      else setState('idle')
    } catch (e) {
      if (e.name === 'AbortError') return
      setMessages((m) => m.slice(0, -1))
      setError(e.message)
      speaker?.stop()
      setState('idle')
    }
  }, [image, lang, sessionId, chapterId, voiceOn])

  const startListening = () => {
    ensureUnlocked()
    stopSpeaking()
    const rec = getRecognition()
    if (!rec) return
    rec.lang = lang === 'ta' ? 'ta-IN' : 'en-IN'
    rec.interimResults = true
    rec.continuous = false
    let finalText = ''
    rec.onresult = (e) => {
      let text = ''
      for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript
      if (e.results[e.results.length - 1].isFinal) finalText = text
      setInterim(text)
    }
    rec.onerror = (e) => {
      if (e.error === 'not-allowed') setError('Please allow microphone access to talk to the teacher.')
      setState('idle')
    }
    rec.onend = () => {
      recRef.current = null
      const text = finalText || ''
      setInterim('')
      if (text.trim()) ask(text)
      else setState((s) => (s === 'listening' ? 'idle' : s))
    }
    recRef.current = rec
    setState('listening')
    rec.start()
  }

  const stopListening = () => recRef.current?.stop()

  const replay = (text) => {
    ensureUnlocked()
    stopSpeaking()
    speakerRef.current = speakAll(text, { lang, onStart: () => setState('speaking'), onEnd: () => setState('idle') })
  }

  const handOver = async () => {
    if (!sessionId) return
    stopSpeaking()
    const { error: err } = await supabase.from('doubt_sessions').update({ mode: 'teacher', status: 'queued' }).eq('id', sessionId)
    if (err) return setError(err.message)
    setHandedOver(true)
    setTimeout(() => router.push(`/doubts?session=${sessionId}`), 1200)
  }

  const newDoubt = () => {
    stopSpeaking()
    abortRef.current?.abort()
    setMessages([])
    setSessionId(null)
    setHandedOver(false)
    setState('idle')
    router.replace(chapterId ? `/ask?chapter=${chapterId}` : '/ask')
  }

  const onPhoto = async (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    try { setImage(await resizeImage(f)) } catch { setError('Could not read that photo') }
  }

  const busy = state === 'thinking'
  const missingVoice = voiceOn && canSpeak() && !hasVoiceFor(lang)
  const lastAi = [...messages].reverse().find((m) => m.role === 'ai' && m.text)

  return (
    <div className="max-w-3xl mx-auto flex flex-col h-[calc(100dvh-90px)]">
      {tabs}
      {/* Header */}
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-brand-granite">{tabs ? 'Step-by-step' : 'AI Teacher'}</h1>
          <p className="text-xs text-brand-clay truncate">
            {chapter ? `${chapter.subjects?.name_en} · ${chapter.title_en}` : 'Ask any doubt from your syllabus'}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <div className="flex bg-brand-grey rounded-lg p-0.5 text-xs font-semibold">
            {['en', 'ta'].map((l) => (
              <button key={l} onClick={() => setLang(l)} className={`px-2.5 py-1.5 rounded-md ${lang === l ? 'bg-white shadow text-brand-granite' : 'text-brand-clay'}`}>
                {l === 'en' ? 'EN' : 'தமிழ்'}
              </button>
            ))}
          </div>
          <button onClick={() => { if (voiceOn) stopSpeaking(); setVoiceOn(!voiceOn) }} className="p-2 rounded-lg hover:bg-brand-grey" title={voiceOn ? 'Mute teacher' : 'Unmute teacher'}>
            {voiceOn ? <Volume2 className="w-5 h-5 text-brand-granite" /> : <VolumeX className="w-5 h-5 text-brand-clay" />}
          </button>
          {messages.length > 0 && (
            <button onClick={newDoubt} className="p-2 rounded-lg hover:bg-brand-grey" title="New doubt"><Plus className="w-5 h-5" /></button>
          )}
        </div>
      </div>

      {/* Conversation */}
      <div className="flex-1 overflow-y-auto bg-white rounded-2xl border border-brand-grey p-4">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center">
            <TeacherAvatar state={state} size={88} />
            <p className="mt-2 font-semibold text-brand-granite">{state === 'listening' && interim ? `“${interim}”` : L[state]}</p>
            <p className="text-xs text-brand-clay mt-1 max-w-sm">Ask by voice, type, or take a photo of the question. I&apos;ll explain it step by step, like in class.</p>
            <div className="mt-5 grid sm:grid-cols-2 gap-2 w-full max-w-lg">
              {SUGGESTIONS[lang].map((s) => (
                <button key={s} onClick={() => ask(s)} className="text-left text-sm p-3 rounded-xl border border-brand-grey hover:border-brand-orange hover:bg-orange-50 transition-colors">{s}</button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((m, i) =>
              m.role === 'student' ? (
                <div key={i} className="flex justify-end">
                  <div className="max-w-[85%] bg-brand-orange text-white rounded-2xl rounded-br-sm px-4 py-2.5 text-sm">
                    {m.image && <img src={m.image} alt="Question photo" className="rounded-lg mb-2 max-h-48" />}
                    {m.text}
                  </div>
                </div>
              ) : (
                <div key={i} className="flex gap-2 items-start">
                  <div className="flex-shrink-0 -ml-2 -mt-2"><TeacherAvatar size={32} state={i === messages.length - 1 ? state : 'idle'} /></div>
                  <div className="max-w-[85%] bg-brand-grey/60 text-brand-granite rounded-2xl rounded-tl-sm px-4 py-3 text-[15px] leading-relaxed whitespace-pre-wrap">
                    {m.text || <Loader2 className="w-4 h-4 animate-spin text-brand-clay" />}
                    {m.text && (i !== messages.length - 1 || state === 'idle') && canSpeak() && (
                      <button onClick={() => replay(m.text)} className="mt-2 flex items-center gap-1 text-xs font-semibold text-brand-orange">
                        <RotateCcw className="w-3.5 h-3.5" /> Listen again
                      </button>
                    )}
                  </div>
                </div>
              )
            )}
            {state === 'listening' && (
              <div className="flex justify-end"><div className="max-w-[85%] border-2 border-dashed border-brand-orange/40 rounded-2xl px-4 py-2.5 text-sm text-brand-clay">{interim || L.listening}</div></div>
            )}
            {lastAi && state === 'idle' && !handedOver && (
              <div className="flex flex-wrap gap-2 pl-8">
                {FOLLOW_UPS[lang].map((f) => (
                  <button key={f} onClick={() => ask(f, null)} className="text-xs px-3 py-1.5 rounded-full border border-brand-grey bg-white hover:border-brand-orange">{f}</button>
                ))}
                <button onClick={handOver} className="text-xs px-3 py-1.5 rounded-full border border-brand-granite bg-brand-granite text-white flex items-center gap-1">
                  <UserRound className="w-3.5 h-3.5" /> Ask a human teacher
                </button>
              </div>
            )}
            {handedOver && <p className="text-center text-sm text-green-700">Sent to a teacher. Opening your doubt…</p>}
            <div ref={endRef} />
          </div>
        )}
      </div>

      {error && <div className="mt-2 p-2.5 rounded-lg bg-red-50 text-sm text-red-700">{error}</div>}
      {missingVoice && (
        <p className="mt-2 text-xs text-brand-clay">
          {lang === 'ta' ? 'No Tamil voice found on this device, so answers will be shown as text. On iPad/iPhone you can add one in Settings → Accessibility → Spoken Content → Voices.' : 'No English voice found on this device; answers will be shown as text.'}
        </p>
      )}

      {/* Composer */}
      <div className="mt-3">
        {image && (
          <div className="mb-2 inline-flex items-center gap-2 bg-white border border-brand-grey rounded-lg p-1.5 pr-2">
            <img src={image} alt="Selected question" className="h-12 rounded" />
            <span className="text-xs text-brand-clay">Photo attached</span>
            <button onClick={() => setImage(null)}><X className="w-4 h-4" /></button>
          </div>
        )}
        <div className="flex items-center gap-2">
          <button onClick={() => fileRef.current?.click()} disabled={busy || handedOver} className="p-3 rounded-full bg-white border border-brand-grey hover:border-brand-orange disabled:opacity-40" title="Photo of question">
            <Camera className="w-5 h-5" />
          </button>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPhoto} />
          <form onSubmit={(e) => { e.preventDefault(); ask(input) }} className="flex-1 flex items-center bg-white border border-brand-grey rounded-full pl-4 pr-1 focus-within:ring-2 focus-within:ring-brand-orange">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={L.placeholder}
              disabled={busy || handedOver}
              className="flex-1 min-w-0 py-3 text-[15px] outline-none bg-transparent"
            />
            <button type="submit" disabled={busy || handedOver || (!input.trim() && !image)} className="p-2 rounded-full text-brand-orange disabled:opacity-30">
              <Send className="w-5 h-5" />
            </button>
          </form>
          {state === 'speaking' ? (
            <button onClick={stopSpeaking} className="w-14 h-14 rounded-full bg-brand-granite text-white flex items-center justify-center shadow-lg" title="Stop">
              <Square className="w-5 h-5" />
            </button>
          ) : canListen() ? (
            <button
              onClick={state === 'listening' ? stopListening : startListening}
              disabled={busy || handedOver}
              className={`w-14 h-14 rounded-full text-white flex items-center justify-center shadow-lg transition-colors disabled:opacity-40 ${state === 'listening' ? 'bg-green-600 animate-pulse' : 'bg-brand-orange hover:bg-brand-clay'}`}
              title={state === 'listening' ? 'Stop listening' : 'Ask by voice'}
            >
              {state === 'listening' ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  )
}

/** Picks Gemini Live and/or Claude step-by-step based on Settings → AI Teacher. */
function AskTeacher() {
  const params = useSearchParams()
  const [provider, setProvider] = useState(null)
  const [tab, setTab] = useState(null)

  useEffect(() => {
    supabase.from('app_settings').select('value').eq('key', 'ai_teacher').maybeSingle()
      .then(({ data }) => setProvider(data?.value?.provider || 'claude'))
      .catch(() => setProvider('claude'))
  }, [])

  if (!provider) return <div className="h-40 flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-brand-orange" /></div>

  const both = provider === 'both'
  const current = tab || (params.get('session') ? 'step' : provider === 'claude' ? 'step' : 'live')

  const tabs = both ? (
    <div className="flex bg-brand-grey rounded-xl p-1 mb-3 text-sm font-semibold w-full sm:w-auto sm:self-start">
      {[['live', '🎙️ Live voice'], ['step', '📝 Step-by-step']].map(([id, label]) => (
        <button key={id} onClick={() => setTab(id)} className={`flex-1 sm:flex-none px-4 py-2 rounded-lg ${current === id ? 'bg-white shadow text-brand-granite' : 'text-brand-clay'}`}>{label}</button>
      ))}
    </div>
  ) : null

  if (current === 'live') {
    return (
      <div className="max-w-3xl mx-auto flex flex-col h-[calc(100dvh-90px)]">
        {tabs}
        {!both && <h1 className="text-xl font-bold text-brand-granite mb-2">AI Teacher</h1>}
        <div className="flex-1 min-h-0">
          <LiveTeacher chapterId={params.get('chapter')} onSwitchToText={both ? () => setTab('step') : undefined} />
        </div>
      </div>
    )
  }
  return <StepTeacher tabs={tabs} />
}

export default function AskPage() {
  return (
    <Suspense fallback={null}>
      <AskTeacher />
    </Suspense>
  )
}
