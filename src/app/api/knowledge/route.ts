import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/current-user'
import { hasPlatformAccess, isOwnerAccount } from '@/lib/access-control'
import { isTrustedSameOrigin, isTrustedSameOriginRead } from '@/lib/http-security'
import { consumeRateLimit, isRateLimitAllowed } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getPrisma } from '@/lib/prisma'
import { z } from 'zod'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const createKnowledgeBaseSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  embeddingModel: z.string().max(100).optional(),
  chunkSize: z.number().int().min(100).max(5000).optional(),
  chunkOverlap: z.number().int().min(0).max(1000).optional(),
})

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { 'cache-control': 'no-store' } })
}

async function requireAuth(request: Request) {
  const user = await getCurrentUser()
  if (!user) return { response: jsonError('Authentication required.', 401) } as const
  if (!hasPlatformAccess(user)) return { response: jsonError('Platform access required.', 402) } as const
  if (!isOwnerAccount(user) && user.subscriptions[0]?.plan?.featureEntitlements) {
    // Allow all authenticated users with platform access for now
  }
  if (!(request.method === 'GET' ? isTrustedSameOriginRead(request) : isTrustedSameOrigin(request))) {
    return { response: jsonError('Request origin rejected.', 403) } as const
  }
  const rateStatus = isRateLimitAllowed(await consumeRateLimit('knowledge-base', user.id, 60, 3600))
  if (rateStatus === 'limited') return { response: jsonError('Rate limit reached.', 429) } as const
  if (rateStatus === 'unavailable') return { response: jsonError('Rate limiting is temporarily unavailable.', 503) } as const
  return { user } as const
}

export async function GET(request: Request) {
  const authz = await requireAuth(request)
  if ('response' in authz) return authz.response

  const url = new URL(request.url)
  const cursor = url.searchParams.get('cursor')
  const query = url.searchParams.get('q')?.trim() ?? ''

  if (cursor && !/^[A-Za-z0-9_-]{1,64}$/.test(cursor)) {
    return jsonError('Invalid page cursor.', 400)
  }

  const where = query
    ? {
        userId: authz.user.id,
        OR: [
          { name: { contains: query, mode: 'insensitive' as const } },
          { description: { contains: query, mode: 'insensitive' as const } },
        ],
      }
    : { userId: authz.user.id }

  const db = getPrisma()
  const [bases, total] = await Promise.all([
    db.knowledgeBase.findMany({
      where,
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      take: 26,
      select: {
        id: true,
        name: true,
        description: true,
        embeddingModel: true,
        chunkSize: true,
        chunkOverlap: true,
        createdAt: true,
        updatedAt: true,
        _count: { select: { documents: true } },
      },
    }),
    db.knowledgeBase.count({ where }),
  ])

  const hasMore = bases.length > 25
  return NextResponse.json(
    { bases: bases.slice(0, 25), total, nextCursor: hasMore ? bases[24].id : null },
    { headers: { 'cache-control': 'no-store' } },
  )
}

export async function POST(request: Request) {
  const authz = await requireAuth(request)
  if ('response' in authz) return authz.response

  const body = await readBoundedJsonRequest(request, 8_000)
  if (!body.ok) return jsonError('Invalid request body.', body.reason === 'too_large' ? 413 : 400)

  const parsed = createKnowledgeBaseSchema.safeParse(body.value)
  if (!parsed.success) return jsonError('Invalid knowledge base data.', 400)

  const db = getPrisma()
  const base = await db.knowledgeBase.create({
    data: {
      userId: authz.user.id,
      name: parsed.data.name,
      description: parsed.data.description ?? null,
      embeddingModel: parsed.data.embeddingModel ?? 'text-embedding-3-small',
      chunkSize: parsed.data.chunkSize ?? 1000,
      chunkOverlap: parsed.data.chunkOverlap ?? 200,
    },
  })

  return NextResponse.json(base, { status: 201, headers: { 'cache-control': 'no-store' } })
}