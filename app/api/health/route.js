import { NextResponse } from 'next/server'
import pkg from '../../../package.json'

export const dynamic = 'force-dynamic'

// Lightweight health probe used by /super-admin/system and uptime monitors.
export async function GET() {
  return NextResponse.json({
    status: 'ok',
    version: pkg.version,
    commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || null,
    env: process.env.VERCEL_ENV || process.env.NODE_ENV,
    supabaseConfigured: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
    time: new Date().toISOString(),
  })
}
