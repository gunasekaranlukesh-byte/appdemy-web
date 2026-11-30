'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { useAppStore } from '../../lib/store'
import { curriculum, progress } from '../../lib/supabase'
import { PageHeader, Card, EmptyState } from '../../components/ui/AppShell'
import { FileText, ChevronRight, Lock } from 'lucide-react'

export default function QuizzesPage() {
  const { t } = useTranslation()
  const { profile, hasAccess } = useAppStore()
  const [chapters, setChapters] = useState([])
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!profile?.id) return
    Promise.all([
      profile.standard_id ? curriculum.getChaptersForClass(profile.standard_id) : Promise.resolve([]),
      progress.getQuizHistory(profile.id),
    ]).then(([c, h]) => {
      setChapters(c || [])
      setHistory(h || [])
      setLoading(false)
    })
  }, [profile?.id, profile?.standard_id])

  const best = {}
  history.forEach((a) => {
    const pct = Math.round((a.score / Math.max(1, a.total_questions)) * 100)
    best[a.chapter_id] = Math.max(best[a.chapter_id] ?? 0, pct)
  })

  const bySubject = chapters.reduce((acc, ch) => {
    const k = ch.subjects?.name_en || 'Other'
    ;(acc[k] = acc[k] || []).push(ch)
    return acc
  }, {})

  return (
    <div className="max-w-6xl mx-auto">
      <PageHeader title={t('quizzes')} subtitle="Practise every chapter and track your best score" />

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {loading ? (
            <div className="h-40" />
          ) : chapters.length === 0 ? (
            <EmptyState icon={FileText} title="No quizzes available yet" body="Quizzes for your standard will appear here." />
          ) : (
            Object.entries(bySubject).map(([subject, chs]) => (
              <Card key={subject} title={subject}>
                <div className="space-y-2">
                  {chs.map((ch) => {
                    const open = hasAccess({ is_free: ch.is_free, subject_id: ch.subject_id })
                    return (
                      <Link
                        key={ch.id}
                        href={open ? `/quizzes/${ch.id}` : '/pricing'}
                        className="flex items-center gap-3 p-3 rounded-lg border border-brand-grey hover:border-brand-orange transition-colors"
                      >
                        <span className="w-8 h-8 rounded-lg bg-brand-grey flex items-center justify-center text-xs font-bold">{ch.number}</span>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-brand-granite truncate">{ch.title_en}</p>
                          <p className="text-xs text-brand-clay truncate">{ch.title_ta}</p>
                        </div>
                        {best[ch.id] != null && (
                          <span className={`text-xs font-semibold px-2 py-0.5 rounded ${best[ch.id] >= 70 ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                            Best {best[ch.id]}%
                          </span>
                        )}
                        {open ? <ChevronRight className="w-4 h-4 text-brand-clay" /> : <Lock className="w-4 h-4 text-gray-400" />}
                      </Link>
                    )
                  })}
                </div>
              </Card>
            ))
          )}
        </div>

        <Card title="Recent attempts">
          {history.length === 0 ? (
            <p className="text-sm text-brand-clay">No attempts yet.</p>
          ) : (
            <ul className="divide-y divide-brand-grey">
              {history.slice(0, 10).map((a) => (
                <li key={a.id} className="py-2.5">
                  <div className="flex justify-between text-sm">
                    <span className="font-medium text-brand-granite truncate pr-2">{a.chapters?.title_en}</span>
                    <span className="font-semibold">{a.score}/{a.total_questions}</span>
                  </div>
                  <p className="text-xs text-brand-clay">
                    {a.chapters?.subjects?.name_en} · {new Date(a.completed_at).toLocaleDateString('en-IN')}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}
