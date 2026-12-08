import { randomBytes, randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { Prisma } from '@/generated/prisma/client'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin, isTrustedSameOriginRead } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getPrisma } from '@/lib/prisma'
import { credLookupKey, extractSpkiFromAttestation, type PasskeyRecord } from '@/lib/webauthn'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const registerSchema = z.object({
  credentialId: z.string().min(8).max(512),
  clientDataJSONBase64Url: z.string().min(16).max(4096),
  attestationObjectBase64Url: z.string().min(32).max(16384).optional(),
  label: z.string().trim().min(1).max(60).default('Device Passkey'),
}).strict()

function keyFor(userId: string) {
  return `passkeys:user:${userId}`
}

function challengeKeyFor(userId: string) {
  return `passkey-challenge:user:${userId}`
}

async function listPasskeys(userId: string): Promise<PasskeyRecord[]> {
  const row = await getPrisma().systemSetting.findUnique({ where: { key: keyFor(userId) }, select: { value: true } })
  return Array.isArray(row?.value) ? (row.value as unknown as PasskeyRecord[]) : []
}

export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOriginRead(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const challenge = randomBytes(32).toString('base64url')
  const reqOrigin = request.headers.get('origin') || new URL(request.url).origin
  const rpId = new URL(reqOrigin).hostname
  const isIpAddress = /^\d{1,3}(?:\.\d{1,3}){3}$/.test(rpId) || rpId.includes(':')

  if (isIpAddress) {
    return NextResponse.json({
      passkeys: (await listPasskeys(user.id)).map((p) => ({
        id: p.id,
        credentialId: p.credentialId,
        label: p.label,
        origin: p.origin,
        createdAt: p.createdAt,
        hasPublicKey: Boolean(p.publicKeySpkiBase64),
      })),
      creationOptions: null,
      domainError: 'Passkeys require a valid domain name (e.g. http://localhost:3000 or an HTTPS domain), not an IP address like 127.0.0.1.',
    }, { headers: { 'cache-control': 'no-store' } })
  }

  await getPrisma().systemSetting.upsert({
    where: { key: challengeKeyFor(user.id) },
    create: { key: challengeKeyFor(user.id), value: { challenge, origin: reqOrigin, rpId, issuedAt: Date.now() } as unknown as object },
    update: { value: { challenge, origin: reqOrigin, rpId, issuedAt: Date.now() } as unknown as object },
  })

  return NextResponse.json({
    passkeys: (await listPasskeys(user.id)).map((p) => ({
      id: p.id,
      credentialId: p.credentialId,
      label: p.label,
      origin: p.origin,
      createdAt: p.createdAt,
      hasPublicKey: Boolean(p.publicKeySpkiBase64),
    })),
    creationOptions: {
      challenge,
      rp: { name: 'OMNI AI Studio', id: rpId },
      user: { id: Buffer.from(user.id).toString('base64url'), name: user.email ?? user.id, displayName: user.name ?? user.email ?? 'User' },
      pubKeyCredParams: [{ alg: -7, type: 'public-key' }, { alg: -257, type: 'public-key' }],
      timeout: 60000,
    },
  }, { headers: { 'cache-control': 'no-store' } })
}

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const body = await readBoundedJsonRequest(request, 24_000)
  if (!body.ok) return NextResponse.json({ error: 'Invalid passkey payload.' }, { status: 400 })
  const parsed = registerSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid WebAuthn credential structure.' }, { status: 400 })

  const db = getPrisma()
  const chRow = await db.systemSetting.findUnique({ where: { key: challengeKeyFor(user.id) }, select: { value: true } })
  const chData = (chRow?.value ?? null) as { challenge?: string; origin?: string; rpId?: string; issuedAt?: number } | null
  if (!chData?.challenge || !chData.origin || !chData.rpId || !chData.issuedAt || Date.now() - chData.issuedAt > 300_000) {
    return NextResponse.json({ error: 'WebAuthn registration challenge expired. Refresh and try again.' }, { status: 400 })
  }

  let clientData: { type?: string; challenge?: string; origin?: string }
  try {
    clientData = JSON.parse(Buffer.from(parsed.data.clientDataJSONBase64Url, 'base64url').toString('utf8'))
  } catch {
    return NextResponse.json({ error: 'Invalid WebAuthn clientDataJSON.' }, { status: 400 })
  }

  if (clientData.type !== 'webauthn.create' || clientData.challenge !== chData.challenge || clientData.origin !== chData.origin) {
    return NextResponse.json({ error: 'WebAuthn origin or challenge verification failed.' }, { status: 403 })
  }

  let publicKeySpkiBase64: string | undefined
  let signCount = 0
  if (parsed.data.attestationObjectBase64Url) {
    try {
      const extracted = extractSpkiFromAttestation(parsed.data.attestationObjectBase64Url, chData.rpId)
      publicKeySpkiBase64 = extracted.publicKeySpkiBase64
      signCount = extracted.signCount
    } catch (err) {
      return NextResponse.json({ error: err instanceof Error ? err.message : 'Invalid attestation object.' }, { status: 400 })
    }
  }

  const record: PasskeyRecord = {
    id: randomUUID(),
    credentialId: parsed.data.credentialId,
    label: parsed.data.label,
    origin: chData.origin,
    rpId: chData.rpId,
    publicKeySpkiBase64,
    signCount,
    createdAt: new Date().toISOString(),
  }

  try {
    const updated = await db.$transaction(async (tx) => {
      const consumed = await tx.systemSetting.deleteMany({ where: { key: challengeKeyFor(user.id) } })
      if (consumed.count === 0) throw new Error('CHALLENGE_CONSUMED')

      const existingLookup = await tx.systemSetting.findUnique({
        where: { key: credLookupKey(record.credentialId) },
        select: { value: true },
      })
      if (existingLookup) throw new Error('CREDENTIAL_EXISTS')

      const row = await tx.systemSetting.findUnique({ where: { key: keyFor(user.id) }, select: { value: true } })
      const current = Array.isArray(row?.value) ? (row.value as unknown as PasskeyRecord[]) : []
      if (current.some((p) => p.credentialId === record.credentialId)) throw new Error('CREDENTIAL_EXISTS')

      const nextList = [record, ...current].slice(0, 10)
      await tx.systemSetting.upsert({
        where: { key: keyFor(user.id) },
        create: { key: keyFor(user.id), value: nextList as unknown as object },
        update: { value: nextList as unknown as object },
      })
      await tx.systemSetting.create({
        data: { key: credLookupKey(record.credentialId), value: { ...record, userId: user.id } as unknown as object },
      })
      return nextList
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })

    return NextResponse.json({ passkeys: updated, created: record })
  } catch (err) {
    if (err instanceof Error && err.message === 'CHALLENGE_CONSUMED') {
      return NextResponse.json({ error: 'WebAuthn registration challenge expired. Refresh and try again.' }, { status: 400 })
    }
    if (err instanceof Error && err.message === 'CREDENTIAL_EXISTS') {
      return NextResponse.json({ error: 'This passkey credential is already registered.' }, { status: 409 })
    }
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return NextResponse.json({ error: 'This passkey credential is already registered.' }, { status: 409 })
    }
    return NextResponse.json({ error: 'Could not register passkey.' }, { status: 503 })
  }
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  const id = new URL(request.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Passkey ID required.' }, { status: 400 })
  const db = getPrisma()
  try {
    const updated = await db.$transaction(async (tx) => {
      const row = await tx.systemSetting.findUnique({ where: { key: keyFor(user.id) }, select: { value: true } })
      const existing = Array.isArray(row?.value) ? (row.value as unknown as PasskeyRecord[]) : []
      const target = existing.find((p) => p.id === id)
      if (!target) throw new Error('PASSKEY_NOT_FOUND')

      const nextList = existing.filter((p) => p.id !== id)
      await tx.systemSetting.upsert({
        where: { key: keyFor(user.id) },
        create: { key: keyFor(user.id), value: nextList as unknown as object },
        update: { value: nextList as unknown as object },
      })
      const lookupRow = await tx.systemSetting.findUnique({
        where: { key: credLookupKey(target.credentialId) },
        select: { value: true },
      })
      const ownerId = (lookupRow?.value as { userId?: string } | null)?.userId
      if (ownerId === user.id) {
        await tx.systemSetting.deleteMany({ where: { key: credLookupKey(target.credentialId) } })
      }
      return nextList
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
    return NextResponse.json({ passkeys: updated })
  } catch (err) {
    if (err instanceof Error && err.message === 'PASSKEY_NOT_FOUND') {
      return NextResponse.json({ error: 'Passkey not found.' }, { status: 404 })
    }
    return NextResponse.json({ error: 'Could not delete passkey.' }, { status: 503 })
  }
}
