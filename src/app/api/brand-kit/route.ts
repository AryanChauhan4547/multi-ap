import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin, isTrustedSameOriginRead } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getPrisma } from '@/lib/prisma'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const brandKitSchema = z.object({
  brandName: z.string().trim().min(1).max(80),
  tagline: z.string().trim().max(160).default(''),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#38BDF8'),
  secondaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#0F172A'),
  tone: z.enum(['editorial', 'technical', 'minimal', 'playful']).default('editorial'),
}).strict()

function keyFor(userId: string) {
  return `brand-kit:user:${userId}`
}

export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOriginRead(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  const row = await getPrisma().systemSetting.findUnique({ where: { key: keyFor(user.id) }, select: { value: true } })
  return NextResponse.json({ brandKit: row?.value ?? null }, { headers: { 'cache-control': 'no-store' } })
}

export async function PUT(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const body = await readBoundedJsonRequest(request, 4096)
  if (!body.ok) return NextResponse.json({ error: 'Invalid brand kit payload.' }, { status: 400 })
  const parsed = brandKitSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Provide valid brand name, hex colors, and tone.' }, { status: 400 })

  await getPrisma().systemSetting.upsert({
    where: { key: keyFor(user.id) },
    create: { key: keyFor(user.id), value: parsed.data as unknown as object },
    update: { value: parsed.data as unknown as object },
  })
  return NextResponse.json({ brandKit: parsed.data })
}
