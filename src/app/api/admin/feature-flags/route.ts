import { z } from 'zod'
import { jsonNoStore, requireAdminApi } from '@/lib/admin-auth'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getPrisma } from '@/lib/prisma'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const createSchema = z.object({
  key: z.string().trim().toLowerCase().min(2).max(64).regex(/^[a-z0-9_.-]+$/),
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(400).optional().nullable(),
  enabled: z.boolean().default(false),
  rolloutPercentage: z.number().int().min(0).max(100).default(100),
  allowedRoles: z.array(z.enum(['USER', 'ADMIN', 'SUPER_ADMIN'])).max(3).default([]),
}).strict()

const updateSchema = z.object({
  id: z.string().min(1).max(64),
  enabled: z.boolean().optional(),
  rolloutPercentage: z.number().int().min(0).max(100).optional(),
  allowedRoles: z.array(z.enum(['USER', 'ADMIN', 'SUPER_ADMIN'])).max(3).optional(),
}).strict()

export async function GET(request: Request) {
  const authz = await requireAdminApi({
    request,
    permission: 'feature_flags.write',
    isRead: true,
    rateLimitScope: 'admin-flags-read',
    rateLimitMax: 120,
  })
  if ('response' in authz) return authz.response

  const db = getPrisma()
  const flags = await db.featureFlag.findMany({
    orderBy: [{ key: 'asc' }],
    select: {
      id: true,
      key: true,
      name: true,
      description: true,
      enabled: true,
      rolloutPercentage: true,
      allowedRoles: true,
      updatedAt: true,
      updatedBy: { select: { email: true } },
    },
  })

  return jsonNoStore({
    flags: flags.map((f) => ({
      ...f,
      allowedRoles: Array.isArray(f.allowedRoles) ? f.allowedRoles : [],
      updatedAt: f.updatedAt.toISOString(),
      updatedByEmail: f.updatedBy?.email ?? 'System',
    })),
  })
}

export async function POST(request: Request) {
  const authz = await requireAdminApi({
    request,
    permission: 'feature_flags.write',
    isRead: false,
    rateLimitScope: 'admin-flags-write',
    rateLimitMax: 60,
  })
  if ('response' in authz) return authz.response

  const body = await readBoundedJsonRequest(request, 4096)
  if (!body.ok) return jsonNoStore({ error: 'Invalid feature flag payload.' }, 400)
  const parsed = createSchema.safeParse(body.value)
  if (!parsed.success) return jsonNoStore({ error: 'Provide a valid key, name, and rollout settings.' }, 400)

  const db = getPrisma()
  const existing = await db.featureFlag.findUnique({ where: { key: parsed.data.key }, select: { id: true } })
  if (existing) return jsonNoStore({ error: 'A feature flag with this key already exists.' }, 409)

  const created = await db.$transaction(async (tx) => {
    const flag = await tx.featureFlag.create({
      data: {
        key: parsed.data.key,
        name: parsed.data.name,
        description: parsed.data.description ?? null,
        enabled: parsed.data.enabled,
        rolloutPercentage: parsed.data.rolloutPercentage,
        allowedRoles: parsed.data.allowedRoles,
        updatedById: authz.context.user.id,
      },
    })
    await tx.auditLog.create({
      data: {
        actorId: authz.context.user.id,
        action: 'ADMIN_FEATURE_FLAG_CREATED',
        targetType: 'feature_flag',
        targetId: flag.id,
        metadata: { key: flag.key, enabled: flag.enabled, rolloutPercentage: flag.rolloutPercentage },
      },
    })
    return flag
  })

  return jsonNoStore({ id: created.id, key: created.key }, 201)
}

export async function PATCH(request: Request) {
  const authz = await requireAdminApi({
    request,
    permission: 'feature_flags.write',
    isRead: false,
    rateLimitScope: 'admin-flags-write',
    rateLimitMax: 60,
  })
  if ('response' in authz) return authz.response

  const body = await readBoundedJsonRequest(request, 4096)
  if (!body.ok) return jsonNoStore({ error: 'Invalid feature flag update.' }, 400)
  const parsed = updateSchema.safeParse(body.value)
  if (!parsed.success) return jsonNoStore({ error: 'Invalid feature flag update fields.' }, 400)

  const db = getPrisma()
  try {
    const updated = await db.$transaction(async (tx) => {
      const flag = await tx.featureFlag.update({
        where: { id: parsed.data.id },
        data: {
          ...(parsed.data.enabled !== undefined ? { enabled: parsed.data.enabled } : {}),
          ...(parsed.data.rolloutPercentage !== undefined
            ? { rolloutPercentage: parsed.data.rolloutPercentage }
            : {}),
          ...(parsed.data.allowedRoles !== undefined ? { allowedRoles: parsed.data.allowedRoles } : {}),
          updatedById: authz.context.user.id,
        },
        select: { id: true, key: true, enabled: true, rolloutPercentage: true },
      })
      await tx.auditLog.create({
        data: {
          actorId: authz.context.user.id,
          action: 'ADMIN_FEATURE_FLAG_UPDATED',
          targetType: 'feature_flag',
          targetId: flag.id,
          metadata: { key: flag.key, enabled: flag.enabled, rolloutPercentage: flag.rolloutPercentage },
        },
      })
      return flag
    })
    return jsonNoStore(updated)
  } catch {
    return jsonNoStore({ error: 'Feature flag not found.' }, 404)
  }
}

export async function DELETE(request: Request) {
  const authz = await requireAdminApi({
    request,
    permission: 'feature_flags.write',
    isRead: false,
    rateLimitScope: 'admin-flags-write',
    rateLimitMax: 30,
  })
  if ('response' in authz) return authz.response

  const url = new URL(request.url)
  const id = url.searchParams.get('id')
  if (!id || !/^[A-Za-z0-9_-]{1,64}$/.test(id)) return jsonNoStore({ error: 'Invalid flag id.' }, 400)

  const db = getPrisma()
  try {
    await db.$transaction(async (tx) => {
      const flag = await tx.featureFlag.delete({ where: { id }, select: { id: true, key: true } })
      await tx.auditLog.create({
        data: {
          actorId: authz.context.user.id,
          action: 'ADMIN_FEATURE_FLAG_DELETED',
          targetType: 'feature_flag',
          targetId: flag.id,
          metadata: { key: flag.key },
        },
      })
    })
    return jsonNoStore({ deleted: true, id })
  } catch {
    return jsonNoStore({ error: 'Feature flag not found.' }, 404)
  }
}
