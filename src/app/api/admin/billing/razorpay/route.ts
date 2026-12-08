import { jsonNoStore, requireAdminApi } from '@/lib/admin-auth'
import { getPrisma } from '@/lib/prisma'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const authz = await requireAdminApi({
    request,
    permission: 'billing.read',
    isRead: true,
    rateLimitScope: 'admin-billing-razorpay',
    rateLimitMax: 60,
  })
  if ('response' in authz) return authz.response

  const configured = Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET)
  const db = getPrisma()
  const [razorpaySubs, webhookEvents] = await Promise.all([
    db.subscription.count({ where: { paymentProvider: 'RAZORPAY', status: { in: ['ACTIVE', 'TRIALING', 'PAST_DUE'] } } }),
    db.paymentWebhookEvent.findMany({
      where: { provider: 'RAZORPAY' },
      orderBy: { receivedAt: 'desc' },
      take: 25,
    }),
  ])

  return jsonNoStore({
    configured,
    activeSubscriptions: razorpaySubs,
    webhookEvents: webhookEvents.map((e) => ({ ...e, receivedAt: e.receivedAt.toISOString() })),
  })
}
