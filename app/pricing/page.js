'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Script from 'next/script'
import { useAppStore } from '../../lib/store'
import { curriculum, subscriptions, supabase } from '../../lib/supabase'
import { PageHeader } from '../../components/ui/AppShell'
import { canPurchaseInApp } from '../../lib/platform'
import { Check, Loader2 } from 'lucide-react'

const PLANS = [
  { id: 'monthly_99', name: 'Monthly', price: '₹99', period: '/month', desc: 'All subjects, all standards', features: ['Every video lesson', 'Unlimited quizzes', 'Live doubt clearing', 'Parent reports'] },
  { id: 'yearly_799', name: 'Annual', price: '₹799', period: '/year', desc: 'Save ₹389 — best value', popular: true, features: ['Everything in Monthly', '12 months access', 'Priority doubt queue'] },
  { id: 'single_subject_29', name: 'Per Subject', price: '₹29', period: '/subject/month', desc: 'Pick the subject you need', features: ['One subject, all chapters', 'Quizzes for that subject'] },
]

export default function PricingPage() {
  const router = useRouter()
  const { profile, subscription, setSubscription } = useAppStore()
  const [subjects, setSubjects] = useState([])
  const [subjectId, setSubjectId] = useState('')
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (profile?.standard_id) curriculum.getSubjectsForClass(profile.standard_id).then((s) => setSubjects(s || []))
    if (profile?.id) subscriptions.getActiveSubscription(profile.id).then((s) => s && setSubscription(s))
  }, [profile?.id, profile?.standard_id, setSubscription])

  const buy = async (plan) => {
    setError('')
    if (plan === 'single_subject_29' && !subjectId) {
      setError('Choose a subject for the Per Subject plan.')
      return
    }
    if (typeof window === 'undefined' || !window.Razorpay) {
      setError('Payment system is still loading. Please try again in a moment.')
      return
    }
    setBusy(plan)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const res = await fetch('/api/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` },
        body: JSON.stringify({ plan, subjectId: subjectId || null }),
      })
      const order = await res.json()
      if (!res.ok) throw new Error(order.error || 'Could not start payment')

      const rzp = new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        order_id: order.orderId,
        name: 'Appdemy',
        description: PLANS.find((p) => p.id === plan).name + ' plan',
        prefill: order.prefill,
        theme: { color: '#FF4A13' },
        handler: async (resp) => {
          const v = await fetch('/api/payments/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` },
            body: JSON.stringify(resp),
          })
          const out = await v.json()
          if (!v.ok) {
            setError(out.error || 'Payment verification failed. Contact support if money was deducted.')
            setBusy(null)
            return
          }
          const sub = await subscriptions.getActiveSubscription(profile.id)
          setSubscription(sub)
          router.push('/dashboard')
        },
        modal: { ondismiss: () => setBusy(null) },
      })
      rzp.open()
    } catch (e) {
      setError(e.message)
      setBusy(null)
    }
  }

  if (typeof window !== 'undefined' && !canPurchaseInApp()) {
    return (
      <div className="max-w-xl mx-auto">
        <PageHeader title="Your plan" />
        <div className="bg-white rounded-2xl border border-brand-grey p-6 text-sm text-brand-granite">
          {subscription ? (
            <p>You have an active <b>{PLANS.find((p) => p.id === subscription.plan)?.name || subscription.plan}</b> plan until {new Date(subscription.expires_at).toLocaleDateString('en-IN')}.</p>
          ) : (
            <p>Plans can&apos;t be purchased in this app. Free chapters and the AI teacher&apos;s free daily sessions are available to you here.</p>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-5xl mx-auto">
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="afterInteractive" />
      <PageHeader title="Choose your plan" subtitle="Unlock every lesson, quiz and live doubt session" />

      {subscription && (
        <div className="mb-6 p-4 rounded-xl bg-green-50 border border-green-200 text-sm text-green-800">
          You have an active <b>{PLANS.find((p) => p.id === subscription.plan)?.name || subscription.plan}</b> plan until{' '}
          {new Date(subscription.expires_at).toLocaleDateString('en-IN')}.
        </div>
      )}
      {error && <div className="mb-6 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}

      <div className="grid md:grid-cols-3 gap-6">
        {PLANS.map((p) => (
          <div key={p.id} className={`relative bg-white rounded-2xl border-2 p-6 flex flex-col ${p.popular ? 'border-brand-orange' : 'border-brand-grey'}`}>
            {p.popular && <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 bg-brand-orange text-white text-xs font-bold rounded-full">Most Popular</span>}
            <h3 className="font-bold text-brand-granite">{p.name}</h3>
            <p className="mt-2"><span className="text-3xl font-extrabold text-brand-granite">{p.price}</span><span className="text-sm text-brand-clay">{p.period}</span></p>
            <p className="text-sm text-brand-clay mt-1">{p.desc}</p>
            <ul className="mt-4 space-y-2 text-sm flex-1">
              {p.features.map((f) => <li key={f} className="flex gap-2"><Check className="w-4 h-4 text-green-600 flex-shrink-0 mt-0.5" />{f}</li>)}
            </ul>
            {p.id === 'single_subject_29' && (
              <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className="mt-4 px-3 py-2 border border-brand-grey rounded-lg text-sm">
                <option value="">Select subject</option>
                {subjects.map((s) => <option key={s.id} value={s.id}>{s.name_en}</option>)}
              </select>
            )}
            <button
              onClick={() => buy(p.id)}
              disabled={!!busy || profile?.role !== 'student'}
              className={`mt-4 py-3 rounded-lg font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-50 ${p.popular ? 'bg-brand-orange text-white hover:bg-brand-clay' : 'bg-brand-granite text-white hover:bg-black'}`}
            >
              {busy === p.id && <Loader2 className="w-4 h-4 animate-spin" />}
              Get Started
            </button>
          </div>
        ))}
      </div>
      {profile?.role !== 'student' && <p className="text-xs text-center text-brand-clay mt-4">Plans are purchased from a student account.</p>}
    </div>
  )
}
