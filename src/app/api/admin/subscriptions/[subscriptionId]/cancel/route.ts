import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getPrisma } from '@/lib/prisma'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { getCurrentUser } from '@/lib/current-user'
import { consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { requireAdminDelegatedWriteAccess } from '@/lib/admin-guard'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const cancelSchema = z.object({
  mode: z.enum(['immediate', 'period_end']),
  prorate: z.boolean().optional(),
}).strict()

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { 'cache-control': 'no-store' } })
}

export async function POST(
  request: Request,
  context: { params: Promise<{ subscriptionId: string }> }
) {
  const authz = await requireAdminDelegatedWriteAccess(request, 'billing.write', 'admin-subscription-cancel')
  if (!authz.ok) return authz.response

  const { subscriptionId } = await context.params
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(subscriptionId)) return jsonError('Subscription not found.', 404)

  const body = await readBoundedJsonRequest(request, 2048)
  if (!body.ok) return jsonError(body.reason === 'too_large' ? 'Request too large.' : 'Invalid request.', body.reason === 'too_large' ? 413 : 400)
  const parsed = cancelSchema.safeParse(body.value)
  if (!parsed.success) return jsonError('Choose a valid cancellation mode.', 400)

  const { mode, prorate = false } = parsed.data
  const db = getPrisma()

  try {
    const subscription = await db.subscription.findUnique({
      where: { id: subscriptionId },
      select: {
        id: true,
        userId: true,
        status: true,
        paymentProvider: true,
        providerSubscriptionId: true,
        currentPeriodEndsAt: true,
        cancelAtPeriodEnd: true,
        plan: { select: { id: true, key: true, name: true } },
      },
    })

    if (!subscription) return jsonError('Subscription not found.', 404)
    if (subscription.status === 'CANCELED' || subscription.status === 'EXPIRED') {
      return jsonError('Subscription is already canceled or expired.', 400)
    }

    const now = new Date()

    if (mode === 'immediate') {
      // Cancel immediately - end access now
      await db.$transaction(async (tx) => {
        await tx.subscription.update({
          where: { id: subscriptionId },
          data: {
            status: 'CANCELED',
            cancelAtPeriodEnd: false,
            currentPeriodEndsAt: now,
          },
        })
        await tx.auditLog.create({
          data: {
            actorId: authz.user.id,
            action: 'ADMIN_SUBSCRIPTION_CANCELED',
            targetType: 'subscription',
            targetId: subscriptionId,
            metadata: {
              mode: 'immediate',
              previousStatus: subscription.status,
              planKey: subscription.plan.key,
              userId: subscription.userId,
            },
          },
        })
      })
    } else {
      // Cancel at period end
      if (subscription.cancelAtPeriodEnd) {
        return jsonError('Subscription is already scheduled for cancellation at period end.', 400)
      }
      await db.$transaction(async (tx) => {
        await tx.subscription.update({
          where: { id: subscriptionId },
          data: { cancelAtPeriodEnd: true },
        })
        await tx.auditLog.create({
          data: {
            actorId: authz.user.id,
            action: 'ADMIN_SUBSCRIPTION_SCHEDULED_CANCEL',
            targetType: 'subscription',
            targetId: subscriptionId,
            metadata: {
              mode: 'period_end',
              currentPeriodEndsAt: subscription.currentPeriodEndsAt?.toISOString() ?? null,
              planKey: subscription.plan.key,
              userId: subscription.userId,
            },
          },
        })
      })
    }

    // If external provider (Stripe/Razorpay), note that sync is needed
    const needsProviderSync = subscription.paymentProvider !== null && subscription.providerSubscriptionId !== null

    return NextResponse.json({
      success: true,
      mode,
      canceledAt: mode === 'immediate' ? now.toISOString() : null,
      currentPeriodEndsAt: mode === 'period_end' ? subscription.currentPeriodEndsAt?.toISOString() ?? null : null,
      needsProviderSync,
    }, { headers: { 'cache-control': 'no-store' } })
  } catch {
    return jsonError('Could not cancel subscription.', 503)
  }
}
