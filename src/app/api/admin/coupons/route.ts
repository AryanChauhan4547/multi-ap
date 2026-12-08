import { z } from 'zod'
import { Prisma } from '@/generated/prisma/client'
import { jsonNoStore, requireAdminApi } from '@/lib/admin-auth'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getPrisma } from '@/lib/prisma'
import { isTestFixturePlan } from '@/lib/plan-catalog'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const createSchema = z.object({
  code: z.string().trim().toUpperCase().min(2).max(40).regex(/^[A-Z0-9_-]+$/),
  discountPercentage: z.number().int().min(1).max(100).optional().nullable(),
  discountAmount: z.string().regex(/^(?:0|[1-9]\d{0,7})(?:\.\d{1,2})?$/).optional().nullable(),
  expiresAt: z.string().datetime().optional().nullable(),
  maxUses: z.number().int().min(1).max(1_000_000).optional().nullable(),
  perUserLimit: z.number().int().min(1).max(100).optional().nullable(),
  subscriptionPlanId: z.string().min(1).max(64).optional().nullable(),
}).strict().refine(
  (v) => (v.discountPercentage != null) !== (v.discountAmount != null),
  { message: 'Provide either discountPercentage or discountAmount.' },
)

const updateSchema = z.object({
  couponId: z.string().min(1).max(64),
  isActive: z.boolean().optional(),
  maxUses: z.number().int().min(1).max(1_000_000).optional().nullable(),
  expiresAt: z.string().datetime().optional().nullable(),
}).strict()

export async function GET(request: Request) {
  const authz = await requireAdminApi({
    request,
    permission: 'plans.read',
    isRead: true,
    rateLimitScope: 'admin-coupons-read',
    rateLimitMax: 120,
  })
  if ('response' in authz) return authz.response

  const db = getPrisma()
  const [coupons, plans] = await Promise.all([
    db.coupon.findMany({
      orderBy: [{ createdAt: 'desc' }],
      take: 100,
      select: {
        id: true,
        code: true,
        discountPercentage: true,
        discountAmount: true,
        expiresAt: true,
        maxUses: true,
        perUserLimit: true,
        usedCount: true,
        isActive: true,
        subscriptionPlanId: true,
        createdAt: true,
        subscriptionPlan: { select: { id: true, key: true, name: true, currency: true } },
      },
    }),
    db.subscriptionPlan.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: { id: true, key: true, name: true, currency: true, description: true },
    }),
  ])
  const visiblePlans = plans
    .filter((p) => !isTestFixturePlan(p))
    .map(({ id, key, name, currency }) => ({ id, key, name, currency }))

  return jsonNoStore({
    coupons: coupons.map((c) => ({
      ...c,
      discountAmount: c.discountAmount?.toString() ?? null,
      expiresAt: c.expiresAt?.toISOString() ?? null,
      createdAt: c.createdAt.toISOString(),
    })),
    plans: visiblePlans,
  })
}

export async function POST(request: Request) {
  const authz = await requireAdminApi({
    request,
    permission: 'plans.write',
    isRead: false,
    rateLimitScope: 'admin-coupons-write',
    rateLimitMax: 30,
  })
  if ('response' in authz) return authz.response

  const body = await readBoundedJsonRequest(request, 4096)
  if (!body.ok) return jsonNoStore({ error: 'Invalid coupon payload.' }, 400)
  const parsed = createSchema.safeParse(body.value)
  if (!parsed.success) {
    return jsonNoStore({ error: parsed.error.issues[0]?.message ?? 'Invalid coupon details.' }, 400)
  }

  const db = getPrisma()
  try {
    const existing = await db.coupon.findUnique({ where: { code: parsed.data.code }, select: { id: true } })
    if (existing) return jsonNoStore({ error: 'A coupon with this code already exists.' }, 409)

    const created = await db.$transaction(async (tx) => {
      const coupon = await tx.coupon.create({
        data: {
          code: parsed.data.code,
          discountPercentage: parsed.data.discountPercentage ?? null,
          discountAmount: parsed.data.discountAmount ? new Prisma.Decimal(parsed.data.discountAmount) : null,
          expiresAt: parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : null,
          maxUses: parsed.data.maxUses ?? null,
          perUserLimit: parsed.data.perUserLimit ?? null,
          subscriptionPlanId: parsed.data.subscriptionPlanId || null,
        },
        select: {
          id: true,
          code: true,
          discountPercentage: true,
          discountAmount: true,
          expiresAt: true,
          maxUses: true,
          perUserLimit: true,
          usedCount: true,
          isActive: true,
          subscriptionPlan: { select: { id: true, key: true, name: true, currency: true } },
        },
      })
      await tx.auditLog.create({
        data: {
          actorId: authz.context.user.id,
          action: 'ADMIN_COUPON_CREATED',
          targetType: 'coupon',
          targetId: coupon.id,
          metadata: { code: coupon.code, planId: parsed.data.subscriptionPlanId ?? null },
        },
      })
      return coupon
    })

    return jsonNoStore(
      {
        ...created,
        discountAmount: created.discountAmount?.toString() ?? null,
        expiresAt: created.expiresAt?.toISOString() ?? null,
      },
      201,
    )
  } catch {
    return jsonNoStore({ error: 'Could not create coupon.' }, 503)
  }
}

export async function PATCH(request: Request) {
  const authz = await requireAdminApi({
    request,
    permission: 'plans.write',
    isRead: false,
    rateLimitScope: 'admin-coupons-write',
    rateLimitMax: 30,
  })
  if ('response' in authz) return authz.response

  const body = await readBoundedJsonRequest(request, 4096)
  if (!body.ok) return jsonNoStore({ error: 'Invalid coupon update.' }, 400)
  const parsed = updateSchema.safeParse(body.value)
  if (!parsed.success) return jsonNoStore({ error: 'Invalid coupon update fields.' }, 400)

  const db = getPrisma()
  try {
    const updated = await db.$transaction(async (tx) => {
      const coupon = await tx.coupon.update({
        where: { id: parsed.data.couponId },
        data: {
          ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
          ...(parsed.data.maxUses !== undefined ? { maxUses: parsed.data.maxUses } : {}),
          ...(parsed.data.expiresAt !== undefined
            ? { expiresAt: parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : null }
            : {}),
        },
        select: { id: true, code: true, isActive: true },
      })
      await tx.auditLog.create({
        data: {
          actorId: authz.context.user.id,
          action: 'ADMIN_COUPON_UPDATED',
          targetType: 'coupon',
          targetId: coupon.id,
          metadata: { code: coupon.code, isActive: coupon.isActive },
        },
      })
      return coupon
    })
    return jsonNoStore(updated)
  } catch {
    return jsonNoStore({ error: 'Could not update coupon.' }, 503)
  }
}

export async function DELETE(request: Request) {
  const authz = await requireAdminApi({
    request,
    permission: 'plans.write',
    isRead: false,
    rateLimitScope: 'admin-coupons-write',
    rateLimitMax: 30,
  })
  if ('response' in authz) return authz.response

  const url = new URL(request.url)
  const couponId = url.searchParams.get('id')
  if (!couponId || !/^[A-Za-z0-9_-]{1,64}$/.test(couponId)) {
    return jsonNoStore({ error: 'Invalid coupon ID.' }, 400)
  }

  const db = getPrisma()
  try {
    await db.$transaction(async (tx) => {
      const deleted = await tx.coupon.delete({
        where: { id: couponId },
        select: { id: true, code: true },
      })
      await tx.auditLog.create({
        data: {
          actorId: authz.context.user.id,
          action: 'ADMIN_COUPON_DELETED',
          targetType: 'coupon',
          targetId: deleted.id,
          metadata: { code: deleted.code },
        },
      })
    })
    return jsonNoStore({ deleted: true, id: couponId })
  } catch {
    return jsonNoStore({ error: 'Could not delete coupon.' }, 503)
  }
}
