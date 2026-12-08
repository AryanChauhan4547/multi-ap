import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin, isTrustedSameOriginRead } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getPrisma } from '@/lib/prisma'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const assetSchema = z.object({
  prompt: z.string().trim().min(1).max(2000),
  model: z.string().trim().min(1).max(120),
  dimensions: z.string().trim().min(1).max(40),
  url: z.string().min(10).max(4_000_000),
  folder: z.string().trim().max(60).optional(),
  tags: z.array(z.string().trim().max(30)).max(10).optional(),
  license: z.string().max(120).default('User generated · Verify model terms'),
}).strict()

function keyFor(userId: string) {
  return `image-assets:user:${userId}`
}

export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOriginRead(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  const row = await getPrisma().systemSetting.findUnique({ where: { key: keyFor(user.id) }, select: { value: true } })
  const assets = Array.isArray(row?.value) ? row.value : []
  return NextResponse.json({ assets }, { headers: { 'cache-control': 'no-store' } })
}

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const body = await readBoundedJsonRequest(request, 4_200_000)
  if (!body.ok) return NextResponse.json({ error: 'Asset payload too large or invalid.' }, { status: 400 })
  const parsed = assetSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid asset metadata.' }, { status: 400 })

  const db = getPrisma()
  const row = await db.systemSetting.findUnique({ where: { key: keyFor(user.id) }, select: { value: true } })
  const existing = Array.isArray(row?.value) ? (row.value as Array<Record<string, unknown>>) : []
  const created = {
    id: randomUUID(),
    ...parsed.data,
    createdAt: new Date().toISOString(),
  }
  const updated = [created, ...existing].slice(0, 12)
  await db.systemSetting.upsert({
    where: { key: keyFor(user.id) },
    create: { key: keyFor(user.id), value: updated as unknown as object },
    update: { value: updated as unknown as object },
  })
  return NextResponse.json({ assets: updated, created })
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const body = await readBoundedJsonRequest(request, 4096)
  if (!body.ok) return NextResponse.json({ error: 'Invalid update payload.' }, { status: 400 })
  const patchSchema = z.object({
    id: z.string().min(1).max(64),
    prompt: z.string().trim().min(1).max(2000).optional(),
    favorite: z.boolean().optional(),
  }).strict()
  const parsed = patchSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid asset update.' }, { status: 400 })

  const db = getPrisma()
  const row = await db.systemSetting.findUnique({ where: { key: keyFor(user.id) }, select: { value: true } })
  const existing = Array.isArray(row?.value) ? (row.value as Array<Record<string, unknown>>) : []
  const updated = existing.map((a) =>
    a.id === parsed.data.id
      ? {
          ...a,
          ...(parsed.data.prompt !== undefined ? { prompt: parsed.data.prompt } : {}),
          ...(parsed.data.favorite !== undefined ? { favorite: parsed.data.favorite } : {}),
        }
      : a,
  )
  await db.systemSetting.upsert({
    where: { key: keyFor(user.id) },
    create: { key: keyFor(user.id), value: updated as unknown as object },
    update: { value: updated as unknown as object },
  })
  return NextResponse.json({ assets: updated })
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  const id = new URL(request.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Asset ID required.' }, { status: 400 })

  const db = getPrisma()
  const row = await db.systemSetting.findUnique({ where: { key: keyFor(user.id) }, select: { value: true } })
  const existing = Array.isArray(row?.value) ? (row.value as Array<{ id: string }>) : []
  const updated = existing.filter((a) => a.id !== id)
  await db.systemSetting.upsert({
    where: { key: keyFor(user.id), },
    create: { key: keyFor(user.id), value: updated as unknown as object },
    update: { value: updated as unknown as object },
  })
  return NextResponse.json({ assets: updated })
}
