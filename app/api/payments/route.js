// POST /api/payments — create a Razorpay order for the signed-in student.
import { NextResponse } from 'next/server'
import Razorpay from 'razorpay'
import { PLANS } from '../../../lib/plans'
import { getRequestUser } from '../../../lib/server-auth'

export const dynamic = 'force-dynamic'

export async function POST(request) {
  try {
    const { user, profile } = await getRequestUser(request)
    if (!user || !profile) return NextResponse.json({ error: 'Please log in again' }, { status: 401 })
    if (profile.role !== 'student') return NextResponse.json({ error: 'Only student accounts can subscribe' }, { status: 403 })

    const { plan, subjectId } = await request.json()
    const details = PLANS[plan]
    if (!details) return NextResponse.json({ error: 'Invalid plan' }, { status: 400 })
    if (plan === 'single_subject_29' && !subjectId) return NextResponse.json({ error: 'Subject is required' }, { status: 400 })

    const razorpay = new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET })
    const order = await razorpay.orders.create({
      amount: details.amount,
      currency: details.currency,
      receipt: `apd_${Date.now()}`,
      // Notes are read back (server-side) during verification, so the client can't change the plan.
      notes: { student_id: user.id, plan, subject_id: subjectId ? String(subjectId) : '' },
    })

    return NextResponse.json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
      prefill: { name: profile.name_en, contact: profile.phone || user.phone },
    })
  } catch (error) {
    console.error('Razorpay order error:', error)
    return NextResponse.json({ error: 'Failed to create order' }, { status: 500 })
  }
}
