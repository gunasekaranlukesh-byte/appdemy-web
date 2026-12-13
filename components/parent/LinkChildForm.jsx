'use client'
import { useState } from 'react'
import { parent } from '../../lib/supabase'
import { UserPlus, Loader2 } from 'lucide-react'

export default function LinkChildForm({ onLinked }) {
  const [phone, setPhone] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setMsg(null)
    const { data, error } = await parent.linkChild(phone)
    setBusy(false)
    if (error || !data) {
      setMsg({ type: 'error', text: error?.message || 'No student account found with that phone number.' })
    } else {
      setMsg({ type: 'ok', text: 'Linked! Loading progress…' })
      setPhone('')
      onLinked?.()
    }
  }

  return (
    <form onSubmit={submit} className="bg-white rounded-xl border border-brand-grey p-5">
      <h2 className="font-bold text-brand-granite mb-1">Link your child</h2>
      <p className="text-sm text-brand-clay mb-4">Enter the phone number your child uses to log in to Appdemy.</p>
      <div className="flex gap-2">
        <span className="px-3 py-2.5 bg-brand-grey rounded-lg text-sm font-medium">+91</span>
        <input
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
          placeholder="98765 43210"
          className="flex-1 min-w-0 px-3 py-2.5 border border-brand-grey rounded-lg text-sm focus:ring-2 focus:ring-brand-orange outline-none"
        />
        <button
          disabled={busy || phone.length < 10}
          className="px-4 py-2.5 bg-brand-orange text-white rounded-lg text-sm font-semibold disabled:opacity-50 flex items-center gap-2"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
          Link
        </button>
      </div>
      {msg && <p className={`text-sm mt-3 ${msg.type === 'error' ? 'text-red-600' : 'text-green-700'}`}>{msg.text}</p>}
    </form>
  )
}
