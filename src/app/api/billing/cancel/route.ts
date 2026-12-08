import { NextResponse } from 'next/server'
import { isOwnerAccount } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { getPrisma } from '@/lib/prisma'
import { consumeRateLimit } from '@/lib/rate-limit'
import { readProviderJson } from '@/lib/providers/bounded-json'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function error(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: { 'cache-control': 'no-store' } })
}

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return error('Authentication required.', 401)
  if (isOwnerAccount(user)) return error('The owner account is exempt from platform billing.', 400)
  if (!isTrustedSameOrigin(request)) return error('Request origin rejected.', 403)
  const rl = (await consumeRateLimit('billing-cancel', user.id, 5, 3600)) as { status: string } | boolean
  if ((typeof rl === 'boolean' ? !rl : rl.status !== 'ok')) {
    const limited = (typeof rl === 'boolean' ? !rl : rl.status === 'limited')
    return error(limited ? 'Cancellation limit reached. Try again later.' : 'Rate limiting unavailable.', limited ? 429 : 503)
  }
  const secret = process.env.STRIPE_SECRET_KEY
  if (!secret) return error('Stripe cancellation is not configured on this server.', 503)

  const db = getPrisma()
  let subscription: { id: string; providerSubscriptionId: string; cancelAtPeriodEnd: boolean } | null
  try {
    subscription = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.id} FOR UPDATE`
      const current = await tx.subscription.findFirst({
        where: { userId: user.id, paymentProvider: 'STRIPE', status: { in: ['ACTIVE', 'TRIALING', 'PAST_DUE'] }, providerSubscriptionId: { not: null } },
        orderBy: { createdAt: 'desc' },
        select: { id: true, providerSubscriptionId: true, cancelAtPeriodEnd: true },
      })
      return current?.providerSubscriptionId ? { id: current.id, providerSubscriptionId: current.providerSubscriptionId, cancelAtPeriodEnd: current.cancelAtPeriodEnd } : null
    })
  } catch {
    return error('Could not load the current subscription. Try again shortly.', 503)
  }
  if (!subscription?.providerSubscriptionId) return error('No active Stripe subscription was found for this account.', 404)

  if (subscription.cancelAtPeriodEnd) return NextResponse.json({ cancelAtPeriodEnd: true }, { headers: { 'cache-control': 'no-store' } })

  let stripeSubscription: { cancel_at_period_end?: unknown }
  try {
    const body = new URLSearchParams({ cancel_at_period_end: 'true' })
    const response = await fetch(`https://api.stripe.com/v1/subscriptions/${encodeURIComponent(subscription.providerSubscriptionId)}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${secret}`, 'content-type': 'application/x-www-form-urlencoded', 'idempotency-key': `omniai-cancel-${subscription.id}` },
      body,
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    })
    stripeSubscription = await readProviderJson(response, 64_000) as { cancel_at_period_end?: unknown }
    if (!response.ok || stripeSubscription.cancel_at_period_end !== true) return error('Stripe could not schedule cancellation. Try again or contact support.', 502)
  } catch {
    return error('Stripe cancellation could not be confirmed. Try again shortly.', 502)
  }

  try {
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.id} FOR UPDATE`
      const current = await tx.subscription.findFirst({ where: { id: subscription.id, userId: user.id, providerSubscriptionId: subscription.providerSubscriptionId }, select: { id: true } })
      if (!current) throw new Error('SUBSCRIPTION_CHANGED')
      await tx.subscription.update({ where: { id: current.id }, data: { cancelAtPeriodEnd: true } })
      await tx.auditLog.create({ data: {
        actorId: user.id,
        action: 'STRIPE_CANCELLATION_SCHEDULED',
        targetType: 'subscription',
        targetId: subscription.id,
        metadata: { cancelAtPeriodEnd: true },
      } })
    })
  } catch {
    return error('Stripe scheduled the cancellation, but OmniAI could not update its record. Retry to synchronize the status.', 503)
  }
  return NextResponse.json({ cancelAtPeriodEnd: true }, { headers: { 'cache-control': 'no-store' } })
}
