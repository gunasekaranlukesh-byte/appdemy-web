'use client'
import { PageHeader, Card } from '../../../components/ui/AppShell'
import ChildPicker from '../../../components/parent/ChildPicker'
import LinkChildForm from '../../../components/parent/LinkChildForm'
import { useChildren, useChildReport, summarise } from '../../../components/parent/useChildren'
import { Printer } from 'lucide-react'

function tip(s) {
  if (!s) return ''
  if (s.lessonsCompleted === 0) return 'No lessons were completed this week. A fixed 30-minute study slot each evening helps build the habit.'
  if (s.avgFocus != null && s.avgFocus < 60) return 'Focus was low this week. Try shorter sessions with 5-minute breaks (Pomodoro) and keep the phone in another room.'
  if (s.avgQuiz != null && s.avgQuiz < 60) return 'Quiz scores suggest some topics need revision. Ask your child to re-watch lessons before retaking quizzes.'
  return 'Great week! Celebrate the streak and keep the routine going.'
}

export default function WeeklyReportPage() {
  const { children, selected, setSelectedId, loading, reload } = useChildren()
  const report = useChildReport(selected?.id, 7)
  const s = summarise(report)

  if (loading) return <div className="h-40" />
  if (!children.length) {
    return (
      <div className="max-w-2xl mx-auto">
        <PageHeader title="Weekly Report" />
        <LinkChildForm onLinked={reload} />
      </div>
    )
  }

  const weekStart = new Date(Date.now() - 6 * 86400000).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
  const weekEnd = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

  return (
    <div className="max-w-3xl mx-auto">
      <PageHeader
        title="Weekly Report"
        subtitle={`${weekStart} – ${weekEnd}`}
        action={
          <button onClick={() => window.print()} className="px-4 py-2 bg-brand-granite text-white rounded-lg text-sm font-semibold flex items-center gap-2 print:hidden">
            <Printer className="w-4 h-4" /> Print / Save PDF
          </button>
        }
      />
      <div className="print:hidden"><ChildPicker kids={children} selected={selected} onSelect={setSelectedId} /></div>

      <Card>
        <h2 className="text-lg font-bold text-brand-granite">{selected?.name_en}</h2>
        <p className="text-sm text-brand-clay mb-6">{selected?.standard_id ? `${selected.standard_id}th Standard · ` : ''}Tamil Nadu State Board</p>

        <table className="w-full text-sm mb-6">
          <tbody className="divide-y divide-brand-grey">
            {[
              ['Current streak', `${s?.streak ?? 0} days (best ${s?.longestStreak ?? 0})`],
              ['Lessons completed', s?.lessonsCompleted ?? 0],
              ['Lessons started', s?.lessonsTouched ?? 0],
              ['Quizzes taken', s?.quizzesTaken ?? 0],
              ['Average quiz score', s?.avgQuiz == null ? '—' : `${s.avgQuiz}%`],
              ['Average focus score', s?.avgFocus == null ? '—' : `${s.avgFocus}%`],
              ['Focused study time', `${s?.focusMinutes ?? 0} minutes`],
            ].map(([k, v]) => (
              <tr key={k}>
                <td className="py-2.5 text-brand-clay">{k}</td>
                <td className="py-2.5 text-right font-semibold text-brand-granite">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {s?.subjects?.length > 0 && (
          <>
            <h3 className="font-semibold text-brand-granite mb-2">By subject</h3>
            <ul className="text-sm mb-6 space-y-1">
              {s.subjects.map((x) => (
                <li key={x.name} className="flex justify-between"><span>{x.name}</span><span className="font-medium">{x.score}%</span></li>
              ))}
            </ul>
          </>
        )}

        <div className="p-4 rounded-lg bg-orange-50 border border-orange-200 text-sm text-brand-granite">
          <span className="font-semibold">Suggestion: </span>{tip(s)}
        </div>
      </Card>
    </div>
  )
}
