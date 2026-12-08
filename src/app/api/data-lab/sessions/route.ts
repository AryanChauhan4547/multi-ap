import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin, isTrustedSameOriginRead } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { consumeRateLimit, isRateLimitAllowed } from '@/lib/rate-limit'
import { getPrisma } from '@/lib/prisma'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const saveSchema = z.object({
  fileName: z.string().trim().min(1).max(120),
  headers: z.array(z.string().max(120)).min(1).max(50),
  rows: z.array(z.record(z.string(), z.union([z.string(), z.number()]))).min(1).max(500),
  transforms: z.array(z.string().max(120)).max(20).optional(),
}).strict()

function keyFor(userId: string) {
  return `datalab:user:${userId}`
}

export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOriginRead(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  const row = await getPrisma().systemSetting.findUnique({ where: { key: keyFor(user.id) }, select: { value: true } })
  const sessions = Array.isArray(row?.value) ? row.value : []
  return NextResponse.json({ sessions }, { headers: { 'cache-control': 'no-store' } })
}

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  const rl = isRateLimitAllowed(await consumeRateLimit('data-lab-save', user.id, 30, 3600))
  if (rl === 'limited') return NextResponse.json({ error: 'Save limit reached.' }, { status: 429 })
  if (rl === 'unavailable') return NextResponse.json({ error: 'Rate limiting unavailable.' }, { status: 503 })

  const body = await readBoundedJsonRequest(request, 250_000)
  if (!body.ok) return NextResponse.json({ error: 'Dataset snapshot too large or invalid.' }, { status: 400 })
  const parsed = saveSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid dataset payload.' }, { status: 400 })

  const db = getPrisma()
  const existingRow = await db.systemSetting.findUnique({ where: { key: keyFor(user.id) }, select: { value: true } })
  const list = Array.isArray(existingRow?.value) ? (existingRow.value as Array<Record<string, unknown>>) : []
  const created = {
    id: randomUUID(),
    fileName: parsed.data.fileName,
    headers: parsed.data.headers,
    rows: parsed.data.rows,
    transforms: parsed.data.transforms ?? [],
    savedAt: new Date().toISOString(),
  }
  const updated = [created, ...list].slice(0, 10)
  await db.systemSetting.upsert({
    where: { key: keyFor(user.id) },
    create: { key: keyFor(user.id), value: updated as unknown as object },
    update: { value: updated as unknown as object },
  })
  return NextResponse.json({ sessions: updated, created })
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  const id = new URL(request.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Session ID required.' }, { status: 400 })

  const db = getPrisma()
  const existingRow = await db.systemSetting.findUnique({ where: { key: keyFor(user.id) }, select: { value: true } })
  const list = Array.isArray(existingRow?.value) ? (existingRow.value as Array<{ id: string }>) : []
  const updated = list.filter((s) => s.id !== id)
  await db.systemSetting.upsert({
    where: { key: keyFor(user.id) },
    create: { key: keyFor(user.id), value: updated as unknown as object },
    update: { value: updated as unknown as object },
  })
  return NextResponse.json({ sessions: updated })
}
