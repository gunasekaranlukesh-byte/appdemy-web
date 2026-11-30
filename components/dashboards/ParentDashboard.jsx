'use client'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import StatCard from '../ui/StatCard'
import { Card } from '../ui/AppShell'
import LinkChildForm from '../parent/LinkChildForm'
import ChildPicker from '../parent/ChildPicker'
import { useChildren, useChildReport, summarise } from '../parent/useChildren'
import { BookOpen, Award, Brain, Calendar, ChevronRight } from 'lucide-react'

export default function ParentDashboard() {
  const { t } = useTranslation()
  const { children, selected, setSelectedId, loading, reload } = useChildren()
  const summary = summarise(useChildReport(selected?.id))

  if (loading) return <div className="h-40" />

  if (!children.length) {
    return (
      <div className="max-w-2xl mx-auto">
        <h1 className="text-2xl font-bold text-brand-granite mb-2">{t('childProgress')} 👪</h1>
        <p className="text-sm text-brand-clay mb-6">Link your child&apos;s account to see their weekly learning progress.</p>
        <LinkChildForm onLinked={reload} />
      </div>
    )
  }

  return (
    <div className="max-w-6xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-brand-granite">{t('childProgress')} 👪</h1>
        <p className="text-sm text-brand-clay mt-1">
          This week for {selected?.name_en}{selected?.standard_id ? ` (${selected.standard_id}th Standard)` : ''}
        </p>
      </div>
      <ChildPicker kids={children} selected={selected} onSelect={setSelectedId} />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard title={t('streak')} value={`${summary?.streak ?? 0} 🔥`} subtitle={`Best: ${summary?.longestStreak ?? 0} days`} icon={Calendar} />
        <StatCard title="Lessons Completed" value={summary?.lessonsCompleted ?? 0} subtitle="this week" icon={BookOpen} color="brand-clay" />
        <StatCard title="Avg. Quiz Score" value={summary?.avgQuiz == null ? '—' : `${summary.avgQuiz}%`} subtitle={`${summary?.quizzesTaken ?? 0} quizzes`} icon={Award} color="green-600" />
        <StatCard title={t('focusScore')} value={summary?.avgFocus == null ? '—' : `${summary.avgFocus}%`} subtitle={`${summary?.focusMinutes ?? 0} min tracked`} icon={Brain} color="purple-600" />
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <Card title="Subject-wise Performance">
          {summary?.subjects?.length ? (
            <div className="space-y-3">
              {summary.subjects.map((s) => (
                <div key={s.name}>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="font-medium text-brand-granite">{s.name}</span>
                    <span className="text-brand-clay">{s.score}% · {s.attempts} quiz{s.attempts > 1 ? 'zes' : ''}</span>
                  </div>
                  <div className="h-2 bg-brand-grey rounded-full overflow-hidden">
                    <div className="h-full bg-brand-orange rounded-full" style={{ width: `${s.score}%` }} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-brand-clay">No quizzes taken this week yet.</p>
          )}
        </Card>
        <Card title="More">
          <div className="space-y-2">
            {[
              { href: '/parent/progress', label: 'Detailed progress & trends' },
              { href: '/parent/reports', label: 'Weekly report (printable)' },
            ].map((l) => (
              <Link key={l.href} href={l.href} className="flex items-center justify-between p-3 rounded-lg hover:bg-brand-grey text-sm font-medium text-brand-granite">
                {l.label} <ChevronRight className="w-4 h-4 text-brand-clay" />
              </Link>
            ))}
          </div>
          <div className="mt-4 pt-4 border-t border-brand-grey">
            <LinkChildForm onLinked={reload} />
          </div>
        </Card>
      </div>
    </div>
  )
}
