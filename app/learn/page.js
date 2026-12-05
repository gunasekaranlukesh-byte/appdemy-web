'use client'
import { Suspense, useState, useEffect } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { useAppStore } from '../../lib/store'
import { curriculum } from '../../lib/supabase'
import { EmptyState } from '../../components/ui/AppShell'
import { BookOpen, Play, Lock, ChevronRight } from 'lucide-react'

function LearnContent() {
  const { t } = useTranslation()
  const router = useRouter()
  const searchParams = useSearchParams()
  const subjectParam = searchParams.get('subject')
  const { profile, hasAccess, lang } = useAppStore()

  const [subjects, setSubjects] = useState([])
  const [chapters, setChapters] = useState([])
  const [selectedChapter, setSelectedChapter] = useState(null)
  const [lessons, setLessons] = useState([])
  const [loading, setLoading] = useState(true)

  const subjectId = subjectParam || subjects[0]?.id

  useEffect(() => {
    if (!profile?.standard_id) return
    curriculum.getSubjectsForClass(profile.standard_id).then((s) => setSubjects(s || []))
  }, [profile?.standard_id])

  useEffect(() => {
    if (!subjectId) {
      setLoading(false)
      return
    }
    let cancelled = false
    const load = async () => {
      setLoading(true)
      const chaps = (await curriculum.getChapters(subjectId)) || []
      if (cancelled) return
      setChapters(chaps)
      setSelectedChapter(chaps[0] || null)
      setLessons(chaps[0] ? (await curriculum.getLessons(chaps[0].id)) || [] : [])
      setLoading(false)
    }
    load()
    return () => { cancelled = true }
  }, [subjectId])

  const handleChapterSelect = async (chapter) => {
    setSelectedChapter(chapter)
    setLessons((await curriculum.getLessons(chapter.id)) || [])
  }

  const title = (o) => (lang === 'ta' && (o?.title_ta || o?.name_ta)) || o?.title_en || o?.name_en

  return (
    <div className="max-w-6xl mx-auto">
      <div className="flex items-center gap-2 text-sm text-brand-clay mb-4">
        <Link href="/dashboard" className="hover:text-brand-orange">{t('dashboard')}</Link>
        <ChevronRight className="w-4 h-4" />
        <span className="text-brand-granite font-medium">{t('lessons')}</span>
      </div>

      {subjects.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-2 mb-4">
          {subjects.map((s) => (
            <button
              key={s.id}
              onClick={() => router.replace(`/learn?subject=${s.id}`)}
              className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap border transition-colors ${
                String(s.id) === String(subjectId)
                  ? 'bg-brand-orange text-white border-brand-orange'
                  : 'bg-white text-brand-granite border-brand-grey hover:border-brand-orange'
              }`}
            >
              {s.icon} {title(s)}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="h-40 flex items-center justify-center">
          <div className="w-8 h-8 border-4 border-brand-orange border-t-transparent rounded-full animate-spin" />
        </div>
      ) : chapters.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No chapters yet"
          body={profile?.standard_id ? 'Content for your standard is being added. Check back soon.' : 'Set your standard in your profile to see subjects.'}
        />
      ) : (
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-1">
            <h2 className="font-bold text-brand-granite mb-3">{t('chapter')}s</h2>
            <div className="space-y-2">
              {chapters.map((ch) => (
                <button
                  key={ch.id}
                  onClick={() => handleChapterSelect(ch)}
                  className={`w-full text-left p-3 rounded-xl border transition-all ${
                    selectedChapter?.id === ch.id ? 'border-brand-orange bg-orange-50' : 'border-brand-grey bg-white hover:border-brand-blue'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold ${
                      selectedChapter?.id === ch.id ? 'bg-brand-orange text-white' : 'bg-brand-grey text-brand-granite'
                    }`}>
                      {ch.number ?? ch.sort_order}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-brand-granite truncate">{ch.title_en}</p>
                      <p className="text-xs text-brand-clay truncate">{ch.title_ta}</p>
                    </div>
                    {ch.is_free && <span className="ml-auto px-1.5 py-0.5 bg-green-100 text-green-700 rounded text-xs font-medium">{t('free')}</span>}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-2">
            <h2 className="font-bold text-brand-granite mb-3">{title(selectedChapter)} — {t('lessons')}</h2>
            {lessons.length === 0 ? (
              <EmptyState icon={Play} title="Lessons coming soon" body="You can still practise this chapter with the quiz below." />
            ) : (
              <div className="space-y-3">
                {lessons.map((lesson) => {
                  const canAccess = hasAccess({ ...lesson, is_free: selectedChapter?.is_free, subject_id: selectedChapter?.subject_id })
                  const minutes = Math.max(1, Math.round((lesson.duration_seconds || 0) / 60))
                  return (
                    <Link
                      key={lesson.id}
                      href={canAccess ? `/learn/${selectedChapter.id}?lesson=${lesson.id}` : '/pricing'}
                      className={`flex items-center gap-4 p-4 rounded-xl border transition-all ${
                        canAccess ? 'bg-white border-brand-grey hover:border-brand-orange' : 'bg-gray-50 border-brand-grey opacity-75'
                      }`}
                    >
                      <div className={`w-12 h-12 rounded-lg flex items-center justify-center ${canAccess ? 'bg-brand-orange/10' : 'bg-gray-200'}`}>
                        {canAccess ? <Play className="w-5 h-5 text-brand-orange" /> : <Lock className="w-5 h-5 text-gray-400" />}
                      </div>
                      <div className="flex-1">
                        <p className="font-medium text-brand-granite text-sm">{title(lesson)}</p>
                        <p className="text-xs text-brand-clay mt-0.5">{minutes} min · {lesson.type}</p>
                      </div>
                      {canAccess ? <ChevronRight className="w-5 h-5 text-brand-clay" /> : <span className="text-xs font-semibold text-brand-orange">{t('premium')}</span>}
                    </Link>
                  )
                })}
              </div>
            )}

            {selectedChapter && (
              <div className="mt-6 bg-brand-granite rounded-xl p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="font-bold">{t('takeQuiz')}</h3>
                  <p className="text-sm text-brand-blue mt-1">Test your understanding of {selectedChapter.title_en}</p>
                </div>
                <Link href={`/quizzes/${selectedChapter.id}`} className="px-5 py-2.5 bg-brand-orange text-white rounded-lg font-semibold text-sm hover:bg-brand-clay transition-colors text-center">
                  {t('startQuiz')}
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default function LearnPage() {
  return (
    <Suspense fallback={null}>
      <LearnContent />
    </Suspense>
  )
}
