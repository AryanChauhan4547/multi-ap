import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin, isTrustedSameOriginRead } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getPrisma } from '@/lib/prisma'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export interface ProjectCommentRecord {
  id: string
  authorName: string
  authorId: string
  body: string
  targetNodeId?: string
  createdAt: string
}

const createSchema = z.object({
  body: z.string().trim().min(1).max(2000),
  targetNodeId: z.string().max(64).optional(),
}).strict()

function keyFor(projectId: string) {
  return `project-comments:${projectId}`
}

export async function GET(request: Request, context: { params: Promise<{ projectId: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOriginRead(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  const { projectId } = await context.params
  const owned = await getPrisma().project.findFirst({ where: { id: projectId, userId: user.id }, select: { id: true } })
  if (!owned) return NextResponse.json({ error: 'Project not found.' }, { status: 404 })

  const row = await getPrisma().systemSetting.findUnique({ where: { key: keyFor(projectId) }, select: { value: true } })
  const comments = Array.isArray(row?.value) ? (row.value as unknown as ProjectCommentRecord[]) : []
  return NextResponse.json({ comments }, { headers: { 'cache-control': 'no-store' } })
}

export async function POST(request: Request, context: { params: Promise<{ projectId: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  const { projectId } = await context.params
  const db = getPrisma()
  const owned = await db.project.findFirst({ where: { id: projectId, userId: user.id }, select: { id: true, name: true } })
  if (!owned) return NextResponse.json({ error: 'Project not found.' }, { status: 404 })

  const body = await readBoundedJsonRequest(request, 8192)
  if (!body.ok) return NextResponse.json({ error: 'Invalid comment.' }, { status: 400 })
  const parsed = createSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Comment text required.' }, { status: 400 })

  const row = await db.systemSetting.findUnique({ where: { key: keyFor(projectId) }, select: { value: true } })
  const existing = Array.isArray(row?.value) ? (row.value as unknown as ProjectCommentRecord[]) : []
  const created: ProjectCommentRecord = {
    id: randomUUID(),
    authorName: user.name ?? user.email ?? 'Member',
    authorId: user.id,
    body: parsed.data.body,
    targetNodeId: parsed.data.targetNodeId,
    createdAt: new Date().toISOString(),
  }
  const updated = [created, ...existing].slice(0, 60)
  await db.systemSetting.upsert({
    where: { key: keyFor(projectId) },
    create: { key: keyFor(projectId), value: updated as unknown as object },
    update: { value: updated as unknown as object },
  })
  return NextResponse.json({ comments: updated, created })
}

export async function DELETE(request: Request, context: { params: Promise<{ projectId: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  const { projectId } = await context.params
  const commentId = new URL(request.url).searchParams.get('id')
  if (!commentId) return NextResponse.json({ error: 'Comment ID required.' }, { status: 400 })

  const db = getPrisma()
  const owned = await db.project.findFirst({ where: { id: projectId, userId: user.id }, select: { id: true } })
  if (!owned) return NextResponse.json({ error: 'Project not found.' }, { status: 404 })

  const row = await db.systemSetting.findUnique({ where: { key: keyFor(projectId) }, select: { value: true } })
  const existing = Array.isArray(row?.value) ? (row.value as unknown as ProjectCommentRecord[]) : []
  const updated = existing.filter((c) => c.id !== commentId)
  await db.systemSetting.upsert({
    where: { key: keyFor(projectId) },
    create: { key: keyFor(projectId), value: updated as unknown as object },
    update: { value: updated as unknown as object },
  })
  return NextResponse.json({ comments: updated })
}
