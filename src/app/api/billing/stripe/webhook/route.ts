import { NextResponse } from 'next/server'
import { isOwnerAccount } from '@/lib/access-control'
import { getPrisma } from '@/lib/prisma'
import { stripeStatus, verifyStripeSignature } from '@/lib/stripe'
import { readBoundedRequestBody } from '@/lib/bounded-json-request'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type StripeSubscription = {
  id: string
  status: string
  customer: string | { id: string }
  current_period_end?: number
  trial_end?: number | null
  cancel_at_period_end?: boolean
  metadata?: Record<string, string>
}
type StripeEvent = { id: string; type: string; data: { object: Record<string, unknown> } }
class RetryWebhook extends Error {}

const json = (status: number) => NextResponse.json({ received: status === 200 }, { status, headers: { 'cache-control': 'no-store' } })
const dateFromEpoch = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? new Date(value * 1000) : null
const customerId = (value: StripeSubscription['customer']) => typeof value === 'string' ? value : value.id

async function fetchSubscription(id: string, secret: string): Promise<StripeSubscription | null> {
  const response = await fetch(`https://api.stripe.com/v1/subscriptions/${encodeURIComponent(id)}`, {
    headers: { authorization: `Bearer ${secret}` },
    signal: AbortSignal.timeout(10_000),
  })
  if (!response.ok) return null
  return await response.json() as StripeSubscription
}

export async function POST(request: Request) {
  const signingSecret = process.env.STRIPE_WEBHOOK_SECRET
  const apiSecret = process.env.STRIPE_SECRET_KEY
  if (!signingSecret || !apiSecret) return json(503)
  const body = await readBoundedRequestBody(request, 256_000)
  if (!body.ok) return json(body.reason === 'too_large' ? 413 : 400)
  let raw: string
  try {
    raw = new TextDecoder('utf-8', { fatal: true }).decode(body.value)
  } catch {
    return json(400)
  }
  const signature = request.headers.get('stripe-signature')
  if (!signature || !verifyStripeSignature(raw, signature, signingSecret)) return json(400)

  let event: StripeEvent
  try {
    event = JSON.parse(raw) as StripeEvent
    if (typeof event.id !== 'string' || !event.id.startsWith('evt_') || typeof event.type !== 'string' || !event.data?.object || typeof event.data.object !== 'object') return json(400)
  } catch {
    return json(400)
  }

  const obj = event.data.object
  let checkoutSub: StripeSubscription | null = null
  let stripeSubId: string | null = null
  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    const metadata = obj.metadata as Record<string, unknown> | undefined
    const subId = obj.subscription
    if (obj.mode === 'subscription' && (obj.payment_status === 'paid' || obj.payment_status === 'no_payment_required') && typeof subId === 'string' && metadata && typeof metadata.userId === 'string' && typeof metadata.planId === 'string') {
      checkoutSub = await fetchSubscription(subId, apiSecret)
      stripeSubId = subId
      if (!checkoutSub || checkoutSub.metadata?.userId !== metadata.userId || checkoutSub.metadata?.planId !== metadata.planId) return json(503)
    }
  } else if (event.type === 'customer.subscription.updated') {
    if (typeof obj.id === 'string') {
      stripeSubId = obj.id
      checkoutSub = await fetchSubscription(obj.id, apiSecret)
      if (!checkoutSub) return json(503)
    }
  } else if (event.type === 'customer.subscription.deleted') {
    if (typeof obj.id === 'string') {
      stripeSubId = obj.id
      checkoutSub = obj as unknown as StripeSubscription
    }
  } else if (event.type === 'invoice.payment_failed' || event.type === 'invoice.payment_succeeded') {
    const value = obj.subscription
    const id = typeof value === 'string' ? value : value && typeof value === 'object' && 'id' in value && typeof value.id === 'string' ? value.id : null
    if (id) {
      stripeSubId = id
      checkoutSub = await fetchSubscription(id, apiSecret)
      if (!checkoutSub) return json(503)
    }
  }

  try {
    const db = getPrisma()
    await db.$transaction(async (tx) => {
      if (checkoutSub && stripeSubId && (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded')) {
        const status = stripeStatus(checkoutSub.status)
        const metadata = checkoutSub.metadata ?? {}
        if (!status || !['ACTIVE', 'TRIALING'].includes(status)) throw new RetryWebhook('Subscription status is not ready to activate.')
        const userId = metadata.userId
        const planId = metadata.planId
        const interval = metadata.interval
        if (!userId || !planId || (interval !== 'MONTHLY' && interval !== 'YEARLY')) throw new RetryWebhook('Checkout subscription metadata is incomplete.')
        await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`
        const [account, plan] = await Promise.all([
          tx.user.findUnique({ where: { id: userId }, select: { id: true, email: true, emailVerified: true, role: true, isActive: true, billingExempt: true } }),
          tx.subscriptionPlan.findUnique({ where: { id: planId }, select: { id: true, isActive: true } }),
        ])
        if (!account || !plan?.isActive || !account.isActive || !account.emailVerified || isOwnerAccount(account)) throw new RetryWebhook('Checkout account or plan is not eligible.')
        const currentPeriodEndsAt = dateFromEpoch(checkoutSub.current_period_end)
        if (!currentPeriodEndsAt || currentPeriodEndsAt <= new Date()) throw new RetryWebhook('Stripe subscription period is not valid.')
        const trialEndsAt = status === 'TRIALING' ? dateFromEpoch(checkoutSub.trial_end) : null
        await tx.subscription.updateMany({ where: { userId, status: { in: ['ACTIVE', 'TRIALING', 'PAST_DUE'] } }, data: { status: 'CANCELED', cancelAtPeriodEnd: false, currentPeriodEndsAt: new Date() } })
        await tx.subscription.upsert({
          where: { providerSubscriptionId: checkoutSub.id },
          create: { userId, planId, status, billingInterval: interval, paymentProvider: 'STRIPE', providerCustomerId: customerId(checkoutSub.customer), providerSubscriptionId: checkoutSub.id, currentPeriodEndsAt, trialEndsAt, cancelAtPeriodEnd: checkoutSub.cancel_at_period_end ?? false },
          update: { userId, planId, status, billingInterval: interval, paymentProvider: 'STRIPE', providerCustomerId: customerId(checkoutSub.customer), currentPeriodEndsAt, trialEndsAt, cancelAtPeriodEnd: checkoutSub.cancel_at_period_end ?? false },
        })
        await tx.user.update({ where: { id: userId }, data: { billingCheckoutExpiresAt: null } })
        await tx.auditLog.create({ data: { actorId: null, action: 'STRIPE_SUBSCRIPTION_ACTIVATED', targetType: 'subscription', targetId: checkoutSub.id, metadata: { userId, planId, interval, status } } })
      } else if (stripeSubId && checkoutSub && (event.type === 'customer.subscription.updated' || event.type === 'customer.subscription.deleted')) {
        const status = event.type === 'customer.subscription.deleted' ? 'CANCELED' : stripeStatus(checkoutSub.status)
        if (!status) throw new RetryWebhook('Stripe subscription status is not supported.')
        const current = await tx.subscription.findUnique({ where: { providerSubscriptionId: stripeSubId }, select: { id: true, userId: true } })
        if (!current) throw new RetryWebhook('Stripe subscription has not been activated locally.')
        await tx.$queryRaw`SELECT id FROM users WHERE id = ${current.userId} FOR UPDATE`
        await tx.subscription.update({
          where: { id: current.id },
          data: { status, currentPeriodEndsAt: dateFromEpoch(checkoutSub.current_period_end), trialEndsAt: dateFromEpoch(checkoutSub.trial_end), cancelAtPeriodEnd: checkoutSub.cancel_at_period_end ?? false },
        })
        await tx.auditLog.create({ data: { actorId: null, action: 'STRIPE_SUBSCRIPTION_UPDATED', targetType: 'subscription', targetId: stripeSubId, metadata: { status } } })
      } else if ((event.type === 'invoice.payment_failed' || event.type === 'invoice.payment_succeeded') && stripeSubId && checkoutSub) {
        const current = await tx.subscription.findUnique({ where: { providerSubscriptionId: stripeSubId }, select: { id: true, userId: true } })
        if (!current) throw new RetryWebhook('Stripe subscription has not been activated locally.')
        await tx.$queryRaw`SELECT id FROM users WHERE id = ${current.userId} FOR UPDATE`
        const status = stripeStatus(checkoutSub.status)
        if (!status) throw new RetryWebhook('Stripe subscription status is not supported.')
        await tx.subscription.update({
          where: { id: current.id },
          data: { status, currentPeriodEndsAt: dateFromEpoch(checkoutSub.current_period_end), trialEndsAt: dateFromEpoch(checkoutSub.trial_end), cancelAtPeriodEnd: checkoutSub.cancel_at_period_end ?? false },
        })
        await tx.auditLog.create({ data: { actorId: null, action: event.type === 'invoice.payment_failed' ? 'STRIPE_INVOICE_PAYMENT_FAILED' : 'STRIPE_INVOICE_PAYMENT_SUCCEEDED', targetType: 'subscription', targetId: stripeSubId, metadata: { status } } })
      }
      await tx.paymentWebhookEvent.create({ data: { provider: 'STRIPE', eventId: event.id, eventType: event.type } })
    })
    return json(200)
  } catch (cause) {
    if (cause && typeof cause === 'object' && 'code' in cause && cause.code === 'P2002') return json(200)
    if (cause instanceof RetryWebhook) return json(503)
    return json(503)
  }
}
