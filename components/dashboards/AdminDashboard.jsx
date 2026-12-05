'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { supabase } from '../../lib/supabase'
import { useAppStore } from '../../lib/store'
import StatCard from '../ui/StatCard'
import { Card } from '../ui/AppShell'
import { Users, TrendingUp, Activity, AlertTriangle, ChevronRight } from 'lucide-react'

const avg = (a) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null)

export default function AdminDashboard() {
  const { t } = useTranslation()
  const { profile } = useAppStore()
  const [d, setD] = useState(null)

  useEffect(() => {
    const load = async () => {
      const now = new Date()
      const weekAgo = new Date(now - 7 * 86400000).toISOString()
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString()
      const [students, subs, quizzes, focus, queued] = await Promise.all([
        supabase.from('profiles').select('id, standard_id').eq('role', 'student'),
        supabase.from('subscriptions').select('plan, amount_paise, created_at, status, expires_at'),
        supabase.from('quiz_attempts').select('student_id, score, total_questions, completed_at').gte('completed_at', weekAgo),
        supabase.from('attention_sessions').select('student_id, avg_score').gte('started_at', weekAgo),
        supabase.from('doubt_sessions').select('id', { count: 'exact', head: true }).eq('status', 'queued'),
      ])
      const S = students.data || []
      const Q = quizzes.data || []
      const F = focus.data || []
      const SUB = subs.data || []
      const activeIds = new Set([...Q.map((q) => q.student_id), ...F.map((f) => f.student_id)])
      const byStd = [9, 10, 11, 12].map((n) => {
        const ids = new Set(S.filter((s) => Number(s.standard_id) === n).map((s) => s.id))
        return {
          std: n,
          students: ids.size,
          quiz: avg(Q.filter((q) => ids.has(q.student_id)).map((q) => (q.score / Math.max(1, q.total_questions)) * 100)),
          focus: avg(F.filter((f) => ids.has(f.student_id) && f.avg_score != null).map((f) => f.avg_score)),
        }
      })
      setD({
        students: S.length,
        activeWeek: activeIds.size,
        monthRevenue: SUB.filter((s) => s.created_at >= monthStart).reduce((m, s) => m + s.amount_paise, 0) / 100,
        activeSubs: SUB.filter((s) => s.status === 'active' && new Date(s.expires_at) > now).length,
        queued: queued.count || 0,
        byStd,
      })
    }
    load()
  }, [])

  return (
    <div className="max-w-6xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-brand-granite">Admin Dashboard</h1>
        <p className="text-sm text-brand-clay mt-1">Platform overview for {profile?.name_en}</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard title={t('totalStudents')} value={d?.students ?? '—'} icon={Users} />
        <StatCard title="Active This Week" value={d?.activeWeek ?? '—'} icon={Activity} color="green-600" />
        <StatCard title={t('monthlyRevenue')} value={d ? `₹${d.monthRevenue.toLocaleString('en-IN')}` : '—'} subtitle={d ? `${d.activeSubs} active subscribers` : ''} icon={TrendingUp} color="brand-clay" />
        <StatCard title="Doubts Waiting" value={d?.queued ?? '—'} icon={AlertTriangle} color="red-500" />
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <Card title="Standards (last 7 days)">
          <div className="divide-y divide-brand-grey">
            {(d?.byStd || []).map((s) => (
              <div key={s.std} className="flex items-center justify-between py-2.5">
                <div>
                  <p className="font-medium text-brand-granite text-sm">{s.std}th Standard</p>
                  <p className="text-xs text-brand-clay">{s.students.toLocaleString('en-IN')} students</p>
                </div>
                <div className="flex gap-6 text-right">
                  <div><p className="text-sm font-bold">{s.quiz ?? '—'}{s.quiz != null && '%'}</p><p className="text-xs text-brand-clay">Quiz</p></div>
                  <div><p className="text-sm font-bold">{s.focus ?? '—'}{s.focus != null && '%'}</p><p className="text-xs text-brand-clay">Focus</p></div>
                </div>
              </div>
            ))}
          </div>
        </Card>
        <Card title="Quick links">
          {[
            ['/admin/users', 'Manage users & roles'],
            ['/admin/revenue', 'Revenue & subscriptions'],
            ['/admin/analytics', 'Content analytics'],
            ['/admin/settings', 'Platform settings'],
          ].map(([href, label]) => (
            <Link key={href} href={href} className="flex items-center justify-between p-3 rounded-lg hover:bg-brand-grey text-sm font-medium">
              {label} <ChevronRight className="w-4 h-4 text-brand-clay" />
            </Link>
          ))}
        </Card>
      </div>
    </div>
  )
}
