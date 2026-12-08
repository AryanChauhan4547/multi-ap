import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin, isTrustedSameOriginRead } from '@/lib/http-security'
import { getPrisma } from '@/lib/prisma'
import { consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const updateSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  description: z.string().trim().max(240).optional(),
  instructions: z.string().max(2000).optional(),
  color: z.string().trim().max(32).optional(),
}).strict().refine((value) => Object.keys(value).length > 0)

export async function GET(_request: Request, context: { params: Promise<{ projectId: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  const { projectId } = await context.params
  if (projectId.length > 64) return NextResponse.json({ error: 'Invalid project identifier.' }, { status: 400 })
  const project = await getPrisma().project.findFirst({
    where: { id: projectId, userId: user.id },
    select: {
      id: true, name: true, description: true, instructions: true, color: true, createdAt: true, updatedAt: true,
      conversations: {
        where: { deletedAt: null },
        orderBy: [{ pinned: 'desc' }, { updatedAt: 'desc' }],
        take: 50,
        select: { id: true, title: true, pinned: true, updatedAt: true },
      },
    },
  })
  if (!project) return NextResponse.json({ error: 'Project not found.' }, { status: 404 })
  return NextResponse.json({
    project: {
      id: project.id, name: project.name, description: project.description, instructions: project.instructions, color: project.color,
      createdAt: project.createdAt.toISOString(), updatedAt: project.updatedAt.toISOString(),
      conversations: project.conversations.map((conversation) => ({
        id: conversation.id, title: conversation.title, pinned: conversation.pinned, updatedAt: conversation.updatedAt.toISOString(),
      })),
    },
  }, { headers: { 'cache-control': 'no-store' } })
}

export async function PATCH(request: Request, context: { params: Promise<{ projectId: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  const updateResult = await consumeRateLimit('project-update', user.id, 120, 3600)
  const updateStatus = typeof updateResult === 'boolean' ? (updateResult ? 'ok' : 'limited') : updateResult.status
  if (updateStatus === 'limited') return NextResponse.json({ error: 'Too many project changes. Try again later.' }, { status: 429 })
  if (updateStatus === 'unavailable') return NextResponse.json({ error: 'Rate limiting unavailable.' }, { status: 503 })
  const { projectId } = await context.params
  if (projectId.length > 64) return NextResponse.json({ error: 'Invalid project identifier.' }, { status: 400 })
  const body = await readBoundedJsonRequest(request, 4096)
  if (!body.ok) return NextResponse.json({ error: 'Invalid project payload.' }, { status: body.reason === 'too_large' ? 413 : 400 })
  const parsed = updateSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Provide a valid project name, description, instructions, or color.' }, { status: 400 })
  try {
    const updated = await getPrisma().project.updateMany({
      where: { id: projectId, userId: user.id },
      data: parsed.data,
    })
    if (!updated.count) return NextResponse.json({ error: 'Project not found.' }, { status: 404 })
    return NextResponse.json({ updated: true }, { headers: { 'cache-control': 'no-store' } })
  } catch {
    return NextResponse.json({ error: 'Could not update this project.' }, { status: 503 })
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ projectId: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  const deleteResult = await consumeRateLimit('project-delete', user.id, 60, 3600)
  const deleteStatus = typeof deleteResult === 'boolean' ? (deleteResult ? 'ok' : 'limited') : deleteResult.status
  if (deleteStatus === 'limited') return NextResponse.json({ error: 'Too many project changes. Try again later.' }, { status: 429 })
  if (deleteStatus === 'unavailable') return NextResponse.json({ error: 'Rate limiting unavailable.' }, { status: 503 })
  const { projectId } = await context.params
  if (projectId.length > 64) return NextResponse.json({ error: 'Invalid project identifier.' }, { status: 400 })
  try {
    const deleted = await getPrisma().project.deleteMany({
      where: { id: projectId, userId: user.id },
    })
    if (!deleted.count) return NextResponse.json({ error: 'Project not found.' }, { status: 404 })
    return NextResponse.json({ deleted: true }, { headers: { 'cache-control': 'no-store' } })
  } catch {
    return NextResponse.json({ error: 'Could not delete this project.' }, { status: 503 })
  }
}