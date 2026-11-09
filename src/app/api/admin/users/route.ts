import { NextResponse } from 'next/server'
import { isOwnerAccount } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOriginRead } from '@/lib/http-security'
import { getPrisma } from '@/lib/prisma'
import { consumeRateLimit } from '@/lib/rate-limit'
import { canManageUserTarget } from '@/lib/user-admin-policy'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { 'cache-control': 'no-store' } })
}

async function requireOwner(request: Request) {
  const actor = await getCurrentUser()
  if (!actor) return { response: jsonError('Authentication required.', 401) } as const
  if (!isOwnerAccount(actor)) return { response: jsonError('Owner access required.', 403) } as const
  if (!isTrustedSameOriginRead(request)) {
    return { response: jsonError('Request origin rejected.', 403) } as const
  }
  if (!(await consumeRateLimit('admin-user-management', actor.id, 120, 3600))) {
    return { response: jsonError('User-management limit reached.', 429) } as const
  }
  return { actor } as const
}

export async function GET(request: Request) {
  const authz = await requireOwner(request)
  if ('response' in authz) return authz.response

  const url = new URL(request.url)
  const query = url.searchParams.get('q')?.trim() ?? ''
  const cursor = url.searchParams.get('cursor')
  if (query.length > 100) return jsonError('Search text is too long.', 400)
  if (cursor && !/^[A-Za-z0-9_-]{1,64}$/.test(cursor)) return jsonError('Invalid page cursor.', 400)

  const where = query ? {
    OR: [
      { email: { contains: query, mode: 'insensitive' as const } },
      { name: { contains: query, mode: 'insensitive' as const } },
    ],
  } : undefined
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
      },
    }),
    db.user.count({ where }),
  ])
  const hasMore = rows.length > 25
  const users = rows.slice(0, 25).map((target) => ({
    ...target,
    canManage: canManageUserTarget(authz.actor.id, target),
  }))
  return NextResponse.json({ users, total, nextCursor: hasMore ? users.at(-1)?.id ?? null : null }, {
    headers: { 'cache-control': 'no-store' },
  })
}
