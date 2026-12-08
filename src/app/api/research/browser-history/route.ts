import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin, isTrustedSameOriginRead } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getPrisma } from '@/lib/prisma'
import type { BrowserHistoryEntry } from '@/lib/browser-session-manager'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_HISTORY_ENTRIES = 60

const httpUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(2048)
  .refine((val) => {
    try {
      const parsed = new URL(val)
      return parsed.protocol === 'http:' || parsed.protocol === 'https:'
    } catch {
      return false
    }
  }, 'Valid http(s) URL required.')

const recordSchema = z.object({
  url: httpUrlSchema,
  title: z.string().trim().min(1).max(300),
  visitedAt: z.string().datetime().optional(),
}).strict()

const patchSchema = z.object({
  originalUrl: httpUrlSchema,
  title: z.string().trim().min(1).max(300),
  url: httpUrlSchema,
}).strict()

function historyKey(userId: string) {
  return `research-browser-history:user:${userId}`
}

async function listHistory(userId: string): Promise<BrowserHistoryEntry[]> {
  const row = await getPrisma().systemSetting.findUnique({
    where: { key: historyKey(userId) },
    select: { value: true },
  })
  return Array.isArray(row?.value) ? (row.value as unknown as BrowserHistoryEntry[]) : []
}

async function saveHistory(userId: string, entries: BrowserHistoryEntry[]): Promise<BrowserHistoryEntry[]> {
  const trimmed = entries.slice(0, MAX_HISTORY_ENTRIES)
  await getPrisma().systemSetting.upsert({
    where: { key: historyKey(userId) },
    create: { key: historyKey(userId), value: trimmed as unknown as object },
    update: { value: trimmed as unknown as object },
  })
  return trimmed
}

export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOriginRead(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  return NextResponse.json({ history: await listHistory(user.id) }, { headers: { 'cache-control': 'no-store' } })
}

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const body = await readBoundedJsonRequest(request, 8192)
  if (!body.ok) return NextResponse.json({ error: 'Invalid browser history payload.' }, { status: 400 })

  const parsed = recordSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Valid URL and title required.' }, { status: 400 })

  const existing = await listHistory(user.id)
  const entry: BrowserHistoryEntry = {
    url: parsed.data.url,
    title: parsed.data.title,
    visitedAt: parsed.data.visitedAt ?? new Date().toISOString(),
  }
  const next = await saveHistory(user.id, [entry, ...existing.filter((item) => item.url !== entry.url)])
  return NextResponse.json({ history: next })
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const body = await readBoundedJsonRequest(request, 8192)
  if (!body.ok) return NextResponse.json({ error: 'Invalid browser history update.' }, { status: 400 })

  const parsed = patchSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Valid title and http(s) URL required.' }, { status: 400 })

  const existing = await listHistory(user.id)
  const targetIdx = existing.findIndex((item) => item.url === parsed.data.originalUrl)

  const updatedEntry: BrowserHistoryEntry = targetIdx >= 0
    ? {
        ...existing[targetIdx],
        title: parsed.data.title,
        url: parsed.data.url,
      }
    : {
        title: parsed.data.title,
        url: parsed.data.url,
        visitedAt: new Date().toISOString(),
      }

  const next = targetIdx >= 0
    ? existing
        .map((item, idx) => (idx === targetIdx ? updatedEntry : item))
        .filter((item, idx) => idx === targetIdx || item.url !== parsed.data.url)
    : [updatedEntry, ...existing.filter((item) => item.url !== parsed.data.url)]

  const saved = await saveHistory(user.id, next)
  return NextResponse.json({ history: saved })
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const { searchParams } = new URL(request.url)
  if (searchParams.get('clear') === '1') {
    const saved = await saveHistory(user.id, [])
    return NextResponse.json({ history: saved })
  }

  const url = searchParams.get('url')
  if (!url) return NextResponse.json({ error: 'History entry URL required.' }, { status: 400 })

  const existing = await listHistory(user.id)
  const next = await saveHistory(user.id, existing.filter((item) => item.url !== url))
  return NextResponse.json({ history: next })
}
