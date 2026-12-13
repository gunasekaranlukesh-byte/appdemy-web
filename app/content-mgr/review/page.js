'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { review } from '../../../lib/supabase'
import { PageHeader, EmptyState } from '../../../components/ui/AppShell'
import { Shield, CheckCircle, Undo2, Video, FileText, ExternalLink } from 'lucide-react'

export default function ReviewQueuePage() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [preview, setPreview] = useState(null)
  const [toast, setToast] = useState(null)

  const load = async () => {
    setLoading(true)
    const { data } = await review.getQueue()
    setItems(data)
    setLoading(false)
  }
  useEffect(() => { load() }, [])

  const act = async (lesson, status) => {
    const { error } = await review.setStatus(lesson.id, status)
    if (error) return setToast({ type: 'error', text: error.message })
    setItems((prev) => prev.filter((l) => l.id !== lesson.id))
    if (preview?.id === lesson.id) setPreview(null)
    setToast({ type: 'ok', text: status === 'published' ? `Published "${lesson.title_en}"` : `Sent "${lesson.title_en}" back for editing` })
    setTimeout(() => setToast(null), 3000)
  }

  return (
    <div className="max-w-6xl mx-auto">
      <PageHeader
        title="Pending Review"
        subtitle="Approve lessons to publish them to students, or send them back for edits"
        action={<Link href="/admin/content" className="text-sm font-medium text-brand-orange">Open content manager →</Link>}
      />
      {toast && (
        <div className={`mb-4 p-3 rounded-lg text-sm ${toast.type === 'error' ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'}`}>{toast.text}</div>
      )}

      {loading ? (
        <div className="h-40" />
      ) : items.length === 0 ? (
        <EmptyState icon={Shield} title="Nothing to review" body="Lessons with status “review” or “editing” appear here." />
      ) : (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="space-y-3">
            {items.map((l) => (
              <div key={l.id} className={`bg-white rounded-xl border p-4 ${preview?.id === l.id ? 'border-brand-orange' : 'border-brand-grey'}`}>
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-lg bg-yellow-50 flex items-center justify-center flex-shrink-0">
                    {l.type === 'video' ? <Video className="w-5 h-5 text-yellow-600" /> : <FileText className="w-5 h-5 text-yellow-600" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <button onClick={() => setPreview(l)} className="text-left">
                      <p className="font-medium text-brand-granite text-sm hover:text-brand-orange">{l.title_en}</p>
                    </button>
                    <p className="text-xs text-brand-clay">
                      {l.chapters?.subjects?.standards?.number}th · {l.chapters?.subjects?.name_en} · {l.chapters?.title_en}
                    </p>
                    <span className={`inline-block mt-1 px-2 py-0.5 rounded text-xs font-medium ${l.status === 'review' ? 'bg-yellow-100 text-yellow-700' : 'bg-blue-100 text-blue-700'}`}>{l.status}</span>
                  </div>
                </div>
                <div className="flex gap-2 mt-3">
                  <button onClick={() => act(l, 'published')} className="flex-1 py-2 rounded-lg bg-green-600 text-white text-xs font-semibold flex items-center justify-center gap-1">
                    <CheckCircle className="w-4 h-4" /> Approve & publish
                  </button>
                  <button onClick={() => act(l, 'editing')} disabled={l.status === 'editing'} className="flex-1 py-2 rounded-lg bg-white border border-brand-grey text-xs font-semibold flex items-center justify-center gap-1 disabled:opacity-40">
                    <Undo2 className="w-4 h-4" /> Request changes
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="lg:sticky lg:top-20 self-start bg-white rounded-xl border border-brand-grey p-4">
            {preview ? (
              <>
                <h2 className="font-bold text-brand-granite mb-1">{preview.title_en}</h2>
                <p className="text-sm text-brand-clay mb-3">{preview.title_ta}</p>
                {preview.video_url ? (
                  <video src={preview.video_url} controls className="w-full rounded-lg bg-black aspect-video" />
                ) : (
                  <div className="aspect-video rounded-lg bg-brand-grey flex items-center justify-center text-sm text-brand-clay">No video uploaded</div>
                )}
                <dl className="text-sm mt-3 grid grid-cols-2 gap-y-1">
                  <dt className="text-brand-clay">Type</dt><dd>{preview.type}</dd>
                  <dt className="text-brand-clay">Duration</dt><dd>{Math.round((preview.duration_seconds || 0) / 60)} min</dd>
                </dl>
                {preview.material_url && (
                  <a href={preview.material_url} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-sm text-brand-orange font-medium">
                    Open material <ExternalLink className="w-4 h-4" />
                  </a>
                )}
              </>
            ) : (
              <p className="text-sm text-brand-clay text-center py-16">Select a lesson to preview it</p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
