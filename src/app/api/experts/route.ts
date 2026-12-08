import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin, isTrustedSameOriginRead } from '@/lib/http-security'
import { getPrisma } from '@/lib/prisma'
import { consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { EXPERT_CATEGORIES, DEFAULT_EXPERTS, type ExpertCategory } from '@/lib/experts'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const createSchema = z.object({
  name: z.string().trim().min(1).max(60),
  description: z.string().trim().max(240).optional(),
  systemPrompt: z.string().trim().min(1).max(4000),
  avatar: z.string().trim().max(128).optional(),
  category: z.string().trim().min(1).max(32).default('Custom'),
}).strict()

const deleteSchema = z.object({ id: z.string().trim().min(1).max(128) }).strict()

export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })

  const db = getPrisma()
  const [userExperts, defaultExperts] = await Promise.all([
    db.expert.findMany({
      where: { userId: user.id },
      orderBy: [{ updatedAt: 'desc' }],
      select: {
        id: true, userId: true, name: true, description: true, systemPrompt: true, avatar: true,
        category: true, isPublic: true, isDefault: true, createdAt: true, updatedAt: true,
        _count: { select: { usages: true } },
      },
    }),
    db.expert.findMany({
      where: { isDefault: true },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true, userId: true, name: true, description: true, systemPrompt: true, avatar: true,
        category: true, isPublic: true, isDefault: true, createdAt: true, updatedAt: true,
        _count: { select: { usages: true } },
      },
    }),
  ])

  return NextResponse.json({
    experts: userExperts.map(mapExpert),
    defaults: defaultExperts.map(mapExpert),
  }, { headers: { 'cache-control': 'no-store' } })
}

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  const rateLimitResult = (await consumeRateLimit('expert-create', user.id, 120, 3600)) as { status: string } | boolean
  if ((typeof rateLimitResult === 'boolean' ? !rateLimitResult : rateLimitResult.status !== 'ok')) {
    const limited = (typeof rateLimitResult === 'boolean' ? !rateLimitResult : rateLimitResult.status === 'limited')
    return NextResponse.json({ error: limited ? 'Too many expert changes. Try again later.' : 'Rate limiting unavailable.' }, { status: limited ? 429 : 503 })
  }
  const body = await readBoundedJsonRequest(request, 4096)
  if (!body.ok) return NextResponse.json({ error: 'Invalid expert payload.' }, { status: body.reason === 'too_large' ? 413 : 400 })
  const parsed = createSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Enter an expert name, a system prompt, and an optional description, avatar, and category.' }, { status: 400 })
  if (!EXPERT_CATEGORIES.includes(parsed.data.category as ExpertCategory)) return NextResponse.json({ error: 'Choose a valid expert category.' }, { status: 400 })

  try {
    const expert = await getPrisma().expert.create({
      data: {
        userId: user.id,
        name: parsed.data.name,
        description: parsed.data.description,
        systemPrompt: parsed.data.systemPrompt,
        avatar: parsed.data.avatar,
        category: parsed.data.category,
      },
      select: {
        id: true, userId: true, name: true, description: true, systemPrompt: true, avatar: true,
        category: true, isPublic: true, isDefault: true, createdAt: true, updatedAt: true,
      },
    })
    return NextResponse.json({ expert: mapExpert({ ...expert, _count: { usages: 0 } }) }, { status: 201, headers: { 'cache-control': 'no-store' } })
  } catch {
    return NextResponse.json({ error: 'Could not create this expert.' }, { status: 503 })
  }
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  const rateLimitResult = (await consumeRateLimit('expert-create', user.id, 120, 3600)) as { status: string } | boolean
  if ((typeof rateLimitResult === 'boolean' ? !rateLimitResult : rateLimitResult.status !== 'ok')) {
    const limited = (typeof rateLimitResult === 'boolean' ? !rateLimitResult : rateLimitResult.status === 'limited')
    return NextResponse.json({ error: limited ? 'Too many expert changes. Try again later.' : 'Rate limiting unavailable.' }, { status: limited ? 429 : 503 })
  }
  const body = await readBoundedJsonRequest(request, 512)
  if (!body.ok) return NextResponse.json({ error: 'Invalid agent identifier.' }, { status: body.reason === 'too_large' ? 413 : 400 })
  const parsed = deleteSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Choose a valid custom agent.' }, { status: 400 })

  try {
    const deleted = await getPrisma().$transaction(async (tx) => {
      const ownedCustomAgent = await tx.expert.findFirst({
        where: { id: parsed.data.id, userId: user.id, isDefault: false },
        select: { id: true },
      })
      if (!ownedCustomAgent) return 0
      // Keep chat history intact while clearing its optional reference to the agent.
      await tx.conversation.updateMany({
        where: { userId: user.id, expert_id: parsed.data.id },
        data: { expert_id: null },
      })
      const result = await tx.expert.deleteMany({
        where: { id: parsed.data.id, userId: user.id, isDefault: false },
      })
      return result.count
    })
    if (deleted === 0) return NextResponse.json({ error: 'Custom agent not found.' }, { status: 404 })
    return NextResponse.json({ deleted: true }, { headers: { 'cache-control': 'no-store' } })
  } catch {
    return NextResponse.json({ error: 'Could not remove this agent.' }, { status: 503 })
  }
}

function mapExpert(expert: {
  id: string
  userId: string
  name: string
  description: string | null
  systemPrompt: string
  avatar: string | null
  category: string
  isPublic: boolean
  isDefault: boolean
  createdAt: Date
  updatedAt: Date
  _count?: { usages: number }
}) {
  return {
    id: expert.id,
    userId: expert.userId,
    name: expert.name,
    description: expert.description,
    systemPrompt: expert.systemPrompt,
    avatar: expert.avatar,
    category: expert.category,
    isPublic: expert.isPublic,
    isDefault: expert.isDefault,
    usageCount: expert._count?.usages ?? 0,
    createdAt: expert.createdAt.toISOString(),
    updatedAt: expert.updatedAt.toISOString(),
  }
}
