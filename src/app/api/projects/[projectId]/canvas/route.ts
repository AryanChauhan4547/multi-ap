import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin, isTrustedSameOriginRead } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getPrisma } from '@/lib/prisma'
import {
  instantiateCanvasTemplate,
  type CanvasEdge,
  type CanvasNode,
  type CanvasSnapshot,
  type CanvasWorkspaceState,
} from '@/lib/omni-canvas'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const nodeSchema = z.object({
  id: z.string().min(1).max(64),
  kind: z.enum(['research', 'chat', 'finding', 'script', 'image', 'video', 'audio', 'note', 'report', 'export']),
  title: z.string().trim().min(1).max(120),
  content: z.string().max(8000),
  sourceRef: z.string().max(240).optional(),
  model: z.string().max(120).optional(),
  license: z.string().max(120).optional(),
  x: z.number().min(0).max(3000),
  y: z.number().min(0).max(3000),
  version: z.number().int().min(1).default(1),
  createdAt: z.string(),
  updatedAt: z.string(),
})

const edgeSchema = z.object({
  id: z.string().min(1).max(80),
  fromNodeId: z.string().min(1).max(64),
  toNodeId: z.string().min(1).max(64),
  relation: z.enum(['derived_from', 'cites', 'renders', 'attaches']),
  createdAt: z.string(),
})

const saveSchema = z.object({
  zoom: z.number().min(0.5).max(1.75).default(1),
  focusMode: z.boolean().default(false),
  nodes: z.array(nodeSchema).max(60),
  edges: z.array(edgeSchema).max(120),
}).strict()

const actionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('snapshot'), label: z.string().trim().min(1).max(80) }),
  z.object({ action: z.literal('restore'), snapshotId: z.string().min(1).max(80) }),
  z.object({ action: z.literal('apply-template'), templateKey: z.enum(['ai-documentary', 'product-launch', 'study-hub']) }),
])

function canvasKey(userId: string, projectId: string) {
  return `canvas:user:${userId}:project:${projectId}`
}

async function verifyOwnedProject(userId: string, projectId: string) {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(projectId)) return null
  return getPrisma().project.findFirst({
    where: { id: projectId, userId },
    select: { id: true, name: true },
  })
}

async function loadState(userId: string, projectId: string): Promise<CanvasWorkspaceState> {
  const row = await getPrisma().systemSetting.findUnique({ where: { key: canvasKey(userId, projectId) }, select: { value: true } })
  if (row?.value && typeof row.value === 'object' && !Array.isArray(row.value)) {
    return row.value as unknown as CanvasWorkspaceState
  }
  return instantiateCanvasTemplate(projectId, 'ai-documentary')
}

async function persistState(userId: string, projectId: string, state: CanvasWorkspaceState) {
  await getPrisma().systemSetting.upsert({
    where: { key: canvasKey(userId, projectId) },
    create: { key: canvasKey(userId, projectId), value: state as unknown as object },
    update: { value: state as unknown as object },
  })
}

export async function GET(request: Request, context: { params: Promise<{ projectId: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOriginRead(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  const { projectId } = await context.params
  const project = await verifyOwnedProject(user.id, projectId)
  if (!project) return NextResponse.json({ error: 'Project not found.' }, { status: 404 })
  const canvas = await loadState(user.id, projectId)
  return NextResponse.json({ canvas, projectName: project.name }, { headers: { 'cache-control': 'no-store' } })
}

export async function PUT(request: Request, context: { params: Promise<{ projectId: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  const { projectId } = await context.params
  const project = await verifyOwnedProject(user.id, projectId)
  if (!project) return NextResponse.json({ error: 'Project not found.' }, { status: 404 })

  const body = await readBoundedJsonRequest(request, 300_000)
  if (!body.ok) return NextResponse.json({ error: 'Canvas payload invalid or too large.' }, { status: 400 })
  const parsed = saveSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid canvas nodes or edges.' }, { status: 400 })

  const existing = await loadState(user.id, projectId)
  const validNodeIds = new Set(parsed.data.nodes.map((n) => n.id))
  const safeEdges: CanvasEdge[] = parsed.data.edges.filter(
    (e) => validNodeIds.has(e.fromNodeId) && validNodeIds.has(e.toNodeId) && e.fromNodeId !== e.toNodeId,
  )
  const next: CanvasWorkspaceState = {
    projectId,
    zoom: parsed.data.zoom,
    focusMode: parsed.data.focusMode,
    nodes: parsed.data.nodes as CanvasNode[],
    edges: safeEdges,
    snapshots: existing.snapshots ?? [],
    updatedAt: new Date().toISOString(),
  }
  await persistState(user.id, projectId, next)
  return NextResponse.json({ canvas: next })
}

export async function POST(request: Request, context: { params: Promise<{ projectId: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  const { projectId } = await context.params
  const project = await verifyOwnedProject(user.id, projectId)
  if (!project) return NextResponse.json({ error: 'Project not found.' }, { status: 404 })

  const body = await readBoundedJsonRequest(request, 8192)
  if (!body.ok) return NextResponse.json({ error: 'Invalid action request.' }, { status: 400 })
  const parsed = actionSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid canvas action.' }, { status: 400 })

  const current = await loadState(user.id, projectId)
  if (parsed.data.action === 'snapshot') {
    const snap: CanvasSnapshot = {
      id: randomUUID(),
      label: parsed.data.label,
      createdAt: new Date().toISOString(),
      nodeCount: current.nodes.length,
      edgeCount: current.edges.length,
      nodes: current.nodes,
      edges: current.edges,
    }
    const next: CanvasWorkspaceState = {
      ...current,
      snapshots: [snap, ...(current.snapshots ?? [])].slice(0, 15),
      updatedAt: new Date().toISOString(),
    }
    await persistState(user.id, projectId, next)
    return NextResponse.json({ canvas: next })
  }

  if (parsed.data.action === 'restore') {
    const snapId = parsed.data.snapshotId
    const target = (current.snapshots ?? []).find((s) => s.id === snapId)
    if (!target) return NextResponse.json({ error: 'Snapshot not found.' }, { status: 404 })
    const next: CanvasWorkspaceState = {
      ...current,
      nodes: target.nodes,
      edges: target.edges,
      updatedAt: new Date().toISOString(),
    }
    await persistState(user.id, projectId, next)
    return NextResponse.json({ canvas: next })
  }

  const fresh = instantiateCanvasTemplate(projectId, parsed.data.templateKey)
  fresh.snapshots = current.snapshots ?? []
  await persistState(user.id, projectId, fresh)
  return NextResponse.json({ canvas: fresh })
}
