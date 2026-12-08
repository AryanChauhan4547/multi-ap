import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin, isTrustedSameOriginRead } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getPrisma } from '@/lib/prisma'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export interface ResearchSnapshotRecord {
  id: string
  topic: string
  mode: 'research' | 'search'
  depth: string
  sourcesCount: number
  sources: Array<{ id: number; title: string; url: string; origin: string; publishedAt?: string; license?: string; text: string }>
  finalReport: string
  modelLabel: string
  createdAt: string
}

const createSchema = z.object({
  topic: z.string().trim().min(1).max(500),
  mode: z.enum(['research', 'search']).default('research'),
  depth: z.string().max(40).default('standard'),
  sources: z.array(z.object({
    id: z.number(),
    title: z.string(),
    url: z.string(),
    origin: z.string(),
    publishedAt: z.string().optional(),
    license: z.string().optional(),
    text: z.string().max(2000),
  })).max(40),
  finalReport: z.string().max(40_000).default(''),
  modelLabel: z.string().max(120).default('qwen3.5:4b / open connectors'),
}).strict()

function keyFor(userId: string) {
  return `research-snapshots:user:${userId}`
}

async function listSnapshots(userId: string): Promise<ResearchSnapshotRecord[]> {
  const row = await getPrisma().systemSetting.findUnique({ where: { key: keyFor(userId) }, select: { value: true } })
  return Array.isArray(row?.value) ? (row.value as unknown as ResearchSnapshotRecord[]) : []
}

export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOriginRead(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  return NextResponse.json({ snapshots: await listSnapshots(user.id) }, { headers: { 'cache-control': 'no-store' } })
}

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const body = await readBoundedJsonRequest(request, 250_000)
  if (!body.ok) return NextResponse.json({ error: 'Snapshot payload too large or invalid.' }, { status: 400 })
  const parsed = createSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid research snapshot payload.' }, { status: 400 })

  const existing = await listSnapshots(user.id)
  const record: ResearchSnapshotRecord = {
    id: randomUUID(),
    topic: parsed.data.topic,
    mode: parsed.data.mode,
    depth: parsed.data.depth,
    sourcesCount: parsed.data.sources.length,
    sources: parsed.data.sources,
    finalReport: parsed.data.finalReport,
    modelLabel: parsed.data.modelLabel,
    createdAt: new Date().toISOString(),
  }
  const updated = [record, ...existing].slice(0, 15)
  await getPrisma().systemSetting.upsert({
    where: { key: keyFor(user.id) },
    create: { key: keyFor(user.id), value: updated as unknown as object },
    update: { value: updated as unknown as object },
  })
  return NextResponse.json({ snapshots: updated, created: record })
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  const id = new URL(request.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Snapshot ID required.' }, { status: 400 })
  const updated = (await listSnapshots(user.id)).filter((s) => s.id !== id)
  await getPrisma().systemSetting.upsert({
    where: { key: keyFor(user.id) },
    create: { key: keyFor(user.id), value: updated as unknown as object },
    update: { value: updated as unknown as object },
  })
  return NextResponse.json({ snapshots: updated })
}
