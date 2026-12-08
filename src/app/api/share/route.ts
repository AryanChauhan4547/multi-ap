import { randomBytes, randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin, isTrustedSameOriginRead } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getPrisma } from '@/lib/prisma'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export interface ShareRecord {
  id: string
  token: string
  userId: string
  kind: 'asset-gallery' | 'research-report'
  title: string
  license: string
  payload: Record<string, unknown>
  expiresAt: string
  createdAt: string
}

const createSchema = z.object({
  kind: z.enum(['asset-gallery', 'research-report']),
  title: z.string().trim().min(1).max(160),
  license: z.string().trim().max(120).default('Read-only share · Attribution required'),
  ttlHours: z.number().int().min(1).max(168).default(24),
  payload: z.record(z.string(), z.unknown()),
}).strict()

function userSharesKey(userId: string) {
  return `shares:user:${userId}`
}

function tokenKey(token: string) {
  return `share-token:${token}`
}

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get('token')
  const db = getPrisma()

  if (token) {
    if (!/^[A-Za-z0-9_-]{16,128}$/.test(token)) {
      return NextResponse.json({ error: 'Invalid share token.' }, { status: 400 })
    }
    const row = await db.systemSetting.findUnique({ where: { key: tokenKey(token) }, select: { value: true } })
    const item = (row?.value ?? null) as ShareRecord | null
    if (!item || new Date(item.expiresAt).getTime() <= Date.now()) {
      return NextResponse.json({ error: 'Share link expired or revoked.' }, { status: 404 })
    }
    return NextResponse.json({
      share: {
        kind: item.kind,
        title: item.title,
        license: item.license,
        payload: item.payload,
        expiresAt: item.expiresAt,
        createdAt: item.createdAt,
      },
    }, { headers: { 'cache-control': 'no-store' } })
  }

  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOriginRead(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const row = await db.systemSetting.findUnique({ where: { key: userSharesKey(user.id) }, select: { value: true } })
  const list = Array.isArray(row?.value) ? (row.value as unknown as ShareRecord[]) : []
  return NextResponse.json({ shares: list }, { headers: { 'cache-control': 'no-store' } })
}

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const body = await readBoundedJsonRequest(request, 200_000)
  if (!body.ok) return NextResponse.json({ error: 'Shared payload invalid or too large.' }, { status: 400 })
  const parsed = createSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid share link options.' }, { status: 400 })

  const token = randomBytes(20).toString('base64url')
  const now = Date.now()
  const record: ShareRecord = {
    id: randomUUID(),
    token,
    userId: user.id,
    kind: parsed.data.kind,
    title: parsed.data.title,
    license: parsed.data.license,
    payload: parsed.data.payload,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + parsed.data.ttlHours * 3600_000).toISOString(),
  }

  const db = getPrisma()
  const row = await db.systemSetting.findUnique({ where: { key: userSharesKey(user.id) }, select: { value: true } })
  const existing = Array.isArray(row?.value) ? (row.value as unknown as ShareRecord[]) : []
  const updated = [record, ...existing].slice(0, 20)
  await Promise.all([
    db.systemSetting.upsert({
      where: { key: userSharesKey(user.id) },
      create: { key: userSharesKey(user.id), value: updated as unknown as object },
      update: { value: updated as unknown as object },
    }),
    db.systemSetting.create({
      data: { key: tokenKey(token), value: record as unknown as object },
    }),
  ])

  return NextResponse.json({ shares: updated, created: record, sharePath: `/api/share?token=${encodeURIComponent(token)}` })
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  const token = new URL(request.url).searchParams.get('token')
  if (!token) return NextResponse.json({ error: 'Share token required.' }, { status: 400 })

  const db = getPrisma()
  const row = await db.systemSetting.findUnique({ where: { key: userSharesKey(user.id) }, select: { value: true } })
  const existing = Array.isArray(row?.value) ? (row.value as unknown as ShareRecord[]) : []
  const target = existing.find((s) => s.token === token)
  if (!target) return NextResponse.json({ error: 'Share link not found.' }, { status: 404 })

  const updated = existing.filter((s) => s.token !== token)
  await Promise.all([
    db.systemSetting.upsert({
      where: { key: userSharesKey(user.id) },
      create: { key: userSharesKey(user.id), value: updated as unknown as object },
      update: { value: updated as unknown as object },
    }),
    db.systemSetting.deleteMany({ where: { key: tokenKey(token) } }),
  ])
  return NextResponse.json({ shares: updated })
}
