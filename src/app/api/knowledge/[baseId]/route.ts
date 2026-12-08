import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/current-user'
import { hasPlatformAccess, isOwnerAccount } from '@/lib/access-control'
import { isTrustedSameOrigin, isTrustedSameOriginRead } from '@/lib/http-security'
import { consumeRateLimit } from '@/lib/rate-limit'
import { getPrisma } from '@/lib/prisma'
import { z } from 'zod'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const updateBaseSchema = z.object({
  name: z.string().min(1).max(100).optional(),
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
  if (!(request.method === 'GET' ? isTrustedSameOriginRead(request) : isTrustedSameOrigin(request))) return { response: jsonError('Request origin rejected.', 403) } as const
  const rateResult = await consumeRateLimit('knowledge-base', user.id, 60, 3600)
  const rateStatus = typeof rateResult === 'boolean' ? (rateResult ? 'ok' : 'limited') : rateResult.status
  if (rateStatus === 'limited') return { response: jsonError('Rate limit reached.', 429) } as const
  if (rateStatus === 'unavailable') return { response: jsonError('Rate limiting unavailable.', 503) } as const
  return { user } as const
}

export async function GET(request: Request, { params }: { params: Promise<{ baseId: string }> }) {
  const authz = await requireAuth(request)
  if ('response' in authz) return authz.response

  const { baseId } = await params
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(baseId)) return jsonError('Invalid base ID.', 400)

  const db = getPrisma()
  const base = await db.knowledgeBase.findFirst({
    where: { id: baseId, userId: authz.user.id },
    include: {
      documents: {
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          title: true,
          fileName: true,
          fileType: true,
          fileSize: true,
          status: true,
          createdAt: true,
          updatedAt: true,
        },
      },
      _count: { select: { documents: true } },
    },
  })

  if (!base) return jsonError('Knowledge base not found.', 404)

  return NextResponse.json(base, { headers: { 'cache-control': 'no-store' } })
}

export async function PATCH(request: Request, { params }: { params: Promise<{ baseId: string }> }) {
  const authz = await requireAuth(request)
  if ('response' in authz) return authz.response

  const { baseId } = await params
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(baseId)) return jsonError('Invalid base ID.', 400)

  let body
  try {
    body = await request.json()
  } catch {
    return jsonError('Invalid request body.', 400)
  }

  const parsed = updateBaseSchema.safeParse(body)
  if (!parsed.success) return jsonError('Invalid update data.', 400)

  const db = getPrisma()
  const base = await db.knowledgeBase.update({
    where: { id: baseId, userId: authz.user.id },
    data: parsed.data,
  })

  return NextResponse.json(base, { headers: { 'cache-control': 'no-store' } })
}

export async function DELETE(request: Request, { params }: { params: Promise<{ baseId: string }> }) {
  const authz = await requireAuth(request)
  if ('response' in authz) return authz.response

  const { baseId } = await params
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(baseId)) return jsonError('Invalid base ID.', 400)

  const db = getPrisma()
  const deleted = await db.knowledgeBase.deleteMany({ where: { id: baseId, userId: authz.user.id } })
  if (!deleted.count) return jsonError('Knowledge base not found.', 404)

  return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } })
}