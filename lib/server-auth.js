// Server-only helpers for API routes.
import { createClient } from '@supabase/supabase-js'

export function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('Supabase service credentials are not configured')
  return createClient(url, key, { auth: { persistSession: false } })
}

/** Resolves the signed-in user (and profile) from the `Authorization: Bearer <access_token>` header. */
export async function getRequestUser(request) {
  const header = request.headers.get('authorization') || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : null
  if (!token) return { user: null, profile: null }
  const admin = getSupabaseAdmin()
  const { data, error } = await admin.auth.getUser(token)
  if (error || !data?.user) return { user: null, profile: null }
  const { data: profile } = await admin.from('profiles').select('*').eq('id', data.user.id).maybeSingle()
  return { user: data.user, profile }
}
