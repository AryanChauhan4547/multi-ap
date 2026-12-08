import { z } from 'zod'
import { jsonNoStore, requireAdminApi } from '@/lib/admin-auth'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getPrisma } from '@/lib/prisma'
import { canAdjustTargetCredits } from '@/lib/user-admin-policy'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const creditSchema = z.object({
  userId: z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/),
  deltaUnits: z.string().trim().regex(/^-?[1-9]\d{0,15}$/),
  reason: z.string().trim().min(2).max(200),
}).strict()

export async function GET(request: Request) {
  const authz = await requireAdminApi({
    request,
    permission: 'analytics.read',
    isRead: true,
    rateLimitScope: 'admin-credits-read',
    rateLimitMax: 120,
  })
  if ('response' in authz) return authz.response

  const db = getPrisma()
  const adjustments = await db.creditAdjustment.findMany({
    orderBy: { createdAt: 'desc' },
    take: 50,
    select: {
      id: true,
      deltaUnits: true,
      periodStart: true,
      reason: true,
      createdAt: true,
      user: { select: { id: true, email: true, name: true } },
      actor: { select: { email: true } },
    },
  })

  return jsonNoStore({
    adjustments: adjustments.map((a) => ({
      id: a.id,
      deltaUnits: a.deltaUnits.toString(),
      periodStart: a.periodStart.toISOString(),
      reason: a.reason,
      createdAt: a.createdAt.toISOString(),
      user: a.user,
      actorEmail: a.actor?.email ?? 'System',
    })),
  })
}

export async function POST(request: Request) {
  const authz = await requireAdminApi({
    request,
    permission: 'credits.write',
    isRead: false,
    rateLimitScope: 'admin-credits-write',
    rateLimitMax: 60,
  })
  if ('response' in authz) return authz.response

  const body = await readBoundedJsonRequest(request, 2048)
  if (!body.ok) return jsonNoStore({ error: 'Invalid credit adjustment payload.' }, 400)
  const parsed = creditSchema.safeParse(body.value)
  if (!parsed.success) {
    return jsonNoStore({ error: 'Provide a valid userId, non-zero integer deltaUnits, and reason.' }, 400)
  }

  const delta = BigInt(parsed.data.deltaUnits)
  const now = new Date()
  const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
  const db = getPrisma()

  try {
    const created = await db.$transaction(async (tx) => {
      const target = await tx.user.findUnique({
        where: { id: parsed.data.userId },
        select: { id: true, email: true, role: true, isActive: true },
      })
      if (!target) throw new Error('USER_NOT_FOUND')

      const policy = canAdjustTargetCredits(authz.context.user, target)
      if (!policy.allowed) {
        throw new Error(policy.status === 409 ? 'USER_INACTIVE' : 'USER_PROTECTED')
      }

      const record = await tx.creditAdjustment.create({
        data: {
          userId: target.id,
          deltaUnits: delta,
          periodStart,
          reason: parsed.data.reason,
          actorId: authz.context.user.id,
        },
        select: { id: true, deltaUnits: true, periodStart: true, reason: true, createdAt: true },
      })

      await tx.auditLog.create({
        data: {
          actorId: authz.context.user.id,
          action: 'ADMIN_CREDITS_ADJUSTED',
          targetType: 'credit_adjustment',
          targetId: record.id,
          metadata: {
            userId: target.id,
            userEmail: target.email,
            deltaUnits: delta.toString(),
            reason: parsed.data.reason,
            periodStart: periodStart.toISOString(),
          },
        },
      })

      return record
    })

    return jsonNoStore(
      {
        id: created.id,
        deltaUnits: created.deltaUnits.toString(),
        periodStart: created.periodStart.toISOString(),
        reason: created.reason,
        createdAt: created.createdAt.toISOString(),
      },
      201,
    )
  } catch (err) {
    if (err instanceof Error && err.message === 'USER_NOT_FOUND') {
      return jsonNoStore({ error: 'Target user not found.' }, 404)
    }
    if (err instanceof Error && err.message === 'USER_INACTIVE') {
      return jsonNoStore({ error: 'Cannot adjust credits for a suspended account.' }, 409)
    }
    if (err instanceof Error && err.message === 'USER_PROTECTED') {
      return jsonNoStore({ error: 'Delegated admins can only adjust credits for standard user accounts.' }, 403)
    }
    return jsonNoStore({ error: 'Could not save credit adjustment.' }, 503)
  }
}
