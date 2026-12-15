// GET  /api/admin/curriculum  — list course packs and whether they're loaded
// POST /api/admin/curriculum  { key } — import (or re-import) a course pack into the database
import { getRequestUser, getSupabaseAdmin } from '../../../../lib/server-auth'
import { COURSE_PACKS, FREE_CHAPTERS, findPack } from '../../../../data/curriculum'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
const STAFF = ['admin', 'super_admin', 'content_mgr']

async function requireStaff(request) {
  const { user, profile } = await getRequestUser(request)
  return user && profile && STAFF.includes(profile.role) ? { user, profile } : null
}

async function loadPack(pack) {
  const mod = await pack.load()
  return mod.default || mod
}

async function resolveSubject(db, pack) {
  const { data: std, error } = await db.from('standards').select('id').eq('number', pack.standard).maybeSingle()
  if (error) throw error
  if (!std) throw new Error(`Standard ${pack.standard} not found`)
  const { data: existing } = await db.from('subjects').select('id').eq('standard_id', std.id).eq('code', pack.subject.code).maybeSingle()
  if (existing) return existing.id
  const { data: created, error: e2 } = await db.from('subjects').insert({ standard_id: std.id, ...pack.subject }).select('id').single()
  if (e2) throw e2
  return created.id
}

export async function GET(request) {
  if (!(await requireStaff(request))) return json({ error: 'Staff only' }, 403)
  const db = getSupabaseAdmin()
  const out = []
  for (const pack of COURSE_PACKS) {
    const d = await loadPack(pack)
    let status = { imported: false }
    try {
      const subjectId = await resolveSubject(db, pack)
      const { data: ch } = await db.from('chapters').select('id').eq('subject_id', subjectId).eq('number', d.number).maybeSingle()
      if (ch) {
        const { count } = await db.from('lessons').select('id', { count: 'exact', head: true }).eq('chapter_id', ch.id).eq('type', 'interactive')
        status = { imported: (count || 0) > 0, chapterId: ch.id, lessons: count || 0 }
      }
    } catch (e) {
      status = { imported: false, error: e.message }
    }
    out.push({
      key: pack.key,
      standard: pack.standard,
      subject: pack.subject.name_en,
      number: d.number,
      title_en: d.title_en,
      title_ta: d.title_ta,
      lessons: d.lessons.length,
      questions: d.questions.length,
      ...status,
    })
  }
  return json({ packs: out })
}

export async function POST(request) {
  const auth = await requireStaff(request)
  if (!auth) return json({ error: 'Staff only' }, 403)
  const { key } = await request.json().catch(() => ({}))
  const pack = findPack(key)
  if (!pack) return json({ error: 'Unknown course pack' }, 404)

  try {
    const db = getSupabaseAdmin()
    const d = await loadPack(pack)
    const subjectId = await resolveSubject(db, pack)

    // Chapter (upsert on subject + number)
    const chapterRow = {
      subject_id: subjectId,
      number: d.number,
      title_en: d.title_en,
      title_ta: d.title_ta,
      description_en: d.description_en,
      description_ta: d.description_ta,
      ai_context: d.ai_context,
      is_free: d.number <= FREE_CHAPTERS,
      sort_order: d.number,
    }
    const { data: chapter, error: chErr } = await db.from('chapters').upsert(chapterRow, { onConflict: 'subject_id,number' }).select('id').single()
    if (chErr) throw chErr

    // Lessons (upsert on chapter + number)
    const lessonRows = d.lessons.map((L) => ({
      chapter_id: chapter.id,
      number: L.number,
      title_en: L.title_en,
      title_ta: L.title_ta,
      type: 'interactive',
      duration_seconds: (L.minutes || 8) * 60,
      content_json: { blocks: L.blocks },
      sort_order: L.number,
      status: 'published',
    }))
    const { error: lErr } = await db.from('lessons').upsert(lessonRows, { onConflict: 'chapter_id,number' })
    if (lErr) throw lErr

    // Quiz: replace this chapter's questions with the pack's
    const { error: dErr } = await db.from('questions').delete().eq('chapter_id', chapter.id)
    if (dErr) throw dErr
    const qRows = d.questions.map((q) => ({
      chapter_id: chapter.id,
      question_en: q.question_en,
      question_ta: q.question_ta,
      type: 'mcq',
      options_json: q.options_en,
      options_ta: q.options_ta,
      correct_answer: q.correct,
      explanation_en: q.explanation_en,
      explanation_ta: q.explanation_ta,
      difficulty: q.difficulty,
      source: `import:${pack.key}`,
    }))
    const { error: qErr } = await db.from('questions').insert(qRows)
    if (qErr) throw qErr

    return json({ ok: true, chapterId: chapter.id, lessons: lessonRows.length, questions: qRows.length })
  } catch (e) {
    console.error('Curriculum import error:', e)
    const hint = /content_json|options_ta|source|ON CONFLICT|unique/i.test(e.message || '')
      ? ' — run supabase/migrations/005_interactive_lessons.sql in Supabase first.'
      : ''
    return json({ error: (e.message || 'Import failed') + hint }, 500)
  }
}
