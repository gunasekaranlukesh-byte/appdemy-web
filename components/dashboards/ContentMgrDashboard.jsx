'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { supabase } from '../../lib/supabase'
import StatCard from '../ui/StatCard'
import { Card } from '../ui/AppShell'
import { Video, FileText, Shield, Upload, CheckCircle, ChevronRight } from 'lucide-react'

export default function ContentMgrDashboard() {
  const { t } = useTranslation()
  const [d, setD] = useState(null)

  useEffect(() => {
    const load = async () => {
      const today = new Date(); today.setHours(0, 0, 0, 0)
      const [lessons, questions, stds] = await Promise.all([
        supabase.from('lessons').select('id, title_en, status, created_at, chapter_id, chapters(title_en, subjects(name_en, standards(number)))').order('created_at', { ascending: false }),
        supabase.from('questions').select('id, chapter_id', { count: 'exact' }),
        supabase.from('standards').select('id, number, subjects(id, chapters(id))').order('number'),
      ])
      const L = lessons.data || []
      const Q = questions.data || []
      const coverage = (stds.data || []).map((s) => {
        const chapterIds = s.subjects.flatMap((x) => x.chapters.map((c) => c.id))
        const withLessons = new Set(L.filter((l) => l.status === 'published' && chapterIds.includes(l.chapter_id)).map((l) => l.chapter_id))
        const withQuiz = new Set(Q.filter((q) => chapterIds.includes(q.chapter_id)).map((q) => q.chapter_id))
        return { std: s.number, chapters: chapterIds.length, lessons: withLessons.size, quizzes: withQuiz.size }
      })
      setD({
        videos: L.filter((l) => l.status === 'published').length,
        questions: questions.count ?? Q.length,
        pending: L.filter((l) => l.status === 'review'),
        drafts: L.filter((l) => ['draft', 'recording', 'editing'].includes(l.status)).length,
        coverage,
      })
    }
    load()
  }, [])

  return (
    <div className="max-w-6xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-brand-granite">Content Manager Dashboard</h1>
        <p className="text-sm text-brand-clay mt-1">Manage video lessons, quizzes, and curriculum content</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard title="Published Lessons" value={d?.videos ?? '—'} icon={Video} />
        <StatCard title="Quiz Questions" value={d?.questions ?? '—'} icon={FileText} color="brand-clay" />
        <StatCard title="Pending Review" value={d?.pending.length ?? '—'} icon={Shield} color="purple-600" />
        <StatCard title="In Production" value={d?.drafts ?? '—'} subtitle="draft · recording · editing" icon={CheckCircle} color="green-600" />
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <Card title="Pending Review">
          {!d?.pending.length ? (
            <p className="text-sm text-brand-clay">Nothing waiting for review.</p>
          ) : (
            <div className="space-y-2">
              {d.pending.slice(0, 5).map((l) => (
                <div key={l.id} className="flex items-center gap-3 p-3 bg-yellow-50 rounded-lg">
                  <Video className="w-4 h-4 text-yellow-600" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-brand-granite truncate">{l.title_en}</p>
                    <p className="text-xs text-brand-clay">{l.chapters?.subjects?.name_en} · {l.chapters?.subjects?.standards?.number}th</p>
                  </div>
                </div>
              ))}
              <Link href="/content-mgr/review" className="flex items-center justify-end gap-1 text-sm font-medium text-brand-orange pt-1">
                Review all <ChevronRight className="w-4 h-4" />
              </Link>
            </div>
          )}
        </Card>

        <Card title="Content Coverage">
          <div className="space-y-4">
            {(d?.coverage || []).map((c) => (
              <div key={c.std}>
                <div className="flex justify-between text-sm mb-1">
                  <span className="font-medium">{c.std}th Standard</span>
                  <span className="text-brand-clay">{c.lessons}/{c.chapters} chapters with lessons · {c.quizzes} with quizzes</span>
                </div>
                <div className="h-2 bg-brand-grey rounded-full overflow-hidden">
                  <div className="h-full bg-brand-orange" style={{ width: `${c.chapters ? (c.lessons / c.chapters) * 100 : 0}%` }} />
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Link href="/admin/content" className="mt-6 flex items-center gap-4 bg-brand-granite text-white rounded-xl p-6 hover:bg-black transition-colors">
        <Upload className="w-8 h-8 text-brand-orange" />
        <div className="flex-1">
          <h3 className="font-bold">Upload New Content</h3>
          <p className="text-sm text-brand-blue">Upload videos or create quizzes for any chapter</p>
        </div>
        <ChevronRight className="w-5 h-5" />
      </Link>
    </div>
  )
}
