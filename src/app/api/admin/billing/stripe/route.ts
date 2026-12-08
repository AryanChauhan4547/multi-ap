import { jsonNoStore, requireAdminApi } from '@/lib/admin-auth'
import { getPrisma } from '@/lib/prisma'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const authz = await requireAdminApi({
    request,
    permission: 'billing.read',
    isRead: true,
    rateLimitScope: 'admin-billing-stripe',
    rateLimitMax: 60,
  })
  if ('response' in authz) return authz.response

  const configured = Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET)
  const db = getPrisma()
  const [stripeSubs, webhookEvents] = await Promise.all([
    db.subscription.count({ where: { paymentProvider: 'STRIPE', status: { in: ['ACTIVE', 'TRIALING', 'PAST_DUE'] } } }),
    db.paymentWebhookEvent.findMany({
      where: { provider: 'STRIPE' },
      orderBy: { receivedAt: 'desc' },
      take: 25,
    }),
  ])

  return jsonNoStore({
    configured,
    activeSubscriptions: stripeSubs,
    webhookEvents: webhookEvents.map((e) => ({ ...e, receivedAt: e.receivedAt.toISOString() })),
  })
}
