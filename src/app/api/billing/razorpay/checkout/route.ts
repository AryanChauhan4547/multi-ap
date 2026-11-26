import { NextResponse } from 'next/server'
import { z } from 'zod'
import { isOwnerAccount } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { getPrisma } from '@/lib/prisma'
import { consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getRazorpayClient } from '@/lib/razorpay'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const checkoutInput = z.object({
  planId: z.string().min(1).max(100),
  interval: z.enum(['MONTHLY', 'YEARLY']),
  method: z.enum(['upi', 'qr', 'card', 'net banking', 'wallet', 'other']).optional(),
}).strict()
const error = (message: string, status: number) => NextResponse.json({ error: message }, { status, headers: { 'cache-control': 'no-store' } })

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return error('Authentication required.', 401)
  if (isOwnerAccount(user)) return error('The owner account is exempt from platform billing.', 400)
  if (!isTrustedSameOrigin(request)) return error('Request origin rejected.', 403)
  if (!user.email) return error('Account email is required for checkout.', 400)
  const billingCheckoutResult = await consumeRateLimit('billing-checkout', user.id, 5, 3600)
  if (billingCheckoutResult.status === 'limited') return error('Checkout limit reached. Try again later.', 429)
  if (billingCheckoutResult.status === 'unavailable') return error('Rate limiting is temporarily unavailable.', 503)

  const razorpay = getRazorpayClient()
  const appUrl = process.env.NEXTAUTH_URL
  if (!razorpay || !appUrl) return error('Razorpay checkout is not configured.', 503)

  const body = await readBoundedJsonRequest(request, 2048)
  if (!body.ok) {
    return error(body.reason === 'too_large' ? 'Checkout request is too large.' : 'Choose a valid plan and billing interval.', body.reason === 'too_large' ? 413 : 400)
  }
  let input: z.infer<typeof checkoutInput>
  try {
    input = checkoutInput.parse(body.value)
  } catch {
    return error('Choose a valid plan and billing interval.', 400)
  }

  const db = getPrisma()
  try {
    const plan = await db.subscriptionPlan.findFirst({ where: { id: input.planId, isActive: true }, select: { id: true, key: true, name: true, currency: true, monthlyPriceMinor: true, yearlyPriceMinor: true } })
    if (!plan) return error('That subscription plan is unavailable.', 404)
    const amount = input.interval === 'MONTHLY' ? plan.monthlyPriceMinor : plan.yearlyPriceMinor
    if (!Number.isSafeInteger(amount) || !amount || amount < 1 || !/^[A-Z]{3}$/.test(plan.currency)) return error('This plan does not have a valid price for the selected interval.', 400)

    const provisionalExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000)
    try {
      await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.id} FOR UPDATE`
        const current = await tx.user.findUnique({ where: { id: user.id }, select: { isActive: true, emailVerified: true, billingCheckoutExpiresAt: true } })
        if (!current?.isActive || !current.emailVerified) throw new Error('ACCOUNT_INACTIVE')
        if (await tx.accountDeletionToken.findFirst({ where: { userId: user.id, expiresAt: { gt: new Date() } }, select: { id: true } })) throw new Error('DELETION_PENDING')
        if (current.billingCheckoutExpiresAt && current.billingCheckoutExpiresAt > new Date()) throw new Error('CHECKOUT_PENDING')
        const activeSubscription = await tx.subscription.findFirst({ where: { userId: user.id, OR: [
          { status: 'ACTIVE', currentPeriodEndsAt: { gt: new Date() } },
          { status: 'TRIALING', trialEndsAt: { gt: new Date() } },
          { paymentProvider: 'RAZORPAY', status: 'PAST_DUE' },
        ] }, select: { id: true } })
        if (activeSubscription) throw new Error('SUBSCRIPTION_ACTIVE')
        await tx.user.update({ where: { id: user.id }, data: { billingCheckoutExpiresAt: provisionalExpiry } })
      })
    } catch (cause) {
      if (cause instanceof Error && cause.message === 'CHECKOUT_PENDING') return error('A checkout is already open for this account. Finish or wait for it to expire before starting another.', 409)
      if (cause instanceof Error && cause.message === 'SUBSCRIPTION_ACTIVE') return error('An active subscription already exists for this account.', 409)
      if (cause instanceof Error && cause.message === 'DELETION_PENDING') return error('Account deletion is pending. Cancel that request before starting checkout.', 409)
      return error('Could not prepare checkout for this account.', 503)
    }

    const order = await razorpay.orders.create({
      amount,
      currency: plan.currency,
      receipt: `omniai-${user.id.slice(0, 8)}`,
      notes: { userId: user.id, planId: plan.id, interval: input.interval, method: input.method ?? 'other' },
    })
    if (!order?.id) return error('Razorpay could not create an order.', 502)

    await db.user.updateMany({ where: { id: user.id, billingCheckoutExpiresAt: provisionalExpiry }, data: { billingCheckoutExpiresAt: null } })
    return NextResponse.json({
      orderId: order.id,
      amount,
      currency: plan.currency,
      keyId: process.env.RAZORPAY_KEY_ID,
      name: 'OmniAI Studio',
      description: `OmniAI Studio ${plan.name} (${input.interval === 'MONTHLY' ? 'monthly' : 'yearly'})`,
      prefill: { name: user.name ?? '', email: user.email },
      method: input.method ?? 'other',
      theme: { color: '#4f46e5' },
    }, { headers: { 'cache-control': 'no-store' } })
  } catch {
    return error('Could not start checkout. Try again shortly.', 503)
  }
}