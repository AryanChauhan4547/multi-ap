import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { hasPlatformAccess } from '@/lib/access-control'
import { isTrustedSameOrigin, isTrustedSameOriginRead } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getPrisma } from '@/lib/prisma'
import { searchResearchSources } from '@/lib/research-search'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export interface WatchlistRecord {
  id: string
  topic: string
  cadence: 'manual' | 'daily' | 'weekly'
  authorized: true
  lastCheckedAt?: string
  latestCount?: number
  latestTopTitle?: string
  latestTopUrl?: string
  createdAt: string
}

const createOrCheckSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('create'),
    topic: z.string().trim().min(2).max(200),
    cadence: z.enum(['manual', 'daily', 'weekly']).default('manual'),
    authorized: z.literal(true),
  }),
  z.object({
    action: z.literal('check'),
    id: z.string().min(1).max(80),
  }),
])

function watchKey(userId: string) {
  return `research-watchlists:user:${userId}`
}

async function listWatchlists(userId: string): Promise<WatchlistRecord[]> {
  const row = await getPrisma().systemSetting.findUnique({ where: { key: watchKey(userId) }, select: { value: true } })
  return Array.isArray(row?.value) ? (row.value as unknown as WatchlistRecord[]) : []
}

async function saveWatchlists(userId: string, list: WatchlistRecord[]) {
  const trimmed = list.slice(0, 20)
  await getPrisma().systemSetting.upsert({
    where: { key: watchKey(userId) },
    create: { key: watchKey(userId), value: trimmed as unknown as object },
    update: { value: trimmed as unknown as object },
  })
}

export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOriginRead(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  return NextResponse.json({ watchlists: await listWatchlists(user.id) }, { headers: { 'cache-control': 'no-store' } })
}

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!hasPlatformAccess(user)) return NextResponse.json({ error: 'Platform access required.' }, { status: 402 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const body = await readBoundedJsonRequest(request, 4096)
  if (!body.ok) return NextResponse.json({ error: 'Invalid watchlist payload.' }, { status: 400 })
  const parsed = createOrCheckSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Explicit authorization and valid topic required.' }, { status: 400 })

  const existing = await listWatchlists(user.id)
  if (parsed.data.action === 'create') {
    const item: WatchlistRecord = {
      id: randomUUID(),
      topic: parsed.data.topic,
      cadence: parsed.data.cadence,
      authorized: true,
      createdAt: new Date().toISOString(),
    }
    const next = [item, ...existing]
    await saveWatchlists(user.id, next)
    return NextResponse.json({ watchlists: next })
  }

  const checkId = parsed.data.id
  const targetIdx = existing.findIndex((w) => w.id === checkId)
  if (targetIdx < 0) return NextResponse.json({ error: 'Watchlist not found.' }, { status: 404 })
  const target = existing[targetIdx]
  const results = await searchResearchSources(target.topic, AbortSignal.timeout(12_000))
  const updatedItem: WatchlistRecord = {
    ...target,
    lastCheckedAt: new Date().toISOString(),
    latestCount: results.length,
    latestTopTitle: results[0]?.title,
    latestTopUrl: results[0]?.url,
  }
  const next = [...existing]
  next[targetIdx] = updatedItem
  await saveWatchlists(user.id, next)
  return NextResponse.json({ watchlists: next, checked: updatedItem })
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  const id = new URL(request.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Watchlist ID required.' }, { status: 400 })
  const next = (await listWatchlists(user.id)).filter((w) => w.id !== id)
  await saveWatchlists(user.id, next)
  return NextResponse.json({ watchlists: next })
}
