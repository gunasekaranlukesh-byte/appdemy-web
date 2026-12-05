'use client'
import { useState } from 'react'
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from 'recharts'
import { PageHeader, Card, EmptyState } from '../../../components/ui/AppShell'
import StatCard from '../../../components/ui/StatCard'
import ChildPicker from '../../../components/parent/ChildPicker'
import LinkChildForm from '../../../components/parent/LinkChildForm'
import { useChildren, useChildReport, summarise } from '../../../components/parent/useChildren'
import { Users, BookOpen, Award, Brain, Calendar } from 'lucide-react'

function dailySeries(report, days) {
  const out = []
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000)
    const key = d.toDateString()
    const q = report.quizzes.filter((x) => new Date(x.completed_at).toDateString() === key)
    const f = report.focus.filter((x) => new Date(x.started_at).toDateString() === key && x.avg_score != null)
    out.push({
      day: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
      quiz: q.length ? Math.round(q.reduce((a, x) => a + (x.score / Math.max(1, x.total_questions)) * 100, 0) / q.length) : null,
      focus: f.length ? Math.round(f.reduce((a, x) => a + x.avg_score, 0) / f.length) : null,
    })
  }
  return out
}

export default function ParentProgressPage() {
  const [days, setDays] = useState(30)
  const { children, selected, setSelectedId, loading, reload } = useChildren()
  const report = useChildReport(selected?.id, days)
  const summary = summarise(report)

  if (loading) return <div className="h-40" />
  if (!children.length) {
    return (
      <div className="max-w-2xl mx-auto">
        <PageHeader title="Child's Progress" />
        <LinkChildForm onLinked={reload} />
      </div>
    )
  }

  return (
    <div className="max-w-6xl mx-auto">
      <PageHeader
        title="Child's Progress"
        subtitle={selected?.name_en}
        action={
          <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="px-3 py-2 border border-brand-grey rounded-lg text-sm bg-white">
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>
        }
      />
      <ChildPicker kids={children} selected={selected} onSelect={setSelectedId} />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard title="Current Streak" value={`${summary?.streak ?? 0} 🔥`} icon={Calendar} />
        <StatCard title="Lessons Completed" value={summary?.lessonsCompleted ?? 0} subtitle={`${summary?.lessonsTouched ?? 0} started`} icon={BookOpen} color="brand-clay" />
        <StatCard title="Avg. Quiz Score" value={summary?.avgQuiz == null ? '—' : `${summary.avgQuiz}%`} icon={Award} color="green-600" />
        <StatCard title="Avg. Focus" value={summary?.avgFocus == null ? '—' : `${summary.avgFocus}%`} icon={Brain} color="purple-600" />
      </div>

      <Card title="Daily quiz score & focus">
        {report && (report.quizzes.length || report.focus.length) ? (
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={dailySeries(report, days)}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4E9EB" />
                <XAxis dataKey="day" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="quiz" name="Quiz %" stroke="#FF4A13" strokeWidth={2} connectNulls dot={false} />
                <Line type="monotone" dataKey="focus" name="Focus %" stroke="#B8563B" strokeWidth={2} connectNulls dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <EmptyState icon={Users} title="No activity in this period" body="Encourage a lesson or quiz today!" />
        )}
      </Card>
    </div>
  )
}
