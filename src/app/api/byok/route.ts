import { createCipheriv, createHash, randomBytes } from 'node:crypto'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getPrisma } from '@/lib/prisma'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const saveSchema = z.object({
  provider: z.enum(['openai', 'anthropic', 'gemini', 'deepseek', 'groq']),
  apiKey: z.string().trim().min(10).max(256),
}).strict()

function encryptSecret(plaintext: string): string {
  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET ?? ''
  if (secret.length < 32) throw new Error('Encryption secret unavailable.')
  const key = createHash('sha256').update(secret).digest()
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return `${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`
}

interface StoredByokEntry {
  provider: string
  maskedKey: string
  encryptedKey: string
  updatedAt: string
}

function keyFor(userId: string) {
  return `byok:user:${userId}`
}

export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  const row = await getPrisma().systemSetting.findUnique({ where: { key: keyFor(user.id) }, select: { value: true } })
  const list = Array.isArray(row?.value) ? (row.value as unknown as StoredByokEntry[]) : []
  // Never return encryptedKey or raw secrets to the browser
  return NextResponse.json({
    connections: list.map(({ provider, maskedKey, updatedAt }) => ({ provider, maskedKey, updatedAt })),
  })
}

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const body = await readBoundedJsonRequest(request, 2048)
  if (!body.ok) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  const parsed = saveSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Provide a valid provider and API key.' }, { status: 400 })

  const db = getPrisma()
  const row = await db.systemSetting.findUnique({ where: { key: keyFor(user.id) }, select: { value: true } })
  const list = Array.isArray(row?.value) ? (row.value as unknown as StoredByokEntry[]) : []
  const maskedKey = `${parsed.data.apiKey.slice(0, 4)}…${parsed.data.apiKey.slice(-4)}`
  const entry: StoredByokEntry = {
    provider: parsed.data.provider,
    maskedKey,
    encryptedKey: encryptSecret(parsed.data.apiKey),
    updatedAt: new Date().toISOString(),
  }
  const updated = [entry, ...list.filter((c) => c.provider !== parsed.data.provider)]

  await db.systemSetting.upsert({
    where: { key: keyFor(user.id) },
    create: { key: keyFor(user.id), value: updated as unknown as object },
    update: { value: updated as unknown as object },
  })
  return NextResponse.json({
    connections: updated.map(({ provider, maskedKey: m, updatedAt }) => ({ provider, maskedKey: m, updatedAt })),
  })
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const provider = new URL(request.url).searchParams.get('provider')
  if (!provider) return NextResponse.json({ error: 'Provider required.' }, { status: 400 })

  const db = getPrisma()
  const row = await db.systemSetting.findUnique({ where: { key: keyFor(user.id) }, select: { value: true } })
  const list = Array.isArray(row?.value) ? (row.value as unknown as StoredByokEntry[]) : []
  const updated = list.filter((c) => c.provider !== provider)

  await db.systemSetting.upsert({
    where: { key: keyFor(user.id) },
    create: { key: keyFor(user.id), value: updated as unknown as object },
    update: { value: updated as unknown as object },
  })
  return NextResponse.json({
    connections: updated.map(({ provider: p, maskedKey, updatedAt }) => ({ provider: p, maskedKey, updatedAt })),
  })
}
