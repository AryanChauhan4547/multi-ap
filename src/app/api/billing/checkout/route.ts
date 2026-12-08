import { NextResponse } from 'next/server'
import { z } from 'zod'
import { isOwnerAccount } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { getPrisma } from '@/lib/prisma'
import { consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { readProviderJson } from '@/lib/providers/bounded-json'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const checkoutInput = z.object({ planId: z.string().min(1).max(100), interval: z.enum(['MONTHLY', 'YEARLY']) }).strict()
const error = (message: string, status: number) => NextResponse.json({ error: message }, { status, headers: { 'cache-control': 'no-store' } })

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return error('Authentication required.', 401)
  if (isOwnerAccount(user)) return error('The owner account is exempt from platform billing.', 400)
  if (!isTrustedSameOrigin(request)) return error('Request origin rejected.', 403)
  if (!user.email) return error('Checkout limit reached or account email is unavailable.', 429)
  const rl = (await consumeRateLimit('billing-checkout', user.id, 5, 3600)) as { status: string } | boolean
  if ((typeof rl === 'boolean' ? !rl : rl.status !== 'ok')) {
    const limited = (typeof rl === 'boolean' ? !rl : rl.status === 'limited')
    return error(limited ? 'Checkout limit reached or account email is unavailable.' : 'Checkout rate limiting is unavailable.', limited ? 429 : 503)
  }

  const secret = process.env.STRIPE_SECRET_KEY
  const appUrl = process.env.NEXTAUTH_URL
  if (!secret || !appUrl) return error('Stripe checkout is not configured.', 503)
  let input: z.infer<typeof checkoutInput>
  const body = await readBoundedJsonRequest(request, 2048)
  if (!body.ok) {
    return error(body.reason === 'too_large' ? 'Checkout request is too large.' : 'Choose a valid plan and billing interval.', body.reason === 'too_large' ? 413 : 400)
  }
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
          { paymentProvider: 'STRIPE', status: 'PAST_DUE' },
        ] }, select: { id: true } })
        if (activeSubscription) throw new Error('SUBSCRIPTION_ACTIVE')
        await tx.user.update({ where: { id: user.id }, data: { billingCheckoutExpiresAt: provisionalExpiry } })
      })
    } catch (cause) {
      if (cause instanceof Error && cause.message === 'CHECKOUT_PENDING') return error('A Stripe checkout is already open for this account. Finish or wait for it to expire before starting another.', 409)
      if (cause instanceof Error && cause.message === 'SUBSCRIPTION_ACTIVE') return error('An active subscription already exists for this account.', 409)
      if (cause instanceof Error && cause.message === 'DELETION_PENDING') return error('Account deletion is pending. Cancel that request before starting checkout.', 409)
      console.error('[billing/checkout] failed to prepare checkout transaction:', {
        userId: user.id,
        planId: input.planId,
        error: cause instanceof Error ? cause.message : String(cause),
      })
      return error('Could not prepare checkout for this account.', 503)
    }

    const form = new URLSearchParams({
      mode: 'subscription',
      success_url: new URL('/billing?checkout=success', appUrl).toString(),
      cancel_url: new URL('/billing?checkout=cancel', appUrl).toString(),
      client_reference_id: user.id,
      customer_email: user.email,
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': plan.currency.toLowerCase(),
      'line_items[0][price_data][unit_amount]': String(amount),
      'line_items[0][price_data][recurring][interval]': input.interval === 'MONTHLY' ? 'month' : 'year',
      'line_items[0][price_data][product_data][name]': `OmniAI Studio ${plan.name}`,
      'metadata[userId]': user.id,
      'metadata[planId]': plan.id,
      'metadata[interval]': input.interval,
      'subscription_data[metadata][userId]': user.id,
      'subscription_data[metadata][planId]': plan.id,
      'subscription_data[metadata][interval]': input.interval,
    })
    const response = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: { authorization: `Bearer ${secret}`, 'content-type': 'application/x-www-form-urlencoded', 'idempotency-key': `omniai-checkout-${user.id}-${plan.id}-${input.interval}-${crypto.randomUUID()}` },
      body: form,
      signal: AbortSignal.timeout(10_000),
    })
    const result = await readProviderJson(response, 64_000) as { url?: unknown; expires_at?: unknown }
    if (!response.ok || typeof result.url !== 'string') {
      if (!response.ok) await db.user.updateMany({ where: { id: user.id, billingCheckoutExpiresAt: provisionalExpiry }, data: { billingCheckoutExpiresAt: null } })
      console.error('[billing/checkout] Stripe checkout session creation failed:', {
        userId: user.id,
        planId: plan.id,
        status: response.status,
      })
      return error('Stripe could not create a checkout session.', 502)
    }
    const checkoutUrl = new URL(result.url)
    if (checkoutUrl.protocol !== 'https:' || checkoutUrl.hostname !== 'checkout.stripe.com') {
      console.error('[billing/checkout] Stripe returned unexpected checkout URL host:', {
        userId: user.id,
        planId: plan.id,
        host: checkoutUrl.hostname,
      })
      return error('Stripe returned an invalid checkout URL.', 502)
    }
    if (typeof result.expires_at === 'number' && Number.isSafeInteger(result.expires_at)) {
      await db.user.updateMany({ where: { id: user.id, billingCheckoutExpiresAt: provisionalExpiry }, data: { billingCheckoutExpiresAt: new Date(result.expires_at * 1000) } })
    }
    return NextResponse.json({ url: checkoutUrl.toString() }, { headers: { 'cache-control': 'no-store' } })
  } catch (err) {
    console.error('[billing/checkout] unexpected error creating checkout session:', {
      userId: user.id,
      planId: input.planId,
      error: err instanceof Error ? err.message : String(err),
    })
    return error('Could not start checkout. Try again shortly.', 503)
  }
}
