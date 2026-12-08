import { z } from 'zod'
import { jsonNoStore, requireAdminApi } from '@/lib/admin-auth'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getPrisma } from '@/lib/prisma'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const actionSchema = z.object({
  subscriptionId: z.string().min(1).max(64),
  action: z.enum(['cancel']),
}).strict()

export async function GET(request: Request) {
  const authz = await requireAdminApi({
    request,
    permission: 'billing.read',
    isRead: true,
    rateLimitScope: 'admin-subscriptions-read',
    rateLimitMax: 120,
  })
  if ('response' in authz) return authz.response

  const url = new URL(request.url)
  const status = url.searchParams.get('status')?.trim() ?? ''
  const provider = url.searchParams.get('provider')?.trim() ?? ''
  const q = url.searchParams.get('q')?.trim() ?? ''

  const where: Record<string, unknown> = {}
  if (['TRIALING', 'ACTIVE', 'PAST_DUE', 'CANCELED', 'EXPIRED'].includes(status)) {
    where.status = status
  }
  if (provider === 'STRIPE' || provider === 'RAZORPAY') {
    where.paymentProvider = provider
  } else if (provider === 'MANUAL') {
    where.paymentProvider = null
  }
  if (q) {
    where.user = {
      OR: [
        { email: { contains: q, mode: 'insensitive' as const } },
        { name: { contains: q, mode: 'insensitive' as const } },
      ],
    }
  }

  const db = getPrisma()
  const [subscriptions, total, counts] = await Promise.all([
    db.subscription.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }],
      take: 60,
      select: {
        id: true,
        status: true,
        billingInterval: true,
        paymentProvider: true,
        providerSubscriptionId: true,
        trialEndsAt: true,
        currentPeriodEndsAt: true,
        cancelAtPeriodEnd: true,
        createdAt: true,
        user: { select: { id: true, name: true, email: true } },
        plan: { select: { id: true, key: true, name: true, currency: true, monthlyPriceMinor: true, yearlyPriceMinor: true } },
      },
    }),
    db.subscription.count({ where }),
    db.subscription.groupBy({
      by: ['status'],
      _count: { _all: true },
    }),
  ])

  return jsonNoStore({
    subscriptions: subscriptions.map((s) => ({
      ...s,
      trialEndsAt: s.trialEndsAt?.toISOString() ?? null,
      currentPeriodEndsAt: s.currentPeriodEndsAt?.toISOString() ?? null,
      createdAt: s.createdAt.toISOString(),
    })),
    total,
    statusCounts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])),
  })
}

export async function PATCH(request: Request) {
  const authz = await requireAdminApi({
    request,
    permission: 'billing.write',
    isRead: false,
    rateLimitScope: 'admin-subscriptions-write',
    rateLimitMax: 30,
  })
  if ('response' in authz) return authz.response

  const body = await readBoundedJsonRequest(request, 2048)
  if (!body.ok) return jsonNoStore({ error: 'Invalid subscription action.' }, 400)
  const parsed = actionSchema.safeParse(body.value)
  if (!parsed.success) return jsonNoStore({ error: 'Provide a valid subscriptionId and action.' }, 400)

  const db = getPrisma()
  try {
    const updated = await db.$transaction(async (tx) => {
      const existing = await tx.subscription.findUnique({
        where: { id: parsed.data.subscriptionId },
        select: { id: true, userId: true, status: true, paymentProvider: true },
      })
      if (!existing) throw new Error('NOT_FOUND')
      if (existing.paymentProvider) {
        throw new Error('EXTERNAL_PROVIDER')
      }
      const next = await tx.subscription.update({
        where: { id: existing.id },
        data: { status: 'CANCELED', cancelAtPeriodEnd: false, currentPeriodEndsAt: new Date() },
        select: { id: true, status: true },
      })
      await tx.auditLog.create({
        data: {
          actorId: authz.context.user.id,
          action: 'ADMIN_SUBSCRIPTION_REVOKED',
          targetType: 'subscription',
          targetId: existing.id,
          metadata: { userId: existing.userId, previousStatus: existing.status },
        },
      })
      return next
    })
    return jsonNoStore(updated)
  } catch (err) {
    if (err instanceof Error && err.message === 'NOT_FOUND') return jsonNoStore({ error: 'Subscription not found.' }, 404)
    if (err instanceof Error && err.message === 'EXTERNAL_PROVIDER') {
      return jsonNoStore({ error: 'External Stripe/Razorpay subscriptions must be canceled via their payment gateway.' }, 409)
    }
    return jsonNoStore({ error: 'Could not update subscription.' }, 503)
  }
}
