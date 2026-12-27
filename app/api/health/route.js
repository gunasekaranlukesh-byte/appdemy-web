import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import pkg from '../../../package.json'

export const dynamic = 'force-dynamic'

// Health probe for monitors, /super-admin/system and the daily Vercel cron.
// It runs a tiny database query, which both checks the database and keeps a
// free-plan Supabase project from pausing for inactivity.
async function checkDatabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return { ok: false, error: 'not configured' }
  const started = Date.now()
  try {
    const db = createClient(url, key, { auth: { persistSession: false } })
    const query = db.from('standards').select('id', { count: 'exact', head: true })
    const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 8000))
    const { error } = await Promise.race([query, timeout])
    if (error) return { ok: false, error: error.message, ms: Date.now() - started }
    return { ok: true, ms: Date.now() - started }
  } catch (e) {
    return { ok: false, error: e.message, ms: Date.now() - started }
  }
}

export async function GET() {
  const database = await checkDatabase()
  const body = {
    status: database.ok ? 'ok' : 'degraded',
    version: pkg.version,
    commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || null,
    env: process.env.VERCEL_ENV || process.env.NODE_ENV,
    supabaseConfigured: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
    database,
    time: new Date().toISOString(),
  }
  return NextResponse.json(body, { status: database.ok ? 200 : 503 })
}
