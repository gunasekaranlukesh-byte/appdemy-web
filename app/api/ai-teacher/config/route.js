// GET /api/ai-teacher/config — which AI teacher(s) students should see. No secrets.
import { getSupabaseAdmin } from '../../../../lib/server-auth'
import { getAiSettings, DEFAULT_AI_SETTINGS } from '../../../../lib/tutor-context'

export const dynamic = 'force-dynamic'

export async function GET() {
  let provider = DEFAULT_AI_SETTINGS.provider
  try {
    provider = (await getAiSettings(getSupabaseAdmin())).provider
  } catch {
    if (['claude', 'gemini', 'both'].includes(process.env.AI_TEACHER_PROVIDER)) provider = process.env.AI_TEACHER_PROVIDER
  }
  return Response.json({ provider }, { headers: { 'Cache-Control': 'no-store' } })
}
