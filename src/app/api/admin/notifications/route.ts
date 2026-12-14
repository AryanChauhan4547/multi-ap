import { z } from 'zod'
import { jsonNoStore, requireAdminApi } from '@/lib/admin-auth'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getPrisma } from '@/lib/prisma'
import { readNotificationMetaMap, writeNotificationMeta } from '@/lib/user-telemetry'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const createSchema = z.object({
  title: z.string().trim().min(2).max(120),
  body: z.string().trim().min(2).max(2000),
  category: z.enum(['announcement', 'promotion', 'ad', 'maintenance', 'billing', 'security', 'system']).default('announcement'),
  severity: z.enum(['info', 'warning', 'critical', 'success']).default('info'),
  userId: z.string().min(1).max(64).optional().nullable(),
  targetEmail: z.string().trim().email().max(160).optional().nullable(),
  ctaLabel: z.string().trim().max(60).optional().nullable(),
  ctaUrl: z.string().trim().max(300).regex(/^(\/[A-Za-z0-9/_?=&.%#-]*|https:\/\/[^\s]+)$/).optional().nullable(),
  targetInterest: z.string().trim().max(80).optional().nullable(),
  expiresAt: z.string().datetime().optional().nullable(),
}).strict()

const updateSchema = z.object({
  id: z.string().min(1).max(64),
  isActive: z.boolean(),
}).strict()

export async function GET(request: Request) {
  const authz = await requireAdminApi({
    request,
    permission: 'notifications.write',
    isRead: true,
    rateLimitScope: 'admin-notifications-read',
    rateLimitMax: 120,
  })
  if ('response' in authz) return authz.response

  const db = getPrisma()
  const notifications = await db.notification.findMany({
    orderBy: { createdAt: 'desc' },
    take: 60,
    select: {
      id: true,
      userId: true,
      title: true,
      body: true,
      category: true,
      severity: true,
      isActive: true,
      expiresAt: true,
      createdAt: true,
      user: { select: { email: true } },
      createdBy: { select: { email: true } },
      _count: { select: { reads: true } },
    },
  })

  const metaMap = await readNotificationMetaMap(db, notifications.map((n) => n.id))

  return jsonNoStore({
    notifications: notifications.map((n) => {
      const meta = metaMap.get(n.id)
      return {
        id: n.id,
        userId: n.userId,
        targetEmail: n.user?.email ?? null,
        title: n.title,
        body: n.body,
        category: n.category,
        severity: n.severity,
        ctaLabel: meta?.ctaLabel ?? null,
        ctaUrl: meta?.ctaUrl ?? null,
        targetInterest: meta?.targetInterest ?? null,
        isActive: n.isActive,
        expiresAt: n.expiresAt?.toISOString() ?? null,
        createdAt: n.createdAt.toISOString(),
        createdByEmail: n.createdBy?.email ?? 'System',
        readCount: n._count.reads,
      }
    }),
  })
}

export async function POST(request: Request) {
  const authz = await requireAdminApi({
    request,
    permission: 'notifications.write',
    isRead: false,
    rateLimitScope: 'admin-notifications-write',
    rateLimitMax: 30,
  })
  if ('response' in authz) return authz.response

  const body = await readBoundedJsonRequest(request, 8192)
  if (!body.ok) return jsonNoStore({ error: 'Invalid notification payload.' }, 400)
  const parsed = createSchema.safeParse(body.value)
  if (!parsed.success) return jsonNoStore({ error: 'Provide valid title, body, category, and severity.' }, 400)

  const db = getPrisma()
  try {
    const created = await db.$transaction(async (tx) => {
      let resolvedUserId: string | null = parsed.data.userId || null
      if (!resolvedUserId && parsed.data.targetEmail) {
        const byEmail = await tx.user.findFirst({
          where: { email: { equals: parsed.data.targetEmail.toLowerCase(), mode: 'insensitive' } },
          select: { id: true },
        })
        if (!byEmail) throw new Error('USER_NOT_FOUND')
        resolvedUserId = byEmail.id
      } else if (resolvedUserId) {
        const exists = await tx.user.findUnique({ where: { id: resolvedUserId }, select: { id: true } })
        if (!exists) throw new Error('USER_NOT_FOUND')
      }
      const n = await tx.notification.create({
        data: {
          title: parsed.data.title,
          body: parsed.data.body,
          category: parsed.data.category,
          severity: parsed.data.severity,
          userId: resolvedUserId,
          expiresAt: parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : null,
          createdById: authz.context.user.id,
        },
        select: { id: true, title: true, createdAt: true },
      })
      if (parsed.data.ctaLabel || parsed.data.ctaUrl || parsed.data.targetInterest) {
        await writeNotificationMeta(tx, n.id, {
          ctaLabel: parsed.data.ctaLabel || null,
          ctaUrl: parsed.data.ctaUrl || null,
          targetInterest: parsed.data.targetInterest || null,
        })
      }
      await tx.auditLog.create({
        data: {
          actorId: authz.context.user.id,
          action: 'ADMIN_NOTIFICATION_CREATED',
          targetType: 'notification',
          targetId: n.id,
          metadata: {
            title: n.title,
            category: parsed.data.category,
            targeted: Boolean(resolvedUserId),
            targetInterest: parsed.data.targetInterest || null,
            hasCta: Boolean(parsed.data.ctaUrl),
          },
        },
      })
      return n
    })
    return jsonNoStore({ id: created.id, title: created.title, createdAt: created.createdAt.toISOString() }, 201)
  } catch (err) {
    if (err instanceof Error && err.message === 'USER_NOT_FOUND') {
      return jsonNoStore({ error: 'Target user not found.' }, 404)
    }
    return jsonNoStore({ error: 'Could not publish notification.' }, 503)
  }
}

export async function PATCH(request: Request) {
  const authz = await requireAdminApi({
    request,
    permission: 'notifications.write',
    isRead: false,
    rateLimitScope: 'admin-notifications-write',
    rateLimitMax: 30,
  })
  if ('response' in authz) return authz.response

  const body = await readBoundedJsonRequest(request, 2048)
  if (!body.ok) return jsonNoStore({ error: 'Invalid update.' }, 400)
  const parsed = updateSchema.safeParse(body.value)
  if (!parsed.success) return jsonNoStore({ error: 'Invalid notification update.' }, 400)

  const db = getPrisma()
  const updated = await db.$transaction(async (tx) => {
    const n = await tx.notification.update({
      where: { id: parsed.data.id },
      data: { isActive: parsed.data.isActive },
      select: { id: true, isActive: true },
    })
    await tx.auditLog.create({
      data: {
        actorId: authz.context.user.id,
        action: 'ADMIN_NOTIFICATION_UPDATED',
        targetType: 'notification',
        targetId: n.id,
        metadata: { isActive: n.isActive },
      },
    })
    return n
  })
  return jsonNoStore(updated)
}
