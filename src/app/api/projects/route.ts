import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin, isTrustedSameOriginRead } from '@/lib/http-security'
import { getPrisma } from '@/lib/prisma'
import { consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const createSchema = z.object({
  name: z.string().trim().min(1).max(60),
  description: z.string().trim().max(240).optional(),
  instructions: z.string().max(2000).optional(),
  color: z.string().trim().max(32).optional(),
}).strict()

export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  const projects = await getPrisma().project.findMany({
    where: { userId: user.id },
    orderBy: [{ updatedAt: 'desc' }],
    select: {
      id: true, name: true, description: true, instructions: true, color: true, createdAt: true, updatedAt: true,
      _count: { select: { conversations: { where: { deletedAt: null } } } },
    },
  })
  return NextResponse.json({ projects: projects.map((project) => ({
    id: project.id,
    name: project.name,
    description: project.description,
    instructions: project.instructions,
    color: project.color,
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
    conversationCount: project._count.conversations,
  })) }, { headers: { 'cache-control': 'no-store' } })
}

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  const createResult = await consumeRateLimit('project-create', user.id, 120, 3600)
  const createStatus = typeof createResult === 'boolean' ? (createResult ? 'ok' : 'limited') : createResult.status
  if (createStatus === 'limited') return NextResponse.json({ error: 'Too many project changes. Try again later.' }, { status: 429 })
  if (createStatus === 'unavailable') return NextResponse.json({ error: 'Rate limiting unavailable.' }, { status: 503 })
  const body = await readBoundedJsonRequest(request, 4096)
  if (!body.ok) return NextResponse.json({ error: 'Invalid project payload.' }, { status: body.reason === 'too_large' ? 413 : 400 })
  const parsed = createSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Enter a project name up to 60 characters with an optional description and instructions.' }, { status: 400 })
  try {
    const project = await getPrisma().project.create({
      data: {
        userId: user.id,
        name: parsed.data.name,
        description: parsed.data.description,
        instructions: parsed.data.instructions,
        color: parsed.data.color,
      },
      select: { id: true, name: true, description: true, instructions: true, color: true, createdAt: true, updatedAt: true },
    })
    return NextResponse.json({ project: { ...project, createdAt: project.createdAt.toISOString(), updatedAt: project.updatedAt.toISOString(), conversationCount: 0 } }, { status: 201, headers: { 'cache-control': 'no-store' } })
  } catch {
    return NextResponse.json({ error: 'Could not create this project.' }, { status: 503 })
  }
}