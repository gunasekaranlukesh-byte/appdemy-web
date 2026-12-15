'use client'
import { createContext, useContext, useEffect, useState } from 'react'
import { supabase, isSupabaseConfigured, auth as authHelpers } from './supabase'
import { useAppStore } from './store'

const AuthContext = createContext({})

export function AuthProvider({ children }) {
  const { setUser, setProfile, setLoading, setSubscription } = useAppStore()
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!isSupabaseConfigured) {
      console.warn('Supabase env vars missing: running in signed-out demo mode. See .env.example.')
      setLoading(false)
      setReady(true)
      return
    }
    let cancelled = false
    const withTimeout = (promise, ms) =>
      Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))])

    const loadProfile = async (user) => {
      try {
        const { data: profile } = await withTimeout(authHelpers.getProfile(user.id), 10000)
        if (!cancelled && profile) setProfile(profile)
      } catch (err) {
        console.error('Profile load error:', err)
      }
    }

    // Check initial session. Never let a slow network or token refresh keep the
    // app on the loading screen: after 12s we continue (signed out if unknown).
    const initAuth = async () => {
      try {
        const { data: { session } } = await withTimeout(supabase.auth.getSession(), 12000)
        if (session?.user && !cancelled) {
          setUser(session.user)
          await loadProfile(session.user)
        }
      } catch (err) {
        console.error('Auth init error:', err)
      } finally {
        if (!cancelled) {
          setLoading(false)
          setReady(true)
        }
      }
    }

    initAuth()

    // Listen for auth changes.
    // IMPORTANT: this callback runs while Supabase holds its auth lock. Awaiting another
    // Supabase call here deadlocks (the app hangs on "Loading…" after a token refresh),
    // so the profile query is deferred until the callback has returned.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION') && session?.user) {
        setUser(session.user)
        if (event !== 'TOKEN_REFRESHED') {
          setTimeout(async () => {
            await loadProfile(session.user)
            if (!cancelled) setLoading(false)
          }, 0)
        }
      } else if (event === 'SIGNED_OUT') {
        setUser(null)
        setProfile(null)
        setSubscription(null)
        setLoading(false)
      }
    })

    return () => {
      cancelled = true
      subscription?.unsubscribe()
    }
  }, [])

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-brand-grey">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-brand-orange border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-brand-granite font-medium">Loading...</p>
        </div>
      </div>
    )
  }

  return <AuthContext.Provider value={{}}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
