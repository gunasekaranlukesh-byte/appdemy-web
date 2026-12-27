'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  Sparkles, Lightbulb, MapPin, CheckCircle2, XCircle, ChevronRight, ChevronLeft, RotateCcw,
  Sigma, ListChecks, BookOpenCheck, Mic, Trophy, Eye, Languages,
} from 'lucide-react'

/* Interactive, bilingual lesson player. Blocks appear one at a time (tap Continue);
   questions must be answered before moving on. Schema: data/curriculum/SCHEMA.md */

const UI = {
  en: { continue: 'Continue', check: 'Quick check', tf: 'True or false?', t: 'True', f: 'False', correct: 'Correct!', wrong: 'Not quite.', answer: 'Answer', nextStep: 'Show next step', showAnswer: 'Show answer', example: 'Worked example', formula: 'Formula', key: 'Key points', cards: 'Flashcards', tapFlip: 'Tap the card to flip', real: 'In real life', tip: 'Exam tip', summary: 'Remember', done: 'Lesson complete!', score: 'Questions right', next: 'Next lesson', quiz: 'Take the chapter quiz', ask: 'Ask the AI teacher', replay: 'Restart lesson', step: 'Step' },
  ta: { continue: 'தொடர்க', check: 'சிறு சோதனை', tf: 'சரியா தவறா?', t: 'சரி', f: 'தவறு', correct: 'சரியான விடை!', wrong: 'சற்று தவறு.', answer: 'விடை', nextStep: 'அடுத்த படி', showAnswer: 'விடையைக் காட்டு', example: 'எடுத்துக்காட்டு', formula: 'சூத்திரம்', key: 'முக்கியக் கருத்துகள்', cards: 'நினைவு அட்டைகள்', tapFlip: 'அட்டையைத் திருப்ப தட்டவும்', real: 'அன்றாட வாழ்வில்', tip: 'தேர்வுக் குறிப்பு', summary: 'நினைவில் கொள்க', done: 'பாடம் நிறைவு!', score: 'சரியான விடைகள்', next: 'அடுத்த பாடம்', quiz: 'அத்தியாய வினாடி வினா', ask: 'AI ஆசிரியரிடம் கேள்', replay: 'மீண்டும் தொடங்கு', step: 'படி' },
}

/** **bold**, line breaks and "- " bullets */
function Rich({ text, className = '' }) {
  if (!text) return null
  const lines = String(text).split('\n')
  const inline = (s, k) =>
    s.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
      part.startsWith('**') && part.endsWith('**') ? <strong key={`${k}-${i}`} className="font-semibold text-brand-granite">{part.slice(2, -2)}</strong> : <span key={`${k}-${i}`}>{part}</span>
    )
  const out = []
  let bullets = []
  const flush = (k) => {
    if (bullets.length) out.push(<ul key={`ul-${k}`} className="list-disc pl-5 space-y-1 my-1">{bullets.map((b, i) => <li key={i}>{inline(b, `b${k}${i}`)}</li>)}</ul>)
    bullets = []
  }
  lines.forEach((line, i) => {
    if (/^\s*-\s+/.test(line)) bullets.push(line.replace(/^\s*-\s+/, ''))
    else { flush(i); if (line.trim()) out.push(<p key={i} className="my-1">{inline(line, i)}</p>) }
  })
  flush('end')
  return <div className={`leading-relaxed ${className}`}>{out}</div>
}

const pick = (obj, key, lang) => obj?.[`${key}_${lang}`] ?? obj?.[`${key}_en`]
const pickPair = (p, lang) => p?.[lang] ?? p?.en

function Shell({ icon: Icon, label, tone = 'default', children }) {
  const tones = {
    default: 'bg-white border-brand-grey',
    orange: 'bg-orange-50 border-orange-200',
    blue: 'bg-sky-50 border-sky-200',
    green: 'bg-green-50 border-green-200',
    yellow: 'bg-amber-50 border-amber-200',
    dark: 'bg-brand-granite border-brand-granite text-white',
  }
  return (
    <div className={`rounded-2xl border p-5 sm:p-6 ${tones[tone]} animate-[fadeIn_.25s_ease-out]`}>
      {label && (
        <p className={`text-xs font-bold uppercase tracking-wide mb-2 flex items-center gap-1.5 ${tone === 'dark' ? 'text-orange-300' : 'text-brand-clay'}`}>
          {Icon && <Icon className="w-4 h-4" />}{label}
        </p>
      )}
      {children}
    </div>
  )
}

function Choice({ options, correct, onAnswered, explanation, lang, labels }) {
  const [picked, setPicked] = useState(null)
  const answered = picked !== null
  return (
    <>
      <div className="grid gap-2.5">
        {options.map((o, i) => {
          const isRight = i === correct
          const cls = !answered ? 'border-brand-grey bg-white hover:border-brand-orange active:scale-[0.99]'
            : isRight ? 'border-green-500 bg-green-50'
            : i === picked ? 'border-red-400 bg-red-50' : 'border-brand-grey bg-white opacity-60'
          return (
            <button key={i} disabled={answered} onClick={() => { setPicked(i); onAnswered(i === correct) }}
              className={`text-left px-4 py-3 rounded-xl border-2 text-[15px] transition-all flex items-center gap-3 ${cls}`}>
              <span className="w-7 h-7 rounded-full border-2 border-current flex items-center justify-center text-xs font-bold flex-shrink-0 opacity-70">{String.fromCharCode(65 + i)}</span>
              <span className="flex-1">{o}</span>
              {answered && isRight && <CheckCircle2 className="w-5 h-5 text-green-600" />}
              {answered && i === picked && !isRight && <XCircle className="w-5 h-5 text-red-500" />}
            </button>
          )
        })}
      </div>
      {answered && (
        <div className={`mt-4 p-4 rounded-xl text-sm ${picked === correct ? 'bg-green-100 text-green-900' : 'bg-amber-100 text-amber-900'}`}>
          <p className="font-bold mb-1">{picked === correct ? `🎉 ${labels.correct}` : labels.wrong}</p>
          <Rich text={explanation} />
        </div>
      )}
    </>
  )
}

function Block({ b, lang, L, onGate }) {
  // onGate(true) = this block is satisfied; interactive blocks call it after the student acts
  const [steps, setSteps] = useState(0)
  const [flip, setFlip] = useState(false)
  const [card, setCard] = useState(0)

  useEffect(() => {
    if (!['check', 'truefalse', 'example'].includes(b.type)) onGate(true)
  }, [])

  switch (b.type) {
    case 'intro':
      return <Shell icon={Sparkles} tone="orange"><Rich text={pick(b, 'text', lang)} className="text-[17px] text-brand-granite" /></Shell>
    case 'concept':
      return (
        <Shell>
          <h3 className="text-lg font-bold text-brand-granite mb-2">{pick(b, 'heading', lang)}</h3>
          <Rich text={pick(b, 'text', lang)} className="text-[15px] text-brand-granite/90" />
        </Shell>
      )
    case 'keypoints':
      return (
        <Shell icon={ListChecks} label={L.key}>
          <ul className="space-y-2">{b.items.map((it, i) => <li key={i} className="flex gap-2 text-[15px]"><CheckCircle2 className="w-5 h-5 text-brand-orange flex-shrink-0 mt-0.5" /><Rich text={pickPair(it, lang)} /></li>)}</ul>
        </Shell>
      )
    case 'formula':
      return (
        <Shell icon={Sigma} label={`${L.formula} · ${pick(b, 'label', lang)}`} tone="dark">
          <p className="text-2xl sm:text-3xl font-mono font-semibold text-center py-3 tracking-wide break-words">{b.formula}</p>
          <Rich text={pick(b, 'note', lang)} className="text-sm text-white/80" />
        </Shell>
      )
    case 'example': {
      const done = steps >= b.steps.length
      return (
        <Shell icon={BookOpenCheck} label={L.example} tone="blue">
          <Rich text={pick(b, 'problem', lang)} className="font-medium text-brand-granite text-[15px] mb-3" />
          <ol className="space-y-2">
            {b.steps.slice(0, steps).map((s, i) => (
              <li key={i} className="flex gap-3 bg-white rounded-xl p-3 border border-sky-100 animate-[fadeIn_.25s_ease-out]">
                <span className="w-6 h-6 rounded-full bg-sky-600 text-white text-xs font-bold flex items-center justify-center flex-shrink-0">{i + 1}</span>
                <Rich text={pickPair(s, lang)} className="text-[15px]" />
              </li>
            ))}
          </ol>
          {done ? (
            <div className="mt-3 p-3 rounded-xl bg-green-100 text-green-900 text-[15px]"><span className="font-bold">{L.answer}: </span><Rich text={pick(b, 'answer', lang)} className="inline" /></div>
          ) : (
            <button onClick={() => { const n = steps + 1; setSteps(n); if (n >= b.steps.length) onGate(true) }}
              className="mt-3 px-4 py-2.5 rounded-xl bg-sky-600 text-white text-sm font-semibold flex items-center gap-1.5">
              <Eye className="w-4 h-4" />{steps === b.steps.length - 1 ? L.showAnswer : `${L.nextStep} (${steps + 1}/${b.steps.length})`}
            </button>
          )}
        </Shell>
      )
    }
    case 'check':
      return (
        <Shell icon={Sparkles} label={L.check}>
          <Rich text={pick(b, 'question', lang)} className="font-semibold text-brand-granite text-[16px] mb-3" />
          <Choice options={b.options.map((o) => pickPair(o, lang))} correct={b.correct} explanation={pick(b, 'explanation', lang)} lang={lang} labels={L}
            onAnswered={(ok) => onGate(true, ok)} />
        </Shell>
      )
    case 'truefalse':
      return (
        <Shell icon={Sparkles} label={L.tf}>
          <Rich text={pick(b, 'statement', lang)} className="font-semibold text-brand-granite text-[16px] mb-3" />
          <Choice options={[L.t, L.f]} correct={b.answer ? 0 : 1} explanation={pick(b, 'explanation', lang)} lang={lang} labels={L}
            onAnswered={(ok) => onGate(true, ok)} />
        </Shell>
      )
    case 'flashcards': {
      const c = b.cards[card]
      return (
        <Shell icon={RotateCcw} label={`${L.cards} · ${card + 1}/${b.cards.length}`}>
          <button onClick={() => setFlip((f) => !f)}
            className={`w-full min-h-[150px] rounded-2xl p-6 flex items-center justify-center text-center transition-colors ${flip ? 'bg-brand-orange text-white' : 'bg-brand-grey/60 text-brand-granite'}`}>
            <Rich text={flip ? pick(c, 'back', lang) : pick(c, 'front', lang)} className={flip ? 'text-[16px]' : 'text-xl font-bold'} />
          </button>
          <div className="flex items-center justify-between mt-3">
            <button disabled={card === 0} onClick={() => { setCard(card - 1); setFlip(false) }} className="p-2 rounded-lg border border-brand-grey disabled:opacity-30"><ChevronLeft className="w-5 h-5" /></button>
            <span className="text-xs text-brand-clay">{L.tapFlip}</span>
            <button disabled={card === b.cards.length - 1} onClick={() => { setCard(card + 1); setFlip(false) }} className="p-2 rounded-lg border border-brand-grey disabled:opacity-30"><ChevronRight className="w-5 h-5" /></button>
          </div>
        </Shell>
      )
    }
    case 'realworld':
      return <Shell icon={MapPin} label={L.real} tone="green"><Rich text={pick(b, 'text', lang)} className="text-[15px]" /></Shell>
    case 'tip':
      return <Shell icon={Lightbulb} label={L.tip} tone="yellow"><Rich text={pick(b, 'text', lang)} className="text-[15px]" /></Shell>
    case 'summary':
      return (
        <Shell icon={Trophy} label={L.summary} tone="orange">
          <ul className="space-y-2">{b.items.map((it, i) => <li key={i} className="flex gap-2 text-[15px]"><span className="text-brand-orange font-bold">✓</span><Rich text={pickPair(it, lang)} /></li>)}</ul>
        </Shell>
      )
    default:
      return null
  }
}

export default function InteractiveLesson({ lesson, chapterId, lang: initialLang = 'en', nextHref, onComplete }) {
  const blocks = useMemo(() => lesson?.content_json?.blocks || [], [lesson?.id])
  const [lang, setLang] = useState(initialLang === 'ta' ? 'ta' : 'en')
  const [shown, setShown] = useState(1)
  const [gates, setGates] = useState({})
  const [score, setScore] = useState({ right: 0, total: 0 })
  const [finished, setFinished] = useState(false)
  const endRef = useRef(null)
  const L = UI[lang]

  // The parent remounts this component per lesson (key={lesson.id}), so no reset effect is needed.
  // (A reset effect here used to run after the first block's onGate and re-lock Continue.)
  const didMount = useRef(false)
  useEffect(() => {
    if (!didMount.current) { didMount.current = true; return } // don't jump the page on open
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [shown, finished])

  const gate = (i) => (ok, correct) => {
    setGates((g) => (g[i] ? g : { ...g, [i]: ok }))
    if (typeof correct === 'boolean') setScore((s) => ({ right: s.right + (correct ? 1 : 0), total: s.total + 1 }))
  }
  // Reading blocks are always open; only questions and worked examples wait for the student.
  const GATED = ['check', 'truefalse', 'example']
  const currentOpen = !GATED.includes(blocks[shown - 1]?.type) || !!gates[shown - 1]
  const atEnd = shown >= blocks.length
  const progress = Math.round(((finished ? blocks.length : shown - (currentOpen ? 0 : 1)) / Math.max(1, blocks.length)) * 100)

  const next = () => {
    if (atEnd) {
      setFinished(true)
      onComplete?.(score)
    } else setShown((n) => n + 1)
  }

  return (
    <div className="max-w-2xl mx-auto">
      <div className="sticky top-[57px] z-20 -mx-4 px-4 py-3 bg-gray-50/95 backdrop-blur border-b border-brand-grey mb-4">
        <div className="flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-brand-granite truncate">{pick(lesson, 'title', lang)}</p>
            <div className="h-2 bg-brand-grey rounded-full mt-1.5 overflow-hidden">
              <div className="h-full bg-brand-orange rounded-full transition-all duration-300" style={{ width: `${progress}%` }} />
            </div>
          </div>
          <button onClick={() => setLang(lang === 'en' ? 'ta' : 'en')} className="px-3 py-1.5 rounded-lg border border-brand-grey bg-white text-xs font-semibold flex items-center gap-1" title="Switch language">
            <Languages className="w-4 h-4" />{lang === 'en' ? 'தமிழ்' : 'English'}
          </button>
        </div>
      </div>

      <div className="space-y-4">
        {blocks.slice(0, shown).map((b, i) => (
          <Block key={`${lesson.id}-${i}`} b={b} lang={lang} L={L} onGate={gate(i)} />
        ))}
      </div>

      {!finished ? (
        <div className="sticky bottom-4 mt-5 flex justify-center">
          <button onClick={next} disabled={!currentOpen}
            className="px-8 py-3.5 rounded-full bg-brand-orange text-white font-semibold shadow-lg flex items-center gap-2 disabled:opacity-40 disabled:shadow-none transition-opacity">
            {L.continue}<ChevronRight className="w-5 h-5" />
          </button>
        </div>
      ) : (
        <div className="mt-6 rounded-2xl p-6 text-center text-white" style={{ background: 'linear-gradient(135deg,#FF4A13,#B8563B)' }}>
          <Trophy className="w-12 h-12 mx-auto mb-2" />
          <p className="text-2xl font-bold">{L.done}</p>
          {score.total > 0 && <p className="mt-1 text-white/90">{L.score}: {score.right}/{score.total}</p>}
          <div className="mt-5 grid sm:grid-cols-3 gap-2">
            {nextHref ? (
              <Link href={nextHref} className="py-3 rounded-xl bg-white text-brand-orange font-semibold">{L.next} →</Link>
            ) : (
              <Link href={`/quizzes/${chapterId}`} className="py-3 rounded-xl bg-white text-brand-orange font-semibold">{L.quiz} →</Link>
            )}
            <Link href={`/ask?chapter=${chapterId}`} className="py-3 rounded-xl bg-white/20 font-semibold flex items-center justify-center gap-1.5"><Mic className="w-4 h-4" />{L.ask}</Link>
            <button onClick={() => { setShown(1); setGates({}); setScore({ right: 0, total: 0 }); setFinished(false); window.scrollTo({ top: 0 }) }} className="py-3 rounded-xl bg-white/20 font-semibold flex items-center justify-center gap-1.5"><RotateCcw className="w-4 h-4" />{L.replay}</button>
          </div>
        </div>
      )}
      <div ref={endRef} className="h-24" />
    </div>
  )
}
