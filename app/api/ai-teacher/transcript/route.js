// POST /api/ai-teacher/transcript — save the turns of a Gemini Live conversation.
import { getRequestUser, getSupabaseAdmin } from '../../../../lib/server-auth'

export const dynamic = 'force-dynamic'

export async function POST(request) {
  const { user } = await getRequestUser(request)
  if (!user) return new Response('Unauthorized', { status: 401 })
  const { sessionId, turns, ended } = await request.json().catch(() => ({}))
  if (!sessionId || !Array.isArray(turns)) return new Response('Bad request', { status: 400 })

  const db = getSupabaseAdmin()
  const { data: s } = await db.from('doubt_sessions').select('student_id, provider').eq('id', sessionId).maybeSingle()
  if (!s || s.student_id !== user.id || s.provider !== 'gemini') return new Response('Not found', { status: 404 })

  const rows = turns
    .filter((t) => t && typeof t.text === 'string' && t.text.trim())
    .slice(0, 50)
    .map((t) => ({
      session_id: sessionId,
      sender_id: t.role === 'student' ? user.id : null,
      type: t.role === 'student' ? 'voice' : 'ai',
      content: t.text.trim().slice(0, 4000),
    }))
  if (rows.length) await db.from('doubt_messages').insert(rows)
  if (ended) await db.from('doubt_sessions').update({ status: 'resolved', resolved_at: new Date().toISOString() }).eq('id', sessionId).eq('mode', 'ai')
  return new Response(JSON.stringify({ saved: rows.length }), { headers: { 'Content-Type': 'application/json' } })
}
