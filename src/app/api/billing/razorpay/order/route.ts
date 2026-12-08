import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { consumeRateLimit } from '@/lib/rate-limit'
import { getPrisma } from '@/lib/prisma'
import { getRazorpayClient } from '@/lib/razorpay'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const orderSchema = z.object({
  planId: z.string().min(1).max(100),
  interval: z.enum(['MONTHLY', 'YEARLY']).default('MONTHLY'),
}).strict()

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  const rl = (await consumeRateLimit('razorpay-order', user.id, 10, 3600)) as { status: string } | boolean
  if ((typeof rl === 'boolean' ? !rl : rl.status !== 'ok')) {
    const limited = (typeof rl === 'boolean' ? !rl : rl.status === 'limited')
    return NextResponse.json({ error: limited ? 'Too many checkout attempts. Try again later.' : 'Rate limiting unavailable.' }, { status: limited ? 429 : 503 })
  }

  const client = getRazorpayClient()
  if (!client || !process.env.RAZORPAY_KEY_ID) {
    return NextResponse.json(
      { error: 'Razorpay checkout is not configured on this server (missing RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET).' },
      { status: 503 },
    )
  }

  const body = await readBoundedJsonRequest(request, 2048)
  if (!body.ok) return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })

  const parsed = orderSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid plan selection.' }, { status: 400 })

  const plan = await getPrisma().subscriptionPlan.findFirst({
    where: { id: parsed.data.planId, isActive: true },
    select: { id: true, name: true, currency: true, monthlyPriceMinor: true, yearlyPriceMinor: true },
  })
  if (!plan) return NextResponse.json({ error: 'Selected plan is unavailable.' }, { status: 404 })

  const amount = parsed.data.interval === 'MONTHLY' ? plan.monthlyPriceMinor : plan.yearlyPriceMinor
  if (!Number.isSafeInteger(amount) || !amount || amount < 100) {
    return NextResponse.json({ error: 'Plan pricing is not configured for Razorpay.' }, { status: 400 })
  }

  try {
    const order = await client.orders.create({
      amount,
      currency: plan.currency || 'INR',
      receipt: `omni_${user.id.slice(0, 8)}_${Date.now()}`,
      notes: {
        userId: user.id,
        planId: plan.id,
        interval: parsed.data.interval,
      },
    })

    return NextResponse.json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: process.env.RAZORPAY_KEY_ID,
      planName: plan.name,
      upiSupported: true,
    })
  } catch {
    return NextResponse.json({ error: 'Failed to create Razorpay order.' }, { status: 502 })
  }
}
