import { jsonNoStore, requireAdminApi } from '@/lib/admin-auth'
import { getPrisma } from '@/lib/prisma'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const authz = await requireAdminApi({
    request,
    permission: 'analytics.read',
    isRead: true,
    rateLimitScope: 'admin-health-read',
    rateLimitMax: 120,
  })
  if ('response' in authz) return authz.response

  const db = getPrisma()
  const startedAt = Date.now()
  let dbHealthy = false
  let dbLatencyMs: number | null = null

  try {
    await db.$queryRaw`SELECT 1`
    dbHealthy = true
    dbLatencyMs = Date.now() - startedAt
  } catch {
    dbHealthy = false
  }

  const now = new Date()
  const [userCount, conversationCount, usageCount, expiredReservations, rateLimitCount, providers] =
    await Promise.all([
      db.user.count(),
      db.conversation.count(),
      db.usageRecord.count(),
      db.usageReservation.count({ where: { expiresAt: { lte: now } } }),
      db.rateLimitBucket.count(),
      db.provider.findMany({
        select: { key: true, name: true, status: true, lastVerifiedAt: true },
        orderBy: { name: 'asc' },
      }),
    ])

  return jsonNoStore({
    database: {
      healthy: dbHealthy,
      latencyMs: dbLatencyMs,
      counts: {
        users: userCount,
        conversations: conversationCount,
        usageRecords: usageCount,
        expiredReservations,
        rateLimitBuckets: rateLimitCount,
      },
    },
    environment: {
      nodeVersion: process.version,
      databaseConfigured: Boolean(process.env.DATABASE_URL),
      authSecretConfigured: Boolean(process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET),
      ownerEmailConfigured: Boolean(process.env.OWNER_EMAIL),
      credentialVaultConfigured: Boolean(process.env.PROVIDER_CREDENTIAL_ENCRYPTION_KEY),
      stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET),
      razorpayConfigured: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
      resendConfigured: Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM),
    },
    providers: providers.map((p) => ({
      ...p,
      lastVerifiedAt: p.lastVerifiedAt?.toISOString() ?? null,
    })),
  })
}
