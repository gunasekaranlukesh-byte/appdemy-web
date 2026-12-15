'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '../../../lib/supabase'
import { PageHeader, Card } from '../../../components/ui/AppShell'
import { Library, Download, CheckCircle, Loader2, RefreshCw, ExternalLink } from 'lucide-react'

async function api(method, body) {
  const { data: { session } } = await supabase.auth.getSession()
  const res = await fetch('/api/admin/curriculum', {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` },
    body: body ? JSON.stringify(body) : undefined,
  })
  const out = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(out.error || 'Request failed')
  return out
}

export default function CurriculumPage() {
  const [packs, setPacks] = useState(null)
  const [busy, setBusy] = useState(null)
  const [msg, setMsg] = useState(null)

  const load = async () => {
    try { setPacks((await api('GET')).packs) } catch (e) { setMsg({ ok: false, text: e.message }) }
  }
  useEffect(() => { load() }, [])

  const importPack = async (key) => {
    setBusy(key); setMsg(null)
    try {
      const r = await api('POST', { key })
      setMsg({ ok: true, text: `Loaded ${r.lessons} lessons and ${r.questions} quiz questions.` })
      await load()
    } catch (e) { setMsg({ ok: false, text: e.message }) }
    setBusy(null)
  }

  return (
    <div className="max-w-4xl mx-auto">
      <PageHeader
        title="Course Library"
        subtitle="Ready-made interactive, bilingual chapters. Import to publish them to students (re-importing updates them)."
        action={<button onClick={load} className="px-3 py-2 rounded-lg border border-brand-grey bg-white text-sm flex items-center gap-1.5"><RefreshCw className="w-4 h-4" />Refresh</button>}
      />
      {msg && <div className={`mb-4 p-3 rounded-lg text-sm ${msg.ok ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>{msg.text}</div>}
      {!packs ? (
        <div className="h-40 flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-brand-orange" /></div>
      ) : (
        <Card>
          <ul className="divide-y divide-brand-grey">
            {packs.map((p) => (
              <li key={p.key} className="py-3 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-brand-orange/10 flex items-center justify-center flex-shrink-0"><Library className="w-5 h-5 text-brand-orange" /></div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-brand-granite">{p.standard}th {p.subject} · Unit {p.number}: {p.title_en}</p>
                  <p className="text-sm text-brand-clay">{p.title_ta} · {p.lessons} lessons · {p.questions} quiz questions · English + தமிழ்</p>
                  {p.error && <p className="text-xs text-red-600 mt-1">{p.error}</p>}
                </div>
                <div className="flex items-center gap-2">
                  {p.imported && (
                    <>
                      <span className="text-xs font-semibold px-2 py-1 rounded bg-green-100 text-green-700 flex items-center gap-1"><CheckCircle className="w-3.5 h-3.5" />Live · {p.lessons} lessons</span>
                      <Link href={`/learn/${p.chapterId}`} className="p-2 rounded-lg border border-brand-grey" title="Open"><ExternalLink className="w-4 h-4" /></Link>
                    </>
                  )}
                  <button onClick={() => importPack(p.key)} disabled={!!busy} className="px-4 py-2 rounded-lg bg-brand-orange text-white text-sm font-semibold flex items-center gap-1.5 disabled:opacity-50">
                    {busy === p.key ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                    {p.imported ? 'Re-import' : 'Import'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}
