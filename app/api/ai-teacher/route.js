// POST /api/ai-teacher — ask the AI voice teacher a doubt. Streams the answer as plain text.
import Anthropic from '@anthropic-ai/sdk'
import { getRequestUser, getSupabaseAdmin } from '../../../lib/server-auth'
import { AI_MODEL, AI_LIMITS, buildSystemPrompt } from '../../../lib/ai-teacher'
import { buildTutorContext, getAiSettings, getSecret } from '../../../lib/tutor-context'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const json = (body, status) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const MAX_IMAGE_BYTES = 4 * 1024 * 1024
const HISTORY_TURNS = 12

export async function POST(request) {
  try {
    const { user, profile } = await getRequestUser(request)
    if (!user || !profile) return json({ error: 'Please log in again' }, 401)

    const db = getSupabaseAdmin()
    const { value: anthropicKey } = await getSecret('ANTHROPIC_API_KEY', db)
    if (!anthropicKey) return json({ error: 'The step-by-step AI teacher is not set up yet. An admin can add the Claude API key in Settings → AI Teacher.' }, 503)

    const body = await request.json()
    const question = String(body.message || '').trim().slice(0, 2000)
    const lang = body.lang === 'ta' ? 'ta' : 'en'
    const image = typeof body.image === 'string' && body.image.startsWith('data:image/') ? body.image : null
    if (!question && !image) return json({ error: 'Ask a question first' }, 400)

    // ── Daily limit ───────────────────────────────────────
    const startOfDay = new Date()
    startOfDay.setHours(0, 0, 0, 0)
    const [{ data: mySessions }, { data: sub }] = await Promise.all([
      db.from('doubt_sessions').select('id').eq('student_id', user.id).eq('mode', 'ai').gte('created_at', new Date(Date.now() - 2 * 86400000).toISOString()),
      db.from('subscriptions').select('id').eq('student_id', user.id).eq('status', 'active').gte('expires_at', new Date().toISOString()).limit(1).maybeSingle(),
    ])
    const limit = sub || profile.role !== 'student' ? AI_LIMITS.paid : AI_LIMITS.free
    if (mySessions?.length) {
      const { count } = await db
        .from('doubt_messages')
        .select('id', { count: 'exact', head: true })
        .eq('type', 'ai')
        .in('session_id', mySessions.map((s) => s.id))
        .gte('sent_at', startOfDay.toISOString())
      if ((count || 0) >= limit) {
        return json({ error: sub ? `You've reached today's limit of ${limit} AI answers. Try again tomorrow or ask a human teacher.` : `Free plan includes ${limit} AI answers a day. Upgrade for more, or ask a human teacher.`, limitReached: true }, 429)
      }
    }

    // ── Session (create or verify ownership) ─────────────
    let sessionId = body.sessionId || null
    let chapter = null
    if (body.chapterId) {
      const { data } = await db.from('chapters').select('id, title_en, subject_id, subjects(name_en)').eq('id', body.chapterId).maybeSingle()
      chapter = data
    }
    if (sessionId) {
      const { data: s } = await db.from('doubt_sessions').select('id, student_id, mode, chapter_id, chapters(title_en, subjects(name_en))').eq('id', sessionId).maybeSingle()
      if (!s || s.student_id !== user.id) return json({ error: 'Conversation not found' }, 404)
      if (s.mode !== 'ai') return json({ error: 'This doubt is with a human teacher now' }, 409)
      if (!chapter && s.chapters) chapter = { id: s.chapter_id, title_en: s.chapters.title_en, subjects: s.chapters.subjects }
    } else {
      const { data: s, error } = await db
        .from('doubt_sessions')
        .insert({
          student_id: user.id,
          question_text: question || 'Photo question',
          status: 'active',
          mode: 'ai',
          provider: 'claude',
          chapter_id: chapter?.id || null,
          subject_id: chapter?.subject_id || null,
        })
        .select('id')
        .single()
      if (error) throw error
      sessionId = s.id
    }

    // Save the student's message
    await db.from('doubt_messages').insert({
      session_id: sessionId,
      sender_id: user.id,
      content: question || '(sent a photo of the question)',
      type: image ? 'image' : 'text',
    })

    // ── Conversation history for context ─────────────────
    const { data: history } = await db
      .from('doubt_messages')
      .select('content, type, sender_id')
      .eq('session_id', sessionId)
      .order('sent_at', { ascending: false })
      .limit(HISTORY_TURNS)
    const messages = (history || [])
      .reverse()
      .slice(0, -1) // the message we just saved is added below with the image
      .map((m) => ({ role: m.type === 'ai' ? 'assistant' : 'user', content: m.content }))
      // the API requires alternating roles starting with user
      .reduce((acc, m) => {
        if (acc.length && acc[acc.length - 1].role === m.role) acc[acc.length - 1].content += `\n${m.content}`
        else acc.push({ ...m })
        return acc
      }, [])
    while (messages.length && messages[0].role !== 'user') messages.shift()

    const current = []
    if (image) {
      const [meta, data] = image.split(',')
      const mediaType = meta.slice(5, meta.indexOf(';'))
      if (Buffer.byteLength(data, 'base64') > MAX_IMAGE_BYTES) return json({ error: 'Photo is too large' }, 413)
      current.push({ type: 'image', source: { type: 'base64', media_type: mediaType, data } })
    }
    current.push({ type: 'text', text: question || 'Please read the question in this photo and explain how to solve it.' })
    if (messages.length && messages[messages.length - 1].role === 'user') {
      messages.push({ role: 'assistant', content: 'Okay.' })
    }
    messages.push({ role: 'user', content: current })

    const [settings, ctx] = await Promise.all([
      getAiSettings(db),
      buildTutorContext({ profile, chapterId: chapter?.id || body.chapterId, db }),
    ])
    const system = buildSystemPrompt({
      studentName: profile.name_en?.split(' ')[0],
      classNumber: profile.standard_id,
      subject: chapter?.subjects?.name_en,
      chapter: chapter?.title_en,
      lang,
      ctx,
      scope: settings.scope,
    })

    // ── Stream the answer ────────────────────────────────
    const anthropic = new Anthropic({ apiKey: anthropicKey })
    const stream = anthropic.messages.stream({ model: AI_MODEL, max_tokens: 1200, system, messages })
    const encoder = new TextEncoder()
    let full = ''

    const readable = new ReadableStream({
      async start(controller) {
        try {
          for await (const event of stream) {
            if (event.type === 'content_block_delta' && event.delta?.type === 'text_delta') {
              full += event.delta.text
              controller.enqueue(encoder.encode(event.delta.text))
            }
          }
          await db.from('doubt_messages').insert({ session_id: sessionId, sender_id: null, content: full.trim() || '…', type: 'ai' })
          controller.close()
        } catch (err) {
          console.error('AI teacher stream error:', err)
          controller.enqueue(encoder.encode('\n\nSorry, I lost my train of thought. Please ask again.'))
          controller.close()
        }
      },
      cancel() {
        stream.abort()
      },
    })

    return new Response(readable, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Session-Id': sessionId,
      },
    })
  } catch (error) {
    console.error('AI teacher error:', error)
    return json({ error: 'The AI teacher is unavailable right now. Please try again.' }, 500)
  }
}
