import { randomBytes } from 'node:crypto'
import { after, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/current-user'
import { isConfiguredOwnerEmail, isOwnerAccount } from '@/lib/access-control'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { getClientAddress, consumeRateLimit } from '@/lib/rate-limit'
import { getPrisma } from '@/lib/prisma'
import { isEmailDeliveryConfigured, sendAccountDeletionEmail } from '@/lib/email'
import { hashOneTimeToken } from '@/lib/tokens'
import { hasPendingBillingCheckout, hasUnsettledStripeSubscription } from '@/lib/account-deletion-policy'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (isOwnerAccount(user) || isConfiguredOwnerEmail(user.email)) return NextResponse.json({ error: 'The configured owner account cannot be deleted through self-service.' }, { status: 403 })
  if (!process.env.DATABASE_URL || !(process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET) || process.env.AUTH_TRUST_HOST !== 'true' || !isEmailDeliveryConfigured()) {
    return NextResponse.json({ error: 'Account deletion is not configured on this server.' }, { status: 503 })
  }
  if (!user.email) return NextResponse.json({ error: 'A verified account email is required.' }, { status: 400 })
  const address = getClientAddress(request.headers)
  if (address) {
    const rl = (await consumeRateLimit('account-deletion-ip', address, 3, 3600)) as { status: string } | boolean
    if ((typeof rl === 'boolean' ? !rl : rl.status !== 'ok')) return NextResponse.json({ error: (typeof rl === 'boolean' ? !rl : rl.status === 'limited') ? 'Too many deletion requests. Try again later.' : 'Account deletion is temporarily unavailable.' }, { status: (typeof rl === 'boolean' ? !rl : rl.status === 'limited') ? 429 : 503 })
  }
  const userRl = (await consumeRateLimit('account-deletion-user', user.id, 3, 3600)) as { status: string } | boolean
  if ((typeof userRl === 'boolean' ? !userRl : userRl.status !== 'ok')) return NextResponse.json({ error: (typeof userRl === 'boolean' ? !userRl : userRl.status === 'limited') ? 'Too many deletion requests. Try again later.' : 'Account deletion is temporarily unavailable.' }, { status: (typeof userRl === 'boolean' ? !userRl : userRl.status === 'limited') ? 429 : 503 })

  const token = randomBytes(32).toString('base64url')
  const tokenHash = hashOneTimeToken(token)
  const db = getPrisma()
  try {
    await db.$transaction(async (tx) => {
      // Serialize token replacement with other deletion requests and the
      // confirmation transaction, which uses the same account-row lock.
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.id} FOR UPDATE`
      const current = await tx.user.findUnique({ where: { id: user.id }, select: { id: true, email: true, emailVerified: true, role: true, isActive: true, billingExempt: true, billingCheckoutExpiresAt: true } })
      if (!current?.isActive || !current.emailVerified || !current.email || isOwnerAccount(current) || isConfiguredOwnerEmail(current.email)) throw new Error('ACCOUNT_NOT_ELIGIBLE')
      if (hasPendingBillingCheckout(current.billingCheckoutExpiresAt, new Date())) throw new Error('CHECKOUT_PENDING')
      const subscriptions = await tx.subscription.findMany({ where: { userId: current.id }, select: { paymentProvider: true, status: true, cancelAtPeriodEnd: true } })
      if (hasUnsettledStripeSubscription(subscriptions)) throw new Error('STRIPE_SUBSCRIPTION_ACTIVE')
      await tx.accountDeletionToken.deleteMany({ where: { userId: current.id } })
      await tx.accountDeletionToken.create({ data: { userId: current.id, tokenHash, expiresAt: new Date(Date.now() + 60 * 60 * 1000) } })
      await tx.auditLog.create({ data: { actorId: current.id, action: 'ACCOUNT_DELETION_REQUESTED', targetType: 'user', targetId: current.id } })
    })
    after(async () => {
      try {
        await sendAccountDeletionEmail(user.email!, token)
      } catch {
        await db.accountDeletionToken.deleteMany({ where: { userId: user.id, tokenHash } })
      }
    })
    return NextResponse.json({ message: 'Confirmation instructions were sent to your verified email address.' }, { headers: { 'cache-control': 'no-store' } })
  } catch {
    await db.accountDeletionToken.deleteMany({ where: { userId: user.id, tokenHash } }).catch(() => undefined)
    const current = await db.user.findUnique({ where: { id: user.id }, select: { billingCheckoutExpiresAt: true } }).catch(() => null)
    if (current && hasPendingBillingCheckout(current.billingCheckoutExpiresAt, new Date())) return NextResponse.json({ error: 'Wait for your open Stripe checkout to finish or expire before requesting account deletion.' }, { status: 409 })
    const stripeSubscriptions = await db.subscription.findMany({ where: { userId: user.id }, select: { paymentProvider: true, status: true, cancelAtPeriodEnd: true } }).catch(() => [])
    if (hasUnsettledStripeSubscription(stripeSubscriptions)) return NextResponse.json({ error: 'Cancel your active Stripe subscription and wait for cancellation confirmation before requesting account deletion.' }, { status: 409 })
    return NextResponse.json({ error: 'Could not prepare the account deletion request.' }, { status: 503 })
  }
}
