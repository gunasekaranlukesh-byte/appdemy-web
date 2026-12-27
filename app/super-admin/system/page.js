'use client'
import { useCallback, useEffect, useState } from 'react'
import { supabase, isSupabaseConfigured } from '../../../lib/supabase'
import { PageHeader, Card } from '../../../components/ui/AppShell'
import { Activity, Database, Server, HardDrive, RefreshCw, CheckCircle, XCircle } from 'lucide-react'

const TABLES = ['profiles', 'standards', 'subjects', 'chapters', 'lessons', 'questions', 'quiz_attempts', 'lesson_progress', 'attention_sessions', 'doubt_sessions', 'doubt_messages', 'subscriptions']
const BUCKETS = ['videos', 'thumbnails', 'materials']

function Status({ ok, label }) {
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded ${ok ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
      {ok ? <CheckCircle className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}{label}
    </span>
  )
}

export default function SystemHealthPage() {
  const [checks, setChecks] = useState(null)
  const [running, setRunning] = useState(false)

  const run = useCallback(async () => {
    setRunning(true)
    const t0 = performance.now()
    const tableResults = await Promise.all(
      TABLES.map(async (t) => {
        const s = performance.now()
        const { count, error } = await supabase.from(t).select('*', { count: 'exact', head: true })
        return { table: t, count, error: error?.message, ms: Math.round(performance.now() - s) }
      })
    )
    const dbMs = Math.round(performance.now() - t0)
    const bucketResults = await Promise.all(
      BUCKETS.map(async (b) => {
        const { data, error } = await supabase.storage.from(b).list('', { limit: 1000 })
        return { bucket: b, folders: data?.length ?? 0, error: error?.message }
      })
    )
    let api = { ok: false, ms: 0 }
    try {
      const s = performance.now()
      const r = await fetch('/api/health', { cache: 'no-store' })
      api = { ...(await r.json()), ok: r.ok, ms: Math.round(performance.now() - s) }
      if (api.database && !api.database.ok) api.error = `Database: ${api.database.error}`
    } catch (e) {
      api = { ok: false, error: e.message }
    }
    const since = new Date(Date.now() - 86400000).toISOString()
    const [{ count: quizzes24 }, { count: doubts24 }, { count: queued }] = await Promise.all([
      supabase.from('quiz_attempts').select('id', { count: 'exact', head: true }).gte('completed_at', since),
      supabase.from('doubt_sessions').select('id', { count: 'exact', head: true }).gte('created_at', since),
      supabase.from('doubt_sessions').select('id', { count: 'exact', head: true }).eq('status', 'queued'),
    ])
    setChecks({ tableResults, dbMs, bucketResults, api, quizzes24, doubts24, queued, at: new Date() })
    setRunning(false)
  }, [])

  useEffect(() => { if (isSupabaseConfigured) run() }, [run])

  const failing = checks ? checks.tableResults.filter((t) => t.error).length + checks.bucketResults.filter((b) => b.error).length + (checks.api.ok ? 0 : 1) : 0

  return (
    <div className="max-w-6xl mx-auto">
      <PageHeader
        title="Platform Health"
        subtitle={checks ? `Last checked ${checks.at.toLocaleTimeString('en-IN')}` : 'Running checks…'}
        action={
          <button onClick={run} disabled={running} className="px-4 py-2 bg-brand-granite text-white rounded-lg text-sm font-semibold flex items-center gap-2 disabled:opacity-50">
            <RefreshCw className={`w-4 h-4 ${running ? 'animate-spin' : ''}`} /> Re-run checks
          </button>
        }
      />

      {checks && (
        <>
          <div className={`mb-6 p-4 rounded-xl border text-sm font-medium ${failing ? 'bg-red-50 border-red-200 text-red-700' : 'bg-green-50 border-green-200 text-green-700'}`}>
            {failing ? `${failing} check(s) failing — see details below.` : 'All systems operational.'}
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <Card><Server className="w-5 h-5 text-brand-orange mb-2" /><p className="text-xs text-brand-clay">App / API</p><p className="font-bold">{checks.api.ok ? `${checks.api.ms} ms` : 'Down'}</p><p className="text-xs text-brand-clay">{checks.api.version ? `v${checks.api.version}` : ''} {checks.api.commit ? `· ${checks.api.commit}` : ''}</p></Card>
            <Card><Database className="w-5 h-5 text-brand-orange mb-2" /><p className="text-xs text-brand-clay">Database (12 tables)</p><p className="font-bold">{checks.dbMs} ms</p></Card>
            <Card><Activity className="w-5 h-5 text-brand-orange mb-2" /><p className="text-xs text-brand-clay">Last 24h</p><p className="font-bold">{checks.quizzes24 ?? 0} quizzes · {checks.doubts24 ?? 0} doubts</p></Card>
            <Card><Activity className="w-5 h-5 text-brand-orange mb-2" /><p className="text-xs text-brand-clay">Doubt queue</p><p className="font-bold">{checks.queued ?? 0} waiting</p></Card>
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            <Card title="Database tables">
              <table className="w-full text-sm">
                <tbody className="divide-y divide-brand-grey">
                  {checks.tableResults.map((t) => (
                    <tr key={t.table}>
                      <td className="py-2 font-mono text-xs">{t.table}</td>
                      <td className="py-2 text-right">{t.error ? '' : (t.count ?? 0).toLocaleString('en-IN')} rows</td>
                      <td className="py-2 text-right w-24"><Status ok={!t.error} label={t.error ? 'error' : `${t.ms}ms`} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
            <Card title="Storage buckets">
              <ul className="divide-y divide-brand-grey text-sm">
                {checks.bucketResults.map((b) => (
                  <li key={b.bucket} className="py-2 flex items-center justify-between">
                    <span className="flex items-center gap-2"><HardDrive className="w-4 h-4 text-brand-clay" />{b.bucket}</span>
                    <span className="flex items-center gap-3">
                      {!b.error && <span className="text-brand-clay text-xs">{b.folders} folders</span>}
                      <Status ok={!b.error} label={b.error ? b.error.slice(0, 30) : 'ok'} />
                    </span>
                  </li>
                ))}
              </ul>
              <h3 className="font-semibold text-brand-granite mt-6 mb-2">Infrastructure</h3>
              <ul className="text-sm space-y-1 text-brand-clay">
                <li>Hosting: Vercel (Git-connected, preview per PR)</li>
                <li>Database, Auth, Storage, Realtime: Supabase</li>
                <li>Payments: Razorpay</li>
              </ul>
            </Card>
          </div>
        </>
      )}
    </div>
  )
}
