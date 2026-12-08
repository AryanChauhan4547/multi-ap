import { NextResponse } from 'next/server'
import { isOwnerAccount } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin, isTrustedSameOriginRead } from '@/lib/http-security'
import { consumeRateLimit } from '@/lib/rate-limit'
import { hasAdminPermission, type AdminPermission } from '@/lib/admin-permissions'
import { isRateLimitAllowed, requireAdminApi } from '@/lib/admin-auth'

export type AdminGuardResult =
  | { ok: true; user: Exclude<Awaited<ReturnType<typeof getCurrentUser>>, null> }
  | { ok: false; response: NextResponse }

export interface AdminGuardOptions {
  rateLimitKey?: string
  rateLimitMax?: number
  rateLimitWindowSeconds?: number
  requireOwner?: boolean
  requiredPermission?: AdminPermission
  isRead?: boolean
}

export async function requireAdminAccess(
  request: Request,
  options: AdminGuardOptions = {},
): Promise<AdminGuardResult> {
  const {
    rateLimitKey = 'admin-general',
    rateLimitMax = 60,
    rateLimitWindowSeconds = 3600,
    requireOwner = true,
    requiredPermission,
    isRead = request.method === 'GET' || request.method === 'HEAD',
  } = options

  if (requiredPermission) {
    const res = await requireAdminApi({
      request,
      permission: requiredPermission,
      isRead,
      rateLimitScope: rateLimitKey,
      rateLimitMax,
      rateLimitWindowSeconds,
    })
    if ('response' in res) return { ok: false, response: res.response }
    return { ok: true, user: res.context.user }
  }

  const user = await getCurrentUser()
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Authentication required.' }, { status: 401, headers: { 'cache-control': 'no-store' } }),
    }
  }

  if (requireOwner && !isOwnerAccount(user)) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Owner access required.' }, { status: 403, headers: { 'cache-control': 'no-store' } }),
    }
  }

  const originOk = isRead ? isTrustedSameOriginRead(request) : isTrustedSameOrigin(request)
  if (!originOk) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Request origin rejected.' }, { status: 403, headers: { 'cache-control': 'no-store' } }),
    }
  }

  const rateResult = await consumeRateLimit(rateLimitKey, user.id, rateLimitMax, rateLimitWindowSeconds)
  const rateStatus = isRateLimitAllowed(rateResult)
  if (rateStatus === 'limited') {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Rate limit reached.' }, { status: 429, headers: { 'cache-control': 'no-store' } }),
    }
  }
  if (rateStatus === 'unavailable') {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Rate limiting is temporarily unavailable.' }, { status: 503, headers: { 'cache-control': 'no-store' } }),
    }
  }

  return { ok: true, user }
}

export async function requireAdminReadAccess(
  request: Request,
  rateLimitKey = 'admin-read',
): Promise<AdminGuardResult> {
  return requireAdminAccess(request, { rateLimitKey, rateLimitMax: 120, rateLimitWindowSeconds: 3600, isRead: true })
}

export async function requireAdminWriteAccess(
  request: Request,
  rateLimitKey = 'admin-write',
): Promise<AdminGuardResult> {
  return requireAdminAccess(request, { rateLimitKey, rateLimitMax: 30, rateLimitWindowSeconds: 3600, isRead: false })
}

export async function requireAdminDelegatedAccess(
  request: Request,
  permission: AdminPermission,
  rateLimitKey = 'admin-delegated',
): Promise<AdminGuardResult> {
  return requireAdminAccess(request, {
    rateLimitKey,
    rateLimitMax: 120,
    rateLimitWindowSeconds: 3600,
    requireOwner: false,
    requiredPermission: permission,
    isRead: true,
  })
}

export async function requireAdminDelegatedWriteAccess(
  request: Request,
  permission: AdminPermission,
  rateLimitKey = 'admin-delegated-write',
): Promise<AdminGuardResult> {
  return requireAdminAccess(request, {
    rateLimitKey,
    rateLimitMax: 30,
    rateLimitWindowSeconds: 3600,
    requireOwner: false,
    requiredPermission: permission,
    isRead: false,
  })
}
