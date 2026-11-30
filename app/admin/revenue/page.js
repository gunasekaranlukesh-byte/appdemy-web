'use client'
import { useEffect, useMemo, useState } from 'react'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, PieChart, Pie, Cell, Legend } from 'recharts'
import { revenue } from '../../../lib/supabase'
import { PageHeader, Card, EmptyState } from '../../../components/ui/AppShell'
import StatCard from '../../../components/ui/StatCard'
import { IndianRupee, Users, TrendingUp, RefreshCw, Download } from 'lucide-react'

const PLAN_LABELS = { monthly_99: 'Monthly (₹99)', yearly_799: 'Annual (₹799)', single_subject_29: 'Per Subject (₹29)', free: 'Free' }
const COLORS = ['#FF4A13', '#B8563B', '#A5BAC2', '#292827']
const inr = (paise) => `₹${Math.round(paise / 100).toLocaleString('en-IN')}`

export default function RevenuePage() {
  const [subs, setSubs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    revenue.getSubscriptions(365).then(({ data, error }) => {
      setSubs(data)
      setError(error?.message)
      setLoading(false)
    })
  }, [])

  const stats = useMemo(() => {
    const now = new Date()
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
    const active = subs.filter((s) => s.status === 'active' && new Date(s.expires_at) > now)
    // MRR: normalise annual plans to monthly
    const mrr = active.reduce((m, s) => m + (s.plan === 'yearly_799' ? s.amount_paise / 12 : s.amount_paise), 0)
    const thisMonth = subs.filter((s) => new Date(s.created_at) >= monthStart).reduce((m, s) => m + s.amount_paise, 0)
    const total = subs.reduce((m, s) => m + s.amount_paise, 0)

    const months = []
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
      const next = new Date(d.getFullYear(), d.getMonth() + 1, 1)
      months.push({
        month: d.toLocaleDateString('en-IN', { month: 'short' }),
        revenue: Math.round(subs.filter((s) => new Date(s.created_at) >= d && new Date(s.created_at) < next).reduce((m, s) => m + s.amount_paise, 0) / 100),
      })
    }
    const byPlan = Object.entries(
      subs.reduce((acc, s) => ({ ...acc, [s.plan]: (acc[s.plan] || 0) + s.amount_paise / 100 }), {})
    ).map(([plan, value]) => ({ name: PLAN_LABELS[plan] || plan, value: Math.round(value) }))

    const expired = subs.filter((s) => new Date(s.expires_at) < now && new Date(s.expires_at) > new Date(now - 30 * 86400000)).length
    const churn = active.length + expired ? Math.round((expired / (active.length + expired)) * 100) : 0
    return { active: active.length, mrr, thisMonth, total, months, byPlan, churn }
  }, [subs])

  const exportCsv = () => {
    const rows = [['date', 'student', 'phone', 'plan', 'amount_inr', 'status', 'expires_at']]
    subs.forEach((s) => rows.push([s.created_at, s.profiles?.name_en || '', s.profiles?.phone || '', s.plan, s.amount_paise / 100, s.status, s.expires_at]))
    const blob = new Blob([rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `appdemy-revenue-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
  }

  if (loading) return <div className="h-40" />

  return (
    <div className="max-w-6xl mx-auto">
      <PageHeader
        title="Revenue"
        subtitle="Last 12 months of subscriptions"
        action={
          <button onClick={exportCsv} disabled={!subs.length} className="px-4 py-2 bg-white border border-brand-grey rounded-lg text-sm font-medium flex items-center gap-2 disabled:opacity-50">
            <Download className="w-4 h-4" /> Export CSV
          </button>
        }
      />
      {error && <div className="mb-4 p-3 rounded-lg bg-red-50 text-sm text-red-700">{error}</div>}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard title="MRR" value={inr(stats.mrr)} subtitle="annual plans ÷ 12" icon={TrendingUp} />
        <StatCard title="This Month" value={inr(stats.thisMonth)} icon={IndianRupee} color="green-600" />
        <StatCard title="Active Subscribers" value={stats.active} icon={Users} color="brand-clay" />
        <StatCard title="Churn (30d)" value={`${stats.churn}%`} icon={RefreshCw} color="red-500" />
      </div>

      {subs.length === 0 ? (
        <EmptyState icon={IndianRupee} title="No payments yet" body="Revenue will appear once students subscribe." />
      ) : (
        <>
          <div className="grid lg:grid-cols-3 gap-6 mb-6">
            <Card title="Monthly revenue (₹)" className="lg:col-span-2">
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.months}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E4E9EB" />
                    <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(v) => `₹${v.toLocaleString('en-IN')}`} />
                    <Bar dataKey="revenue" fill="#FF4A13" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Card title="Revenue by plan">
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={stats.byPlan} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80}>
                      {stats.byPlan.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Pie>
                    <Tooltip formatter={(v) => `₹${v.toLocaleString('en-IN')}`} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <Card title="Recent payments">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase text-brand-clay">
                  <tr><th className="py-2">Date</th><th>Student</th><th>Plan</th><th className="text-right">Amount</th><th className="text-right">Status</th></tr>
                </thead>
                <tbody className="divide-y divide-brand-grey">
                  {subs.slice(0, 25).map((s) => (
                    <tr key={s.id}>
                      <td className="py-2.5">{new Date(s.created_at).toLocaleDateString('en-IN')}</td>
                      <td>{s.profiles?.name_en || '—'}</td>
                      <td>{PLAN_LABELS[s.plan] || s.plan}</td>
                      <td className="text-right font-medium">{inr(s.amount_paise)}</td>
                      <td className="text-right capitalize">{s.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  )
}
