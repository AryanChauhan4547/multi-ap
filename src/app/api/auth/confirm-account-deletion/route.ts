import { NextResponse } from 'next/server'
import { z } from 'zod'
import { isConfiguredOwnerEmail, isOwnerAccount } from '@/lib/access-control'
import { hasPendingBillingCheckout, hasUnsettledStripeSubscription } from '@/lib/account-deletion-policy'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { getPrisma } from '@/lib/prisma'
import { hashOneTimeToken } from '@/lib/tokens'
import { consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { recoverStaleChatRequests } from '@/lib/chat-recovery'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const schema = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{40,50}$/) }).strict()

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { 'cache-control': 'no-store' } })
}

export async function POST(request: Request) {
  if (!isTrustedSameOrigin(request)) return jsonError('Request origin rejected.', 403)
  const user = await getCurrentUser()
  if (!user) return jsonError('Sign in to the account being deleted, then open the email confirmation link again.', 401)
  if (isOwnerAccount(user) || isConfiguredOwnerEmail(user.email)) return jsonError('The configured owner account is protected from self-service deletion.', 403)
  const rl = (await consumeRateLimit('account-deletion-confirm', user.id, 5, 3600)) as { status: string } | boolean
  if ((typeof rl === 'boolean' ? !rl : rl.status !== 'ok')) return jsonError((typeof rl === 'boolean' ? !rl : rl.status === 'limited') ? 'Too many attempts. Try again later.' : 'Account deletion is temporarily unavailable.', (typeof rl === 'boolean' ? !rl : rl.status === 'limited') ? 429 : 503)
  const payload = await readBoundedJsonRequest(request, 2048)
  if (!payload.ok) return jsonError('Invalid deletion confirmation.', payload.reason === 'too_large' ? 413 : 400)
  const parsed = schema.safeParse(payload.value)
  if (!parsed.success) return jsonError('This confirmation link is invalid or expired.', 400)

  const db = getPrisma()
  const tokenHash = hashOneTimeToken(parsed.data.token)
  try {
    await recoverStaleChatRequests(db, user.id)
    await db.$transaction(async (tx) => {
      const now = new Date()
      const candidate = await tx.accountDeletionToken.findUnique({
        where: { tokenHash },
        select: { id: true, userId: true, expiresAt: true, user: { select: { id: true, email: true, emailVerified: true, role: true, isActive: true, billingExempt: true } } },
      })
      if (!candidate || candidate.userId !== user.id || candidate.expiresAt <= now || !candidate.user.isActive || !candidate.user.emailVerified || isOwnerAccount(candidate.user) || isConfiguredOwnerEmail(candidate.user.email)) {
        throw new Error('DELETION_TOKEN_INVALID')
      }

      // Serialize against subscription webhooks and other account mutations.
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.id} FOR UPDATE`
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${user.id}, 0))::text`
      const lockedUser = await tx.user.findUnique({ where: { id: user.id }, select: { isActive: true, email: true, billingCheckoutExpiresAt: true } })
      if (!lockedUser?.isActive || isConfiguredOwnerEmail(lockedUser.email)) throw new Error('DELETION_TOKEN_INVALID')
      if (hasPendingBillingCheckout(lockedUser.billingCheckoutExpiresAt, now)) throw new Error('STRIPE_CHECKOUT_PENDING')
      const activeChat = await tx.usageReservation.findFirst({ where: { userId: user.id, expiresAt: { gt: now } }, select: { requestId: true } })
      if (activeChat) throw new Error('CHAT_REQUEST_ACTIVE')
      const subscriptions = await tx.subscription.findMany({ where: { userId: user.id }, select: { paymentProvider: true, status: true, cancelAtPeriodEnd: true } })
      if (hasUnsettledStripeSubscription(subscriptions)) throw new Error('STRIPE_SUBSCRIPTION_ACTIVE')

      const consumed = await tx.accountDeletionToken.deleteMany({ where: { id: candidate.id, tokenHash, expiresAt: { gt: now } } })
      if (consumed.count !== 1) throw new Error('DELETION_TOKEN_INVALID')
      const retainedUsage = await tx.usageRecord.count({ where: { userId: user.id } })

      await Promise.all([
        tx.session.deleteMany({ where: { userId: user.id } }),
        tx.account.deleteMany({ where: { userId: user.id } }),
        tx.verificationToken.deleteMany({ where: { identifier: candidate.user.email! } }),
        tx.passwordResetToken.deleteMany({ where: { userId: user.id } }),
        tx.accountDeletionToken.deleteMany({ where: { userId: user.id } }),
        tx.usageReservation.deleteMany({ where: { userId: user.id } }),
        tx.conversation.deleteMany({ where: { userId: user.id } }),
        tx.comparisonRun.deleteMany({ where: { userId: user.id } }),
        tx.subscription.deleteMany({ where: { userId: user.id } }),
      ])
      await tx.user.update({
        where: { id: user.id },
        data: {
          name: null,
          email: null,
          emailVerified: null,
          image: null,
          passwordHash: null,
          role: 'USER',
          isActive: false,
          billingExempt: false,
          sessionVersion: { increment: 1 },
        },
      })
      await tx.auditLog.create({
        data: {
          actorId: null,
          action: 'ACCOUNT_DELETION_COMPLETED',
          targetType: 'user',
          targetId: user.id,
          metadata: { personalDataRemoved: true, retainedUsageRecordCount: retainedUsage },
        },
      })
    }, { isolationLevel: 'Serializable' })
    return NextResponse.json({ message: 'Your OmniAI Studio account and workspace data have been deleted.' }, { headers: { 'cache-control': 'no-store' } })
  } catch (error) {
    if (error instanceof Error && error.message === 'STRIPE_SUBSCRIPTION_ACTIVE') {
      return jsonError('Cancel your active Stripe subscription and wait for cancellation confirmation before deleting this account.', 409)
    }
    if (error instanceof Error && error.message === 'STRIPE_CHECKOUT_PENDING') return jsonError('Finish or wait for your open Stripe checkout to expire before deleting this account.', 409)
    if (error instanceof Error && error.message === 'CHAT_REQUEST_ACTIVE') return jsonError('Wait for active AI responses to finish before deleting this account.', 409)
    if (error instanceof Error && error.message === 'DELETION_TOKEN_INVALID') return jsonError('This confirmation link is invalid, expired, or belongs to another signed-in account.', 400)
    return jsonError('Account deletion could not be completed. Try again later.', 503)
  }
}
