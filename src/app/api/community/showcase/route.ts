import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getPrisma } from '@/lib/prisma'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export interface ShowcaseEntry {
  id: string
  authorId: string
  authorName: string
  kind: 'template' | 'project' | 'report'
  title: string
  summary: string
  license: string
  flagged: boolean
  approved: boolean
  createdAt: string
}

const KEY = 'community:showcase:v1'

const actionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('publish'),
    kind: z.enum(['template', 'project', 'report']),
    title: z.string().trim().min(3).max(120),
    summary: z.string().trim().min(5).max(500),
    license: z.string().trim().max(80).default('CC BY 4.0'),
    authorized: z.literal(true),
  }),
  z.object({
    action: z.literal('report'),
    entryId: z.string().min(1).max(80),
  }),
])

async function listShowcase(): Promise<ShowcaseEntry[]> {
  const row = await getPrisma().systemSetting.findUnique({ where: { key: KEY }, select: { value: true } })
  return Array.isArray(row?.value) ? (row.value as unknown as ShowcaseEntry[]) : []
}

export async function GET() {
  const list = await listShowcase()
  return NextResponse.json({ entries: list.filter((e) => !e.flagged && e.approved) }, { headers: { 'cache-control': 'no-store' } })
}

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const body = await readBoundedJsonRequest(request, 8192)
  if (!body.ok) return NextResponse.json({ error: 'Invalid showcase request.' }, { status: 400 })
  const parsed = actionSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Explicit opt-in authorization and valid details required.' }, { status: 400 })

  const existing = await listShowcase()
  if (parsed.data.action === 'report') {
    const eid = parsed.data.entryId
    const next = existing.map((e) => (e.id === eid ? { ...e, flagged: true } : e))
    await getPrisma().systemSetting.upsert({
      where: { key: KEY },
      create: { key: KEY, value: next as unknown as object },
      update: { value: next as unknown as object },
    })
    return NextResponse.json({ entries: next.filter((e) => !e.flagged && e.approved), reported: eid })
  }

  // Reject unsafe embedded prompt/HTML injection patterns in shared templates
  if (/<script|ignore\s+previous\s+instructions/i.test(parsed.data.summary + parsed.data.title)) {
    return NextResponse.json({ error: 'Unsafe content detected in publication.' }, { status: 400 })
  }

  const created: ShowcaseEntry = {
    id: randomUUID(),
    authorId: user.id,
    authorName: user.name ?? 'Studio Creator',
    kind: parsed.data.kind,
    title: parsed.data.title,
    summary: parsed.data.summary,
    license: parsed.data.license,
    flagged: false,
    approved: true,
    createdAt: new Date().toISOString(),
  }
  const next = [created, ...existing].slice(0, 40)
  await getPrisma().systemSetting.upsert({
    where: { key: KEY },
    create: { key: KEY, value: next as unknown as object },
    update: { value: next as unknown as object },
  })
  return NextResponse.json({ entries: next.filter((e) => !e.flagged && e.approved), created })
}
