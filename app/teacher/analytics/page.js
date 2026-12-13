'use client'
import { useEffect, useState } from 'react'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import { PageHeader, Card } from '../../../components/ui/AppShell'
import StatCard from '../../../components/ui/StatCard'
import { useTeacherData, avg } from '../../../components/ui/useTeacherData'
import { teacher } from '../../../lib/supabase'
import { useAppStore } from '../../../lib/store'
import { Users, Award, Brain, MessageCircle, Star } from 'lucide-react'

export default function TeacherAnalyticsPage() {
  const { profile } = useAppStore()
  const { loading, students, activity } = useTeacherData()
  const [myDoubts, setMyDoubts] = useState([])

  useEffect(() => {
    if (profile?.id) teacher.getResolvedDoubts(profile.id).then(setMyDoubts)
  }, [profile?.id])

  const activeStudents = students.filter((s) => s.lastActive && Date.now() - new Date(s.lastActive) < 7 * 86400000).length
  const classQuiz = avg(students.filter((s) => s.quizAvg != null).map((s) => s.quizAvg))
  const classFocus = avg(students.filter((s) => s.focusAvg != null).map((s) => s.focusAvg))
  const resolved = myDoubts.filter((d) => d.status === 'resolved')
  const rating = avg(resolved.filter((d) => d.rating).map((d) => d.rating * 20))

  const byStandard = [9, 10, 11, 12].map((n) => {
    const group = students.filter((s) => Number(s.standard_id) === n)
    return {
      std: `${n}th`,
      quiz: avg(group.filter((s) => s.quizAvg != null).map((s) => s.quizAvg)) ?? 0,
      focus: avg(group.filter((s) => s.focusAvg != null).map((s) => s.focusAvg)) ?? 0,
      students: group.length,
    }
  })

  const weekly = (() => {
    const out = []
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000)
      const key = d.toDateString()
      out.push({
        day: d.toLocaleDateString('en-IN', { weekday: 'short' }),
        quizzes: activity?.quizzes.filter((q) => new Date(q.completed_at).toDateString() === key).length || 0,
      })
    }
    return out
  })()

  const struggling = students.filter((s) => (s.quizAvg != null && s.quizAvg < 50) || (s.focusAvg != null && s.focusAvg < 50)).slice(0, 8)

  if (loading) return <div className="h-40" />

  return (
    <div className="max-w-6xl mx-auto">
      <PageHeader title="Class Analytics" subtitle="Last 30 days" />
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
        <StatCard title="Students" value={students.length} subtitle={`${activeStudents} active this week`} icon={Users} />
        <StatCard title="Avg. Quiz Score" value={classQuiz == null ? '—' : `${classQuiz}%`} icon={Award} color="green-600" />
        <StatCard title="Avg. Focus" value={classFocus == null ? '—' : `${classFocus}%`} icon={Brain} color="purple-600" />
        <StatCard title="Doubts Resolved" value={resolved.length} icon={MessageCircle} color="brand-clay" />
        <StatCard title="My Rating" value={rating == null ? '—' : `${(rating / 20).toFixed(1)}/5`} icon={Star} color="brand-granite" />
      </div>

      <div className="grid lg:grid-cols-2 gap-6 mb-6">
        <Card title="Performance by standard">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byStandard}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4E9EB" />
                <XAxis dataKey="std" tick={{ fontSize: 12 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="quiz" name="Quiz %" fill="#FF4A13" radius={[4, 4, 0, 0]} />
                <Bar dataKey="focus" name="Focus %" fill="#A5BAC2" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Quizzes taken (last 7 days)">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weekly}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4E9EB" />
                <XAxis dataKey="day" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="quizzes" fill="#B8563B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card title="Students who need attention">
        {struggling.length === 0 ? (
          <p className="text-sm text-brand-clay">All students are doing well!</p>
        ) : (
          <ul className="divide-y divide-brand-grey">
            {struggling.map((s) => (
              <li key={s.id} className="py-2.5 flex justify-between text-sm">
                <span className="font-medium text-brand-granite">{s.name_en} <span className="text-brand-clay font-normal">· {s.standard_id}th</span></span>
                <span className="text-brand-clay">Quiz {s.quizAvg ?? '—'}% · Focus {s.focusAvg ?? '—'}%</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
