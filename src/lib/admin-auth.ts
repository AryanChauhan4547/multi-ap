import 'server-only'
import { NextResponse } from 'next/server'
import { isOwnerAccount } from '@/lib/access-control'
import {
  canEnterAdminPanel,
  hasAdminPermission,
  resolveAdminPermissions,
  type AdminPermission,
} from '@/lib/admin-permissions'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin, isTrustedSameOriginRead } from '@/lib/http-security'
import { getPrisma } from '@/lib/prisma'
import { consumeRateLimit } from '@/lib/rate-limit'

export type AdminViewerContext = {
  user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>
  isOwner: boolean
  permissions: Set<AdminPermission>
}

export function jsonNoStore(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'cache-control': 'no-store' } })
}

export function isRateLimitAllowed(
  result: boolean | { status: 'ok' | 'limited' | 'unavailable'; remaining?: number },
): 'ok' | 'limited' | 'unavailable' {
  if (typeof result === 'boolean') return result ? 'ok' : 'limited'
  return result.status
}

export async function getAdminViewerContext(): Promise<AdminViewerContext | null> {
  const user = await getCurrentUser()
  if (!user || !canEnterAdminPanel(user)) return null

  const owner = isOwnerAccount(user)
  if (owner) {
    return {
      user,
      isOwner: true,
      permissions: resolveAdminPermissions(user),
    }
  }

  const db = getPrisma()
  const [grant, defaultsSetting] = await Promise.all([
    db.adminPermissionGrant.findUnique({
      where: { userId: user.id },
      select: { permissions: true },
    }),
    db.systemSetting.findUnique({
      where: { key: 'rbac_admin_default_permissions' },
      select: { value: true },
    }),
  ])

  const permissions = resolveAdminPermissions(user, {
    userGrant: grant?.permissions ?? null,
    roleDefaults: defaultsSetting?.value ?? null,
  })

  return {
    user,
    isOwner: false,
    permissions,
  }
}

export async function requireAdminApi(options: {
  request: Request
  permission: AdminPermission
  isRead?: boolean
  rateLimitScope: string
  rateLimitMax?: number
  rateLimitWindowSeconds?: number
}): Promise<{ context: AdminViewerContext } | { response: NextResponse }> {
  const actor = await getCurrentUser()
  if (!actor) return { response: jsonNoStore({ error: 'Authentication required.' }, 401) }

  if (!canEnterAdminPanel(actor)) {
    return { response: jsonNoStore({ error: 'Administrator access required.' }, 403) }
  }

  const originOk = options.isRead
    ? isTrustedSameOriginRead(options.request)
    : isTrustedSameOrigin(options.request)
  if (!originOk) {
    return { response: jsonNoStore({ error: 'Request origin rejected.' }, 403) }
  }

  const owner = isOwnerAccount(actor)
  let permissions: Set<AdminPermission>
  if (owner) {
    permissions = resolveAdminPermissions(actor)
  } else {
    const db = getPrisma()
    const [grant, defaultsSetting] = await Promise.all([
      db.adminPermissionGrant.findUnique({
        where: { userId: actor.id },
        select: { permissions: true },
      }),
      db.systemSetting.findUnique({
        where: { key: 'rbac_admin_default_permissions' },
        select: { value: true },
      }),
    ])
    permissions = resolveAdminPermissions(actor, {
      userGrant: grant?.permissions ?? null,
      roleDefaults: defaultsSetting?.value ?? null,
    })
  }

  if (!hasAdminPermission(permissions, options.permission)) {
    return {
      response: jsonNoStore(
        { error: `Missing required admin permission: ${options.permission}` },
        403,
      ),
    }
  }

  const rateResult = await consumeRateLimit(
    options.rateLimitScope,
    actor.id,
    options.rateLimitMax ?? 120,
    options.rateLimitWindowSeconds ?? 3600,
  )
  const rateStatus = isRateLimitAllowed(rateResult)
  if (rateStatus === 'limited') {
    return { response: jsonNoStore({ error: 'Admin rate limit reached. Try again later.' }, 429) }
  }
  if (rateStatus === 'unavailable') {
    return { response: jsonNoStore({ error: 'Rate limiting is temporarily unavailable.' }, 503) }
  }

  return {
    context: {
      user: actor,
      isOwner: owner,
      permissions,
    },
  }
}
