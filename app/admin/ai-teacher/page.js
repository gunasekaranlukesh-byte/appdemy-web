'use client'
import { useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import { useAppStore } from '../../../lib/store'
import { PageHeader, Card } from '../../../components/ui/AppShell'
import { Sparkles, KeyRound, CheckCircle, XCircle, Loader2, Trash2, Save, ShieldCheck, ExternalLink } from 'lucide-react'

const VOICES = ['Kore', 'Aoede', 'Leda', 'Zephyr', 'Puck', 'Charon', 'Fenrir', 'Orus']

async function api(method, body) {
  const { data: { session } } = await supabase.auth.getSession()
  const res = await fetch('/api/admin/ai-settings', {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` },
    body: body ? JSON.stringify(body) : undefined,
  })
  const out = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(out.error || 'Request failed')
  return out
}

function KeyField({ name, label, help, link, status, onSave, onRemove, onTest }) {
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(null)
  const [msg, setMsg] = useState(null)
  const run = async (kind, fn) => {
    setBusy(kind); setMsg(null)
    try { const r = await fn(); if (r) setMsg(r) } catch (e) { setMsg({ ok: false, message: e.message }) }
    setBusy(null)
  }
  return (
    <div className="p-4 rounded-xl border border-brand-grey">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-semibold text-brand-granite"><KeyRound className="w-4 h-4 text-brand-orange" />{label}</div>
        {status?.configured ? (
          <span className="text-xs font-semibold px-2 py-0.5 rounded bg-green-100 text-green-700 flex items-center gap-1">
            <CheckCircle className="w-3.5 h-3.5" /> Saved ••••{status.last4}{status.source === 'env' ? ' (Vercel env)' : ''}
          </span>
        ) : (
          <span className="text-xs font-semibold px-2 py-0.5 rounded bg-gray-100 text-gray-600">Not set</span>
        )}
      </div>
      <p className="text-xs text-brand-clay mt-1">{help} <a href={link} target="_blank" rel="noreferrer" className="text-brand-orange inline-flex items-center gap-0.5">Get a key <ExternalLink className="w-3 h-3" /></a></p>
      <div className="flex flex-col sm:flex-row gap-2 mt-3">
        <input
          type="password"
          autoComplete="off"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={status?.configured ? 'Paste a new key to replace' : 'Paste API key'}
          className="flex-1 px-3 py-2 border border-brand-grey rounded-lg text-sm font-mono"
        />
        <div className="flex gap-2">
          <button disabled={!value || !!busy} onClick={() => run('save', async () => { await onSave(name, value); setValue(''); return { ok: true, message: 'Key verified and saved.' } })} className="px-3 py-2 rounded-lg bg-brand-orange text-white text-sm font-semibold disabled:opacity-40 flex items-center gap-1">
            {busy === 'save' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save
          </button>
          <button disabled={(!value && !status?.configured) || !!busy} onClick={() => run('test', () => onTest(name, value))} className="px-3 py-2 rounded-lg border border-brand-grey text-sm font-semibold disabled:opacity-40">
            {busy === 'test' ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Test'}
          </button>
          {status?.configured && status.source === 'db' && (
            <button disabled={!!busy} onClick={() => run('rm', async () => { await onRemove(name); return { ok: true, message: 'Key removed.' } })} className="px-3 py-2 rounded-lg border border-red-200 text-red-600 text-sm" title="Remove key">
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
      {msg && (
        <p className={`text-xs mt-2 flex items-center gap-1 ${msg.ok ? 'text-green-700' : 'text-red-600'}`}>
          {msg.ok ? <CheckCircle className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}{msg.message || (msg.ok ? 'Key works.' : 'Key failed.')}
        </p>
      )}
    </div>
  )
}

export default function AiTeacherSettingsPage() {
  const { profile } = useAppStore()
  const [data, setData] = useState(null)
  const [form, setForm] = useState(null)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState(null)
  const isAdmin = ['admin', 'super_admin'].includes(profile?.role)

  const load = async () => {
    try {
      const d = await api('GET')
      setData(d)
      setForm(d.settings)
    } catch (e) { setToast({ ok: false, text: e.message }) }
  }
  useEffect(() => { if (isAdmin) load() }, [isAdmin])

  const saveSettings = async () => {
    setSaving(true)
    try { const d = await api('POST', { settings: form }); setData(d); setForm(d.settings); setToast({ ok: true, text: 'Settings saved' }) }
    catch (e) { setToast({ ok: false, text: e.message }) }
    setSaving(false)
    setTimeout(() => setToast(null), 3000)
  }
  const saveKey = async (name, value) => setData(await api('POST', { secrets: { [name]: value } }))
  const removeKey = async (name) => setData(await api('POST', { secrets: { [name]: null } }))
  const testKey = (name, value) => api('POST', { test: name, value: value || undefined })

  if (!isAdmin) return <p className="text-sm text-brand-clay">Only admins can change AI settings.</p>
  if (!data || !form) return <div className="h-40 flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-brand-orange" /></div>

  const geminiReady = data.keys.GEMINI_API_KEY?.configured
  const claudeReady = data.keys.ANTHROPIC_API_KEY?.configured

  return (
    <div className="max-w-3xl mx-auto">
      <PageHeader title="AI Teacher" subtitle="Choose the AI that answers students' doubts and connect its API key" />
      {toast && <div className={`mb-4 p-3 rounded-lg text-sm ${toast.ok ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>{toast.text}</div>}

      <Card title="1. Which AI teacher should students use?" className="mb-6">
        <div className="grid sm:grid-cols-3 gap-3">
          {[
            { id: 'gemini', title: 'Gemini Live', desc: 'Real-time voice conversation. Students can interrupt; natural Tamil & English voice.', ready: geminiReady },
            { id: 'claude', title: 'Claude step-by-step', desc: 'Ask by voice, text or photo; detailed written answer read aloud.', ready: claudeReady },
            { id: 'both', title: 'Both', desc: 'Students get a Live voice tab and a Step-by-step tab.', ready: geminiReady && claudeReady },
          ].map((p) => (
            <button key={p.id} onClick={() => setForm({ ...form, provider: p.id })} className={`text-left p-4 rounded-xl border-2 transition-colors ${form.provider === p.id ? 'border-brand-orange bg-orange-50' : 'border-brand-grey hover:border-brand-blue'}`}>
              <p className="font-semibold text-brand-granite flex items-center gap-1.5"><Sparkles className="w-4 h-4 text-brand-orange" />{p.title}</p>
              <p className="text-xs text-brand-clay mt-1">{p.desc}</p>
              {!p.ready && <p className="text-xs text-yellow-700 mt-2">Needs API key below</p>}
            </button>
          ))}
        </div>
      </Card>

      <Card title="2. API keys" className="mb-6">
        <div className="space-y-3">
          <KeyField name="GEMINI_API_KEY" label="Gemini API key" help="Powers the Live voice teacher. Stored securely on the server; students only receive a single-use token that expires in minutes." link="https://aistudio.google.com/apikey" status={data.keys.GEMINI_API_KEY} onSave={saveKey} onRemove={removeKey} onTest={testKey} />
          <KeyField name="ANTHROPIC_API_KEY" label="Claude API key" help="Powers the step-by-step teacher (text, photo and read-aloud answers)." link="https://console.anthropic.com/settings/keys" status={data.keys.ANTHROPIC_API_KEY} onSave={saveKey} onRemove={removeKey} onTest={testKey} />
          <KeyField name="ELEVENLABS_API_KEY" label="ElevenLabs API key (lesson voice)" help="Natural teacher voice for video lessons in English and Tamil. When this key is saved, lessons are narrated with ElevenLabs; each line is recorded once and saved." link="https://elevenlabs.io/app/settings/api-keys" status={data.keys.ELEVENLABS_API_KEY} onSave={saveKey} onRemove={removeKey} onTest={testKey} />
        </div>
        <p className="text-xs text-brand-clay mt-3 flex items-start gap-1.5"><ShieldCheck className="w-4 h-4 text-green-600 flex-shrink-0" />Keys are checked with the provider before saving and are never shown again or sent to students&apos; devices. A key set as a Vercel environment variable takes priority.</p>
      </Card>

      <Card title="3. What the teacher may talk about" className="mb-6">
        <div className="space-y-2">
          {[
            { id: 'syllabus', title: "Student's syllabus", desc: 'Only subjects and chapters of the student’s standard. Focuses on the open chapter when started from a lesson.' },
            { id: 'chapter', title: 'Only the open chapter', desc: 'When started from a lesson, refuses anything outside that chapter.' },
          ].map((s) => (
            <label key={s.id} className={`flex gap-3 p-3 rounded-lg border cursor-pointer ${form.scope === s.id ? 'border-brand-orange bg-orange-50' : 'border-brand-grey'}`}>
              <input type="radio" checked={form.scope === s.id} onChange={() => setForm({ ...form, scope: s.id })} className="mt-1 accent-brand-orange" />
              <span><span className="font-medium text-sm">{s.title}</span><span className="block text-xs text-brand-clay">{s.desc}</span></span>
            </label>
          ))}
        </div>
        <p className="text-xs text-brand-clay mt-3">Tip: add <b>AI teacher notes</b> to each chapter in Content Manager (textbook summary, key formulas, definitions). The teacher teaches from those notes first.</p>
      </Card>

      <Card title="4. Live voice options" className="mb-6">
        <div className="grid sm:grid-cols-2 gap-4 text-sm">
          <label className="block">
            <span className="text-xs font-medium text-brand-clay">Voice</span>
            <select value={form.geminiVoice} onChange={(e) => setForm({ ...form, geminiVoice: e.target.value })} className="mt-1 w-full px-3 py-2 border border-brand-grey rounded-lg">
              {VOICES.map((v) => <option key={v}>{v}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-medium text-brand-clay">Gemini Live model</span>
            <input value={form.geminiModel} onChange={(e) => setForm({ ...form, geminiModel: e.target.value.trim() })} className="mt-1 w-full px-3 py-2 border border-brand-grey rounded-lg font-mono" />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-brand-clay">Live sessions / day (free plan)</span>
            <input type="number" min={0} value={form.liveDailyFree} onChange={(e) => setForm({ ...form, liveDailyFree: e.target.value })} className="mt-1 w-full px-3 py-2 border border-brand-grey rounded-lg" />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-brand-clay">Live sessions / day (paid plans)</span>
            <input type="number" min={0} value={form.liveDailyPaid} onChange={(e) => setForm({ ...form, liveDailyPaid: e.target.value })} className="mt-1 w-full px-3 py-2 border border-brand-grey rounded-lg" />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-brand-clay">Max minutes per session</span>
            <input type="number" min={2} max={30} value={form.liveMinutes} onChange={(e) => setForm({ ...form, liveMinutes: e.target.value })} className="mt-1 w-full px-3 py-2 border border-brand-grey rounded-lg" />
          </label>
        </div>
      </Card>

      <Card title="5. Video lesson voice (ElevenLabs)" className="mb-6">
        <p className="text-xs text-brand-clay mb-3">Optional. Paste a voice ID from ElevenLabs (Voices → pick a voice → copy its ID). Leave empty to use a default voice. Changing a voice re-records lessons the next time they are opened.</p>
        <div className="grid sm:grid-cols-2 gap-4 text-sm">
          <label className="block sm:col-span-2">
            <span className="text-xs font-medium text-brand-clay">Voice model</span>
            <select value={form.lessonModel || 'eleven_v4'} onChange={(e) => setForm({ ...form, lessonModel: e.target.value })} className="mt-1 w-full px-3 py-2 border border-brand-grey rounded-lg">
              <option value="eleven_v4">Eleven v4: most natural and expressive (recommended)</option>
              <option value="eleven_v3">Eleven v3: expressive</option>
              <option value="eleven_multilingual_v2">Multilingual v2: older, steady</option>
              <option value="eleven_flash_v2_5">Flash v2.5: fastest, about half the credits</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-medium text-brand-clay">English voice ID</span>
            <input value={form.lessonVoiceEn || ''} onChange={(e) => setForm({ ...form, lessonVoiceEn: e.target.value.trim() })} placeholder="automatic" className="mt-1 w-full px-3 py-2 border border-brand-grey rounded-lg font-mono" />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-brand-clay">Tamil voice ID</span>
            <input value={form.lessonVoiceTa || ''} onChange={(e) => setForm({ ...form, lessonVoiceTa: e.target.value.trim() })} placeholder="same as English" className="mt-1 w-full px-3 py-2 border border-brand-grey rounded-lg font-mono" />
          </label>
        </div>
      </Card>

      <div className="flex justify-end">
        <button onClick={saveSettings} disabled={saving} className="px-5 py-2.5 rounded-lg bg-brand-orange text-white font-semibold text-sm flex items-center gap-2 disabled:opacity-50">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save settings
        </button>
      </div>
    </div>
  )
}
