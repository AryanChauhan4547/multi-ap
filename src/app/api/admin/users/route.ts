import { NextResponse } from 'next/server'
import { requireAdminApi } from '@/lib/admin-auth'
import { getPrisma } from '@/lib/prisma'
import { canManageUserTarget } from '@/lib/user-admin-policy'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { 'cache-control': 'no-store' } })
}

export async function GET(request: Request) {
  const authz = await requireAdminApi({
    request,
    permission: 'users.read',
    isRead: true,
    rateLimitScope: 'admin-user-management',
    rateLimitMax: 120,
  })
  if ('response' in authz) return authz.response

  const url = new URL(request.url)
  const query = url.searchParams.get('q')?.trim() ?? ''
  const role = url.searchParams.get('role')?.trim() ?? ''
  const status = url.searchParams.get('status')?.trim() ?? ''
  const cursor = url.searchParams.get('cursor')
  if (query.length > 100) return jsonError('Search text is too long.', 400)
  if (cursor && !/^[A-Za-z0-9_-]{1,64}$/.test(cursor)) return jsonError('Invalid page cursor.', 400)

  const where: Record<string, unknown> = {}
  if (query) {
    where.OR = [
      { email: { contains: query, mode: 'insensitive' as const } },
      { name: { contains: query, mode: 'insensitive' as const } },
    ]
  }
  if (role === 'USER' || role === 'ADMIN' || role === 'SUPER_ADMIN') {
    where.role = role
  }
  if (status === 'active') where.isActive = true
  else if (status === 'suspended') where.isActive = false
  else if (status === 'unverified') where.emailVerified = null
  else if (status === 'verified') where.emailVerified = { not: null }

  const db = getPrisma()
  const [rows, total] = await Promise.all([
    db.user.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      take: 26,
      select: {
        id: true,
        name: true,
        email: true,
        emailVerified: true,
        role: true,
        isActive: true,
        billingExempt: true,
        createdAt: true,
        subscriptions: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { status: true, trialEndsAt: true, currentPeriodEndsAt: true, plan: { select: { name: true, key: true } } },
        },
        _count: {
          select: { conversations: true, usageRecords: true },
        },
      },
    }),
    db.user.count({ where }),
  ])
  const hasMore = rows.length > 25
  const users = rows.slice(0, 25).map((target) => ({
    ...target,
    emailVerified: target.emailVerified?.toISOString() ?? null,
    createdAt: target.createdAt.toISOString(),
    subscriptions: target.subscriptions.map((s) => ({
      ...s,
      trialEndsAt: s.trialEndsAt?.toISOString() ?? null,
      currentPeriodEndsAt: s.currentPeriodEndsAt?.toISOString() ?? null,
    })),
    canManage: authz.context.isOwner
      ? canManageUserTarget(authz.context.user.id, target)
      : target.role === 'USER' && canManageUserTarget(authz.context.user.id, target),
  }))
  return NextResponse.json({ users, total, nextCursor: hasMore ? users.at(-1)?.id ?? null : null }, {
    headers: { 'cache-control': 'no-store' },
  })
}
