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

const refundSchema = z.object({
  amountMinor: z.number().int().positive().optional(),
  reason: z.enum(['duplicate', 'fraudulent', 'requested_by_customer', 'other']).optional(),
}).strict()

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { 'cache-control': 'no-store' } })
}

export async function POST(
  request: Request,
  context: { params: Promise<{ subscriptionId: string }> }
) {
  const authz = await requireAdminDelegatedWriteAccess(request, 'billing.write', 'admin-subscription-refund')
  if (!authz.ok) return authz.response

  const { subscriptionId } = await context.params
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(subscriptionId)) return jsonError('Subscription not found.', 404)

  const body = await readBoundedJsonRequest(request, 2048)
  if (!body.ok) return jsonError(body.reason === 'too_large' ? 'Request too large.' : 'Invalid request.', body.reason === 'too_large' ? 413 : 400)
  const parsed = refundSchema.safeParse(body.value)
  if (!parsed.success) return jsonError('Invalid refund request.', 400)

  const db = getPrisma()

  try {
    const subscription = await db.subscription.findUnique({
      where: { id: subscriptionId },
      select: {
        id: true,
        userId: true,
        status: true,
        paymentProvider: true,
        providerCustomerId: true,
        providerSubscriptionId: true,
        plan: { select: { id: true, key: true, name: true, monthlyPriceMinor: true, yearlyPriceMinor: true, currency: true } },
      },
    })

    if (!subscription) return jsonError('Subscription not found.', 404)
    if (!subscription.paymentProvider || !subscription.providerSubscriptionId) {
      return jsonError('Refunds are only available for payment-provider subscriptions (Stripe/Razorpay).', 400)
    }

    // TODO: Integrate with actual Stripe/Razorpay SDK for refund processing
    // This is a placeholder that records the refund request and audit log
    // Actual refund execution would call provider SDK here

    const refundRecord = await db.$transaction(async (tx) => {
      await tx.auditLog.create({
        data: {
          actorId: authz.user.id,
          action: 'ADMIN_SUBSCRIPTION_REFUND_INITIATED',
          targetType: 'subscription',
          targetId: subscriptionId,
          metadata: {
            amountMinor: parsed.data.amountMinor ?? null,
            reason: parsed.data.reason ?? 'other',
            provider: subscription.paymentProvider,
            providerSubscriptionId: subscription.providerSubscriptionId,
            planKey: subscription.plan.key,
            userId: subscription.userId,
            status: 'pending_provider',
          },
        },
      })

      return {
        subscriptionId,
        status: 'pending_provider_action',
        provider: subscription.paymentProvider,
        manualActionRequired: true,
        message: `Manual refund request logged for ${subscription.paymentProvider}. Complete the refund directly in your ${subscription.paymentProvider} dashboard — automatic provider refunds are not yet connected.`,
      }
    })

    return NextResponse.json(refundRecord, { headers: { 'cache-control': 'no-store' } })
  } catch {
    return jsonError('Could not process refund request.', 503)
  }
}
