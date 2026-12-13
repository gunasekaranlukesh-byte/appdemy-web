'use client'
import { useMemo, useState } from 'react'
import { PageHeader, EmptyState } from '../../../components/ui/AppShell'
import { useTeacherData } from '../../../components/ui/useTeacherData'
import { Users, Search, AlertTriangle } from 'lucide-react'

const fmt = (v, suffix = '%') => (v == null ? '—' : `${v}${suffix}`)
const ago = (iso) => {
  if (!iso) return 'Never'
  const d = Math.floor((Date.now() - new Date(iso)) / 86400000)
  return d === 0 ? 'Today' : d === 1 ? 'Yesterday' : `${d} days ago`
}

export default function TeacherStudentsPage() {
  const { loading, students } = useTeacherData()
  const [q, setQ] = useState('')
  const [std, setStd] = useState('all')
  const [sort, setSort] = useState('name')

  const rows = useMemo(() => {
    let r = students.filter((s) =>
      (std === 'all' || String(s.standard_id) === std) &&
      (!q || s.name_en?.toLowerCase().includes(q.toLowerCase()) || s.phone?.includes(q))
    )
    const key = { name: (s) => s.name_en || '', quiz: (s) => -(s.quizAvg ?? -1), focus: (s) => -(s.focusAvg ?? -1), active: (s) => -(new Date(s.lastActive || 0)) }[sort]
    return [...r].sort((a, b) => (key(a) > key(b) ? 1 : key(a) < key(b) ? -1 : 0))
  }, [students, q, std, sort])

  const needsHelp = (s) => (s.quizAvg != null && s.quizAvg < 50) || (s.focusAvg != null && s.focusAvg < 50)

  return (
    <div className="max-w-6xl mx-auto">
      <PageHeader title="My Students" subtitle={`${students.length} students · last 30 days of activity`} />

      <div className="flex flex-col sm:flex-row gap-2 mb-4">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-brand-clay" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or phone" className="w-full pl-9 pr-3 py-2.5 border border-brand-grey rounded-lg text-sm bg-white outline-none focus:ring-2 focus:ring-brand-orange" />
        </div>
        <select value={std} onChange={(e) => setStd(e.target.value)} className="px-3 py-2.5 border border-brand-grey rounded-lg text-sm bg-white">
          <option value="all">All standards</option>
          {[9, 10, 11, 12].map((n) => <option key={n} value={n}>{n}th Standard</option>)}
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value)} className="px-3 py-2.5 border border-brand-grey rounded-lg text-sm bg-white">
          <option value="name">Sort: Name</option>
          <option value="quiz">Sort: Quiz score</option>
          <option value="focus">Sort: Focus</option>
          <option value="active">Sort: Recently active</option>
        </select>
      </div>

      {loading ? (
        <div className="h-40" />
      ) : rows.length === 0 ? (
        <EmptyState icon={Users} title="No students found" />
      ) : (
        <div className="bg-white rounded-xl border border-brand-grey overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-brand-clay">
              <tr>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Std</th>
                <th className="px-4 py-3">Quiz avg</th>
                <th className="px-4 py-3">Focus avg</th>
                <th className="px-4 py-3">Lessons done</th>
                <th className="px-4 py-3">Last active</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-grey">
              {rows.map((s) => (
                <tr key={s.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-brand-granite">{s.name_en}</span>
                      {needsHelp(s) && <AlertTriangle className="w-4 h-4 text-yellow-500" title="Needs attention" />}
                    </div>
                    <span className="text-xs text-brand-clay">{s.phone}</span>
                  </td>
                  <td className="px-4 py-3">{s.standard_id || '—'}</td>
                  <td className="px-4 py-3">{fmt(s.quizAvg)} <span className="text-xs text-brand-clay">({s.quizCount})</span></td>
                  <td className="px-4 py-3">{fmt(s.focusAvg)}</td>
                  <td className="px-4 py-3">{s.lessonsDone}</td>
                  <td className="px-4 py-3 text-brand-clay">{ago(s.lastActive)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
