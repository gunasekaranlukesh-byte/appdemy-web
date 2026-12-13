'use client'
import { useEffect, useState } from 'react'
import { teacher } from '../../lib/supabase'

const avg = (a) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null)

/** Loads all students plus 30 days of activity and computes per-student stats. */
export function useTeacherData() {
  const [state, setState] = useState({ loading: true, students: [], activity: null })

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const { data: students } = await teacher.getStudents()
      const activity = await teacher.getStudentActivity(students.map((s) => s.id))
      if (cancelled) return
      const rows = students.map((s) => {
        const q = activity.quizzes.filter((x) => x.student_id === s.id)
        const f = activity.focus.filter((x) => x.student_id === s.id && x.avg_score != null)
        const p = activity.progress.filter((x) => x.student_id === s.id)
        const lastActive = [...q.map((x) => x.completed_at), ...f.map((x) => x.started_at), ...p.map((x) => x.updated_at)].sort().pop()
        return {
          ...s,
          quizAvg: avg(q.map((x) => (x.score / Math.max(1, x.total_questions)) * 100)),
          quizCount: q.length,
          focusAvg: avg(f.map((x) => x.avg_score)),
          lessonsDone: p.filter((x) => x.completed).length,
          lastActive: lastActive || null,
        }
      })
      setState({ loading: false, students: rows, activity })
    })()
    return () => { cancelled = true }
  }, [])

  return state
}

export { avg }
