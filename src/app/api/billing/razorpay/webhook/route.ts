import { NextResponse } from 'next/server'
import { isOwnerAccount } from '@/lib/access-control'
import { getPrisma } from '@/lib/prisma'
import { razorpayStatus, verifyRazorpaySignature } from '@/lib/razorpay'
import { readBoundedRequestBody } from '@/lib/bounded-json-request'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type RazorpayEvent = { id: string; type: string; payload: { subscription?: { id: string; status: string; current_period_end?: number; notes?: Record<string, string> } } }
const json = (status: number) => NextResponse.json({ received: status === 200 }, { status, headers: { 'cache-control': 'no-store' } })

export async function POST(request: Request) {
  const secret = process.env.RAZORPAY_KEY_SECRET
  if (!secret) return json(503)
  const body = await readBoundedRequestBody(request, 256_000)
  if (!body.ok) return json(body.reason === 'too_large' ? 413 : 400)
  let raw: string
  try {
    raw = new TextDecoder('utf-8', { fatal: true }).decode(body.value)
  } catch {
    return json(400)
  }
  const signature = request.headers.get('x-razorpay-signature')
  const orderId = request.headers.get('x-razorpay-order-id') ?? ''
  const paymentId = request.headers.get('x-razorpay-payment-id') ?? ''
  if (!signature || !verifyRazorpaySignature(orderId, paymentId, signature, secret)) return json(400)

  let event: RazorpayEvent
  try {
    event = JSON.parse(raw) as RazorpayEvent
    if (typeof event.id !== 'string' || typeof event.type !== 'string' || !event.payload?.subscription) return json(400)
  } catch {
    return json(400)
  }

  const sub = event.payload.subscription
  if (!sub?.id) return json(400)

  try {
    const db = getPrisma()
    await db.$transaction(async (tx) => {
      if (event.type === 'subscription.authenticated' || event.type === 'subscription.activated') {
        const status = razorpayStatus(sub.status)
        if (!status) throw new Error('Razorpay subscription status is not ready to activate.')
        const notes = sub.notes ?? {}
        const userId = notes.userId
        const planId = notes.planId
        const interval = notes.interval
        if (!userId || !planId || (interval !== 'MONTHLY' && interval !== 'YEARLY')) throw new Error('Razorpay subscription metadata is incomplete.')
        await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`
        const [account, plan] = await Promise.all([
          tx.user.findUnique({ where: { id: userId }, select: { id: true, email: true, emailVerified: true, role: true, isActive: true, billingExempt: true } }),
          tx.subscriptionPlan.findUnique({ where: { id: planId }, select: { id: true, isActive: true } }),
        ])
        if (!account || !plan?.isActive || !account.isActive || !account.emailVerified || isOwnerAccount(account)) throw new Error('Razorpay account or plan is not eligible.')
        const currentPeriodEndsAt = sub.current_period_end ? new Date(sub.current_period_end * 1000) : null
        if (!currentPeriodEndsAt || currentPeriodEndsAt <= new Date()) throw new Error('Razorpay subscription period is not valid.')
        await tx.subscription.updateMany({ where: { userId, status: { in: ['ACTIVE', 'TRIALING', 'PAST_DUE'] } }, data: { status: 'CANCELED', cancelAtPeriodEnd: false, currentPeriodEndsAt: new Date() } })
        await tx.subscription.upsert({
          where: { providerSubscriptionId: sub.id },
          create: { userId, planId, status, billingInterval: interval, paymentProvider: 'RAZORPAY', providerSubscriptionId: sub.id, currentPeriodEndsAt },
          update: { userId, planId, status, billingInterval: interval, paymentProvider: 'RAZORPAY', providerSubscriptionId: sub.id, currentPeriodEndsAt },
        })
        await tx.user.update({ where: { id: userId }, data: { billingCheckoutExpiresAt: null } })
        await tx.auditLog.create({ data: { actorId: null, action: 'RAZORPAY_SUBSCRIPTION_ACTIVATED', targetType: 'subscription', targetId: sub.id, metadata: { userId, planId, interval, status } } })
      } else if (event.type === 'subscription.cancelled' || event.type === 'subscription.expired') {
        const current = await tx.subscription.findUnique({ where: { providerSubscriptionId: sub.id }, select: { id: true, userId: true } })
        if (!current) throw new Error('Razorpay subscription has not been activated locally.')
        await tx.$queryRaw`SELECT id FROM users WHERE id = ${current.userId} FOR UPDATE`
        await tx.subscription.update({ where: { id: current.id }, data: { status: 'CANCELED', currentPeriodEndsAt: sub.current_period_end ? new Date(sub.current_period_end * 1000) : new Date() } })
        await tx.auditLog.create({ data: { actorId: null, action: 'RAZORPAY_SUBSCRIPTION_UPDATED', targetType: 'subscription', targetId: sub.id, metadata: { status: 'CANCELED' } } })
      } else if (event.type === 'subscription.updated') {
        const current = await tx.subscription.findUnique({ where: { providerSubscriptionId: sub.id }, select: { id: true, userId: true } })
        if (!current) throw new Error('Razorpay subscription has not been activated locally.')
        await tx.$queryRaw`SELECT id FROM users WHERE id = ${current.userId} FOR UPDATE`
        const status = razorpayStatus(sub.status)
        if (!status) throw new Error('Razorpay subscription status is not supported.')
        await tx.subscription.update({ where: { id: current.id }, data: { status, currentPeriodEndsAt: sub.current_period_end ? new Date(sub.current_period_end * 1000) : null } })
        await tx.auditLog.create({ data: { actorId: null, action: 'RAZORPAY_SUBSCRIPTION_UPDATED', targetType: 'subscription', targetId: sub.id, metadata: { status } } })
      }
      await tx.paymentWebhookEvent.create({ data: { provider: 'RAZORPAY', eventId: event.id, eventType: event.type } })
    })
    return json(200)
  } catch (cause) {
    if (cause && typeof cause === 'object' && 'code' in cause && cause.code === 'P2002') return json(200)
    return json(503)
  }
}