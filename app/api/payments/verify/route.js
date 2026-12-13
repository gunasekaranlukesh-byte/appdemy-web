// POST /api/payments/verify — verify Razorpay signature and activate the subscription.
import { NextResponse } from 'next/server'
import crypto from 'crypto'
import Razorpay from 'razorpay'
import { PLANS, expiryFor } from '../../../../lib/plans'
import { getRequestUser, getSupabaseAdmin } from '../../../../lib/server-auth'

export const dynamic = 'force-dynamic'

export async function POST(request) {
  try {
    const { user } = await getRequestUser(request)
    if (!user) return NextResponse.json({ error: 'Please log in again' }, { status: 401 })

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = await request.json()
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return NextResponse.json({ error: 'Missing payment fields' }, { status: 400 })
    }

    const expected = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex')
    const valid =
      expected.length === razorpay_signature.length &&
      crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(razorpay_signature))
    if (!valid) return NextResponse.json({ error: 'Invalid payment signature' }, { status: 400 })

    // Trust the order notes we wrote server-side, not the request body.
    const razorpay = new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET })
    const order = await razorpay.orders.fetch(razorpay_order_id)
    const { plan, student_id, subject_id } = order.notes || {}
    if (!PLANS[plan] || student_id !== user.id) {
      return NextResponse.json({ error: 'Order does not belong to this account' }, { status: 403 })
    }

    const db = getSupabaseAdmin()
    const { data: existing } = await db.from('subscriptions').select('id, expires_at').eq('razorpay_payment_id', razorpay_payment_id).maybeSingle()
    if (existing) return NextResponse.json({ success: true, expiresAt: existing.expires_at })

    const expiresAt = expiryFor(plan)
    const { error } = await db.from('subscriptions').insert({
      student_id: user.id,
      plan,
      subject_id: subject_id ? Number(subject_id) : null,
      razorpay_payment_id,
      amount_paise: PLANS[plan].amount,
      expires_at: expiresAt.toISOString(),
    })
    if (error) throw error

    return NextResponse.json({ success: true, expiresAt: expiresAt.toISOString() })
  } catch (error) {
    console.error('Payment verification error:', error)
    return NextResponse.json({ error: 'Verification failed' }, { status: 500 })
  }
}
