// POST /api/ai-teacher/live-token — issue a short-lived Gemini Live token for a voice session.
// The Gemini API key never leaves the server. The teaching rules + syllabus context are
// locked into the token so the browser can't change what the teacher is allowed to talk about.
import { getRequestUser, getSupabaseAdmin } from '../../../../lib/server-auth'
import { buildLivePrompt } from '../../../../lib/ai-teacher'
import { buildTutorContext, getAiSettings, getSecret } from '../../../../lib/tutor-context'

export const dynamic = 'force-dynamic'

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

const WS_URL =
  process.env.GEMINI_LIVE_WS_URL ||
  'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained'

export async function POST(request) {
  try {
    const { user, profile } = await getRequestUser(request)
    if (!user || !profile) return json({ error: 'Please log in again' }, 401)

    const db = getSupabaseAdmin()
    const settings = await getAiSettings(db)
    if (!['gemini', 'both'].includes(settings.provider)) return json({ error: 'Live voice teacher is turned off. An admin can enable it in Settings → AI Teacher.' }, 403)
    const { value: apiKey } = await getSecret('GEMINI_API_KEY', db)
    if (!apiKey) return json({ error: 'Live voice teacher is not set up yet. An admin needs to add the Gemini API key in Settings → AI Teacher.' }, 503)

    const body = await request.json().catch(() => ({}))
    const chapterId = body.chapterId ? Number(body.chapterId) : null

    // ── Daily limit on live sessions ─────────────────────
    const startOfDay = new Date()
    startOfDay.setHours(0, 0, 0, 0)
    const [{ count: todayCount }, { data: sub }] = await Promise.all([
      db.from('doubt_sessions').select('id', { count: 'exact', head: true }).eq('student_id', user.id).eq('provider', 'gemini').gte('created_at', startOfDay.toISOString()),
      db.from('subscriptions').select('id').eq('student_id', user.id).eq('status', 'active').gte('expires_at', new Date().toISOString()).limit(1).maybeSingle(),
    ])
    const limit = sub || profile.role !== 'student' ? settings.liveDailyPaid : settings.liveDailyFree
    if ((todayCount || 0) >= limit) {
      return json({ error: sub ? `You've used today's ${limit} live sessions. Try again tomorrow.` : `Free plan includes ${limit} live voice sessions a day. Upgrade for more.`, limitReached: true }, 429)
    }

    // ── Grounded context + locked config ─────────────────
    const ctx = await buildTutorContext({ profile, chapterId, db })
    const systemText = buildLivePrompt({ studentName: profile.name_en?.split(' ')[0], ctx, scope: settings.scope })
    const model = `models/${settings.geminiModel.replace(/^models\//, '')}`
    // BidiGenerateContentSetup (Live API reference). Sent inside the token request, so with an
    // empty fieldMask the server ignores whatever setup the browser sends: the rules are locked.
    const setup = {
      model,
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: settings.geminiVoice || 'Kore' } } },
      },
      systemInstruction: { parts: [{ text: systemText }] },
      inputAudioTranscription: {},
      outputAudioTranscription: {},
      sessionResumption: {},
      // LOW start sensitivity: needs clearer speech before deciding the student is talking,
      // so speaker echo / background noise doesn't cut the teacher off.
      realtimeInputConfig: {
        automaticActivityDetection: {
          startOfSpeechSensitivity: 'START_SENSITIVITY_LOW',
          silenceDurationMs: 700,
          prefixPaddingMs: 300,
        },
      },
    }

    const minutes = Math.min(Math.max(Number(settings.liveMinutes) || 10, 2), 30)
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/auth_tokens', {
      method: 'POST',
      headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        uses: 1,
        expireTime: new Date(Date.now() + minutes * 60 * 1000).toISOString(),
        newSessionExpireTime: new Date(Date.now() + 60 * 1000).toISOString(),
        bidiGenerateContentSetup: setup,
      }),
    })
    const token = await res.json().catch(() => ({}))
    if (!res.ok || !token.name) {
      console.error('Gemini token error:', res.status, token?.error?.message)
      return json({ error: 'Could not start the live teacher. Check the Gemini API key in Settings → AI Teacher.' }, 502)
    }

    // Record the conversation so it shows in the student's doubts and counts toward limits
    const { data: session } = await db
      .from('doubt_sessions')
      .insert({
        student_id: user.id,
        question_text: ctx.chapter ? `Voice chat: ${ctx.chapter.title}` : 'Voice chat with AI teacher',
        status: 'active',
        mode: 'ai',
        provider: 'gemini',
        chapter_id: ctx.chapter?.id || null,
        subject_id: ctx.chapter?.subjectId || null,
      })
      .select('id')
      .single()

    return json({
      token: token.name,
      wsUrl: WS_URL,
      // The browser sends only the model; everything else comes from the locked token setup.
      setup: { model },
      sessionId: session?.id || null,
      maxMinutes: minutes,
      chapter: ctx.chapter ? { title: ctx.chapter.title, subject: ctx.chapter.subject } : null,
    })
  } catch (error) {
    console.error('Live token error:', error)
    return json({ error: 'Could not start the live teacher right now.' }, 500)
  }
}
