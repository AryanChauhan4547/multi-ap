import { NextResponse } from 'next/server'
import { getPrisma } from '@/lib/prisma'
import { requireAdminDelegatedAccess } from '@/lib/admin-guard'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { 'cache-control': 'no-store' } })
}

export async function GET(
  request: Request,
  context: { params: Promise<{ subscriptionId: string }> }
) {
  const authz = await requireAdminDelegatedAccess(request, 'billing.read', 'admin-subscription-detail')
  if (!authz.ok) return authz.response

  const { subscriptionId } = await context.params
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(subscriptionId)) return jsonError('Subscription not found.', 404)

  const db = getPrisma()

  try {
    const subscription = await db.subscription.findUnique({
      where: { id: subscriptionId },
      select: {
        id: true,
        userId: true,
        planId: true,
        status: true,
        billingInterval: true,
        paymentProvider: true,
        providerCustomerId: true,
        providerSubscriptionId: true,
        trialEndsAt: true,
        currentPeriodEndsAt: true,
        cancelAtPeriodEnd: true,
        createdAt: true,
        updatedAt: true,
        user: { select: { id: true, email: true, name: true, role: true, isActive: true } },
        plan: { select: { id: true, key: true, name: true, monthlyPriceMinor: true, yearlyPriceMinor: true, currency: true, trialDays: true } },
      },
    })

    if (!subscription) return jsonError('Subscription not found.', 404)

    // Fetch payment history scoped to this subscription's provider and active window
    const paymentEvents = subscription.paymentProvider
      ? await db.paymentWebhookEvent.findMany({
          where: {
            provider: subscription.paymentProvider,
            receivedAt: { gte: subscription.createdAt },
            eventType: {
              in: [
                'invoice.payment_succeeded',
                'invoice.payment_failed',
                'charge.succeeded',
                'charge.failed',
                'payment.captured',
                'payment.failed',
              ],
            },
          },
          orderBy: { receivedAt: 'desc' },
          take: 50,
          select: { eventType: true, receivedAt: true, eventId: true },
        })
      : []

    return NextResponse.json({ subscription, paymentEvents }, {
      headers: { 'cache-control': 'no-store' },
    })
  } catch {
    return jsonError('Could not fetch subscription details.', 503)
  }
}
