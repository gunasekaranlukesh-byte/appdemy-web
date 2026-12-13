'use client'
import { useCallback, useEffect, useState } from 'react'
import { parent } from '../../lib/supabase'
import { useAppStore } from '../../lib/store'

export function useChildren() {
  const { profile } = useAppStore()
  const [children, setChildren] = useState([])
  const [selectedId, setSelectedId] = useState(null)
  const [loading, setLoading] = useState(true)

  const reload = useCallback(async () => {
    if (!profile?.id) return
    setLoading(true)
    const kids = await parent.getChildren(profile.id)
    setChildren(kids)
    setSelectedId((cur) => cur || kids[0]?.id || null)
    setLoading(false)
  }, [profile?.id])

  useEffect(() => { reload() }, [reload])

  return { children, selected: children.find((c) => c.id === selectedId) || null, setSelectedId, loading, reload }
}

export function useChildReport(studentId, days = 7) {
  const [report, setReport] = useState(null)
  useEffect(() => {
    if (!studentId) { setReport(null); return }
    let cancelled = false
    parent.getChildReport(studentId, days).then((r) => { if (!cancelled) setReport(r) })
    return () => { cancelled = true }
  }, [studentId, days])
  return report
}

export function summarise(report) {
  if (!report) return null
  const quizPct = report.quizzes.map((q) => (q.score / Math.max(1, q.total_questions)) * 100)
  const focus = report.focus.filter((f) => f.avg_score != null).map((f) => f.avg_score)
  const avg = (a) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null)
  const bySubject = {}
  report.quizzes.forEach((q) => {
    const name = q.chapters?.subjects?.name_en || 'Other'
    bySubject[name] = bySubject[name] || []
    bySubject[name].push((q.score / Math.max(1, q.total_questions)) * 100)
  })
  return {
    streak: report.streak.current_streak,
    longestStreak: report.streak.longest_streak,
    lessonsCompleted: report.progress.filter((p) => p.completed).length,
    lessonsTouched: report.progress.length,
    quizzesTaken: report.quizzes.length,
    avgQuiz: avg(quizPct),
    avgFocus: avg(focus),
    focusMinutes: Math.round(
      report.focus.reduce((m, f) => m + (f.ended_at ? (new Date(f.ended_at) - new Date(f.started_at)) / 60000 : 0), 0)
    ),
    subjects: Object.entries(bySubject).map(([name, arr]) => ({ name, score: avg(arr), attempts: arr.length })),
  }
}
