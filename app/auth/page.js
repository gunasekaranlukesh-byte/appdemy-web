'use client'
import { Suspense, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { auth, supabase, isSupabaseConfigured } from '../../lib/supabase'
import { useAppStore } from '../../lib/store'
import { Phone, Mail, ArrowRight, Loader2 } from 'lucide-react'

function AuthForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { t } = useTranslation()
  const { setUser, setProfile, user: storeUser, profile: storeProfile, loading: authLoading } = useAppStore()

  // Already signed in (e.g. returning from an email link, or app reopened): look the
  // profile up ourselves instead of trusting the store, which may still be loading it.
  useEffect(() => {
    if (authLoading || !storeUser) return
    if (storeProfile) {
      router.replace('/dashboard')
      return
    }
    let cancelled = false
    auth.getProfile(storeUser.id).then(({ data: existing }) => {
      if (cancelled) return
      if (existing) {
        setProfile(existing)
        router.replace('/dashboard')
      } else {
        setStep('profile')
      }
    })
    return () => { cancelled = true }
  }, [authLoading, storeUser, storeProfile])

  const [step, setStep] = useState('phone') // 'phone' | 'otp' | 'profile'
  const [method, setMethod] = useState('phone') // 'phone' | 'email'
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [otp, setOtp] = useState('')
  const [emailLink, setEmailLink] = useState('')
  const [usePassword, setUsePassword] = useState(false)
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [role, setRole] = useState(['student', 'teacher', 'parent'].includes(searchParams.get('role')) ? searchParams.get('role') : 'student')
  const [standard, setStandard] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())

  const handleSendOTP = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      if (method === 'email') {
        const { error: otpError } = await auth.sendEmailOTP(email.trim().toLowerCase())
        if (otpError) throw otpError
        setStep('otp')
        return
      }
      const formattedPhone = phone.startsWith('+91') ? phone : `+91${phone.replace(/\D/g, '')}`
      if (formattedPhone.length < 13) {
        throw new Error('Please enter a valid 10-digit phone number')
      }
      const { error: otpError } = await auth.sendOTP(formattedPhone)
      if (otpError) throw otpError
      setStep('otp')
    } catch (err) {
      setError(err.message || 'Failed to send OTP. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const completeLogin = async (sessionUser) => {
    const { data: profile } = await auth.getProfile(sessionUser.id)
    setUser(sessionUser)
    if (profile) {
      setProfile(profile)
      router.push('/dashboard')
    } else {
      setStep('profile') // new user: create profile
    }
  }

  const handleVerifyOTP = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    const formattedPhone = phone.startsWith('+91') ? phone : `+91${phone.replace(/\D/g, '')}`

    try {
      const { data, error: verifyError } = method === 'email'
        ? await auth.verifyEmailOTP(email.trim().toLowerCase(), otp)
        : await auth.verifyOTP(formattedPhone, otp)
      if (verifyError) throw verifyError
      await completeLogin(data.user)
    } catch (err) {
      setError(err.message || 'Invalid OTP. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handlePasswordLogin = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const { data, error: pwError } = await auth.signInWithPassword(email.trim().toLowerCase(), password)
      if (pwError) throw pwError
      await completeLogin(data.user)
    } catch (err) {
      setError(/invalid/i.test(err.message || '') ? 'Wrong email or password.' : err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleVerifyLink = async () => {
    setError('')
    setLoading(true)
    try {
      const { data, error: linkError } = await auth.verifyEmailLink(emailLink)
      if (linkError) throw linkError
      if (!data?.user) throw new Error('That link has expired or was already used. Tap "Change" and send a new one.')
      await completeLogin(data.user)
    } catch (err) {
      setError(/expired|invalid/i.test(err.message || '') ? 'That link has expired or was already used. Tap "Change" and send a new one.' : err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleCreateProfile = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const { user } = useAppStore.getState()
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .insert({
          id: user.id,
          phone: user.phone || null,
          name_en: name,
          role: role,
          standard_id: role === 'student' && standard ? Number(standard) : null,
          lang_pref: useAppStore.getState().lang,
        })
        .select()
        .single()

      if (profileError) {
        // Profile already exists (signed up earlier): just use it
        if (profileError.code === '23505' || /duplicate key/i.test(profileError.message || '')) {
          const { data: existing } = await auth.getProfile(user.id)
          if (existing) {
            setProfile(existing)
            router.push('/dashboard')
            return
          }
        }
        throw profileError
      }
      setProfile(profile)
      router.push('/dashboard')
    } catch (err) {
      setError(err.message || 'Failed to create profile.')
    } finally {
      setLoading(false)
    }
  }

  const roles = [
    { value: 'student', label: 'Student / மாணவர்', emoji: '📚' },
    { value: 'teacher', label: 'Teacher / ஆசிரியர்', emoji: '👨‍🏫' },
    { value: 'parent', label: 'Parent / பெற்றோர்', emoji: '👪' },
  ]

  return (
    <div className="min-h-screen bg-brand-grey flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/appdemy-icon.svg" alt="" className="w-16 h-16 rounded-2xl mx-auto mb-4" />
          <h1 className="sr-only">Appdemy</h1>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/appdemy-wordmark.svg" alt="" aria-hidden="true" className="h-9 w-auto mx-auto" />
          <p className="text-sm text-brand-clay mt-1">{t('loginSubtitle')}</p>
        </div>

        {/* Card */}
        <div className="bg-white rounded-2xl shadow-sm border border-brand-grey p-8">
          {!isSupabaseConfigured && (
            <div className="mb-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg text-sm text-yellow-800">
              Supabase is not configured for this deployment. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.
            </div>
          )}
          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
              {error}
            </div>
          )}

          {/* Step: Phone */}
          {step === 'phone' && (
            <form onSubmit={method === 'email' && usePassword ? handlePasswordLogin : handleSendOTP}>
              <div className="flex bg-brand-grey rounded-lg p-1 mb-4 text-sm font-semibold">
                {[['phone', 'Phone'], ['email', 'Email']].map(([id, label]) => (
                  <button key={id} type="button" onClick={() => { setMethod(id); setError('') }} className={`flex-1 py-2 rounded-md ${method === id ? 'bg-white shadow text-brand-granite' : 'text-brand-clay'}`}>{label}</button>
                ))}
              </div>
              {method === 'email' ? (
                <>
                  <label className="block text-sm font-medium text-brand-granite mb-2">Email address</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    className="w-full px-4 py-3 mb-4 border border-brand-grey rounded-lg text-base focus:ring-2 focus:ring-brand-orange focus:border-transparent outline-none"
                    autoFocus
                  />
                  {usePassword && (
                    <>
                      <label className="block text-sm font-medium text-brand-granite mb-2">Password</label>
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        autoComplete="current-password"
                        className="w-full px-4 py-3 mb-4 border border-brand-grey rounded-lg text-base focus:ring-2 focus:ring-brand-orange focus:border-transparent outline-none"
                      />
                    </>
                  )}
                </>
              ) : (
              <>
              <label className="block text-sm font-medium text-brand-granite mb-2">
                {t('phoneLabel')}
              </label>
              <div className="flex items-center gap-2 mb-4">
                <span className="px-3 py-3 bg-brand-grey rounded-lg text-sm font-medium text-brand-granite">+91</span>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="98765 43210"
                  className="flex-1 px-4 py-3 border border-brand-grey rounded-lg text-base focus:ring-2 focus:ring-brand-orange focus:border-transparent outline-none"
                  maxLength={10}
                  autoFocus
                />
              </div>
              </>
              )}
              <button
                type="submit"
                disabled={loading || (method === 'email' ? !emailValid || (usePassword && password.length < 6) : phone.replace(/\D/g, '').length < 10)}
                className="w-full py-3 bg-brand-orange text-white rounded-lg font-semibold text-sm hover:bg-brand-clay transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : method === 'email' ? <Mail className="w-4 h-4" /> : <Phone className="w-4 h-4" />}
                {method === 'email' ? (usePassword ? 'Log in' : 'Send login code') : t('sendOTP')}
              </button>
              {method === 'email' && (
                <button type="button" onClick={() => { setUsePassword(!usePassword); setError('') }} className="block mx-auto mt-3 text-xs font-semibold text-brand-orange">
                  {usePassword ? 'Use a login code instead' : 'Have a password? Log in with password'}
                </button>
              )}
              <p className="text-xs text-center text-brand-clay mt-4">{t('noAccount')}</p>
            </form>
          )}

          {/* Step: OTP */}
          {step === 'otp' && (
            <form onSubmit={handleVerifyOTP}>
              <p className="text-sm text-brand-clay mb-4">
                {method === 'email' ? <>Email sent to {email.trim()}.</> : <>OTP sent to +91{phone.replace(/\D/g, '')}</>}
                <button type="button" onClick={() => setStep('phone')} className="ml-2 text-brand-orange font-medium">
                  Change
                </button>
              </p>
              <label className="block text-sm font-medium text-brand-granite mb-2">
                {method === 'email' ? 'Enter the code from the email' : t('enterOTP')}
              </label>
              <input
                type="text"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 8))}
                placeholder="000000"
                className="w-full px-4 py-3 border border-brand-grey rounded-lg text-center text-2xl tracking-[0.5em] font-mono focus:ring-2 focus:ring-brand-orange focus:border-transparent outline-none mb-4"
                maxLength={8}
                autoFocus
              />
              <button
                type="submit"
                disabled={loading || otp.length < 6}
                className="w-full py-3 bg-brand-orange text-white rounded-lg font-semibold text-sm hover:bg-brand-clay transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                {t('verifyOTP')}
              </button>
              {method === 'email' && (
                <div className="mt-6 pt-5 border-t border-brand-grey">
                  <p className="text-sm font-medium text-brand-granite mb-1">Got a link instead of a code?</p>
                  <p className="text-xs text-brand-clay mb-3">
                    Don&apos;t tap it. Press and hold the button in the email (right-click on a computer) → <b>Copy Link</b>, then paste it here.
                  </p>
                  <textarea
                    value={emailLink}
                    onChange={(e) => setEmailLink(e.target.value)}
                    placeholder="https://…supabase.co/auth/v1/verify?token=…"
                    rows={2}
                    className="w-full px-3 py-2 border border-brand-grey rounded-lg text-xs font-mono focus:ring-2 focus:ring-brand-orange outline-none mb-3"
                  />
                  <button
                    type="button"
                    onClick={handleVerifyLink}
                    disabled={loading || !emailLink.includes('token')}
                    className="w-full py-3 bg-brand-granite text-white rounded-lg font-semibold text-sm disabled:opacity-40 flex items-center justify-center gap-2"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                    Log in with link
                  </button>
                </div>
              )}
            </form>
          )}

          {/* Step: Profile Setup */}
          {step === 'profile' && (
            <form onSubmit={handleCreateProfile}>
              <h3 className="font-bold text-brand-granite mb-4">Complete Your Profile</h3>

              <label className="block text-sm font-medium text-brand-granite mb-1">Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter your name"
                className="w-full px-4 py-3 border border-brand-grey rounded-lg text-base focus:ring-2 focus:ring-brand-orange focus:border-transparent outline-none mb-4"
                autoFocus
              />

              <label className="block text-sm font-medium text-brand-granite mb-2">I am a...</label>
              <div className="space-y-2 mb-4">
                {roles.map((r) => (
                  <button
                    key={r.value}
                    type="button"
                    onClick={() => setRole(r.value)}
                    className={`w-full p-3 rounded-lg border-2 text-left text-sm font-medium transition-colors ${
                      role === r.value
                        ? 'border-brand-orange bg-orange-50 text-brand-granite'
                        : 'border-brand-grey text-brand-clay hover:border-brand-blue'
                    }`}
                  >
                    {r.emoji} {r.label}
                  </button>
                ))}
              </div>

              {role === 'student' && (
                <>
                  <label className="block text-sm font-medium text-brand-granite mb-1">Standard</label>
                  <select
                    value={standard}
                    onChange={(e) => setStandard(e.target.value)}
                    className="w-full px-4 py-3 border border-brand-grey rounded-lg text-base focus:ring-2 focus:ring-brand-orange outline-none mb-4"
                  >
                    <option value="">Select standard</option>
                    <option value="9">9th Standard</option>
                    <option value="10">10th Standard</option>
                    <option value="11">11th Standard</option>
                    <option value="12">12th Standard</option>
                  </select>
                </>
              )}

              <button
                type="submit"
                disabled={loading || !name.trim() || (role === 'student' && !standard)}
                className="w-full py-3 bg-brand-orange text-white rounded-lg font-semibold text-sm hover:bg-brand-clay transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                Start Learning
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}

export default function AuthPage() {
  return (
    <Suspense fallback={null}>
      <AuthForm />
    </Suspense>
  )
}
