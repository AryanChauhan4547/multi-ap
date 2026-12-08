import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { verifyRazorpaySignature } from '@/lib/razorpay'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const verifySchema = z.object({
  razorpay_order_id: z.string().min(1).max(128),
  razorpay_payment_id: z.string().min(1).max(128),
  razorpay_signature: z.string().min(1).max(256),
}).strict()

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const secret = process.env.RAZORPAY_KEY_SECRET
  if (!secret) {
    return NextResponse.json({ error: 'Razorpay verification is not configured.' }, { status: 503 })
  }

  const body = await readBoundedJsonRequest(request, 2048)
  if (!body.ok) return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })

  const parsed = verifySchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Missing payment verification fields.' }, { status: 400 })

  const valid = verifyRazorpaySignature(
    parsed.data.razorpay_order_id,
    parsed.data.razorpay_payment_id,
    parsed.data.razorpay_signature,
    secret,
  )

  if (!valid) {
    return NextResponse.json({ error: 'Invalid payment signature.' }, { status: 400 })
  }

  return NextResponse.json({
    verified: true,
    orderId: parsed.data.razorpay_order_id,
    paymentId: parsed.data.razorpay_payment_id,
  })
}
