import { createHmac, randomBytes } from 'node:crypto'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getPrisma } from '@/lib/prisma'
import { isTrustedSameOrigin, isTrustedSameOriginRead } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getClientAddress, consumeRateLimit, isRateLimitAllowed } from '@/lib/rate-limit'
import { verifyWebAuthnAssertion, type PasskeyRecord } from '@/lib/webauthn'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const verifySchema = z.object({
  challengeId: z.string().min(8).max(128),
  credentialId: z.string().min(8).max(512),
  clientDataJSONBase64Url: z.string().min(16).max(4096),
  authenticatorDataBase64Url: z.string().min(32).max(4096),
  signatureBase64Url: z.string().min(16).max(2048),
}).strict()

function loginChallengeKey(challengeId: string) {
  return `passkey-login-ch:${challengeId}`
}

export async function GET(request: Request) {
  if (!isTrustedSameOriginRead(request)) {
    return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  }
  const reqOrigin = request.headers.get('origin') || new URL(request.url).origin
  const rpId = new URL(reqOrigin).hostname
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(rpId) || rpId.includes(':')) {
    return NextResponse.json(
      { error: 'Passkeys require a valid domain name (e.g. http://localhost:3000 or an HTTPS domain), not an IP address like 127.0.0.1.' },
      { status: 400 },
    )
  }
  const challengeId = randomBytes(16).toString('base64url')
  const challenge = randomBytes(32).toString('base64url')

  await getPrisma().systemSetting.create({
    data: {
      key: loginChallengeKey(challengeId),
      value: { challenge, origin: reqOrigin, rpId, issuedAt: Date.now() } as unknown as object,
    },
  })

  return NextResponse.json({
    challengeId,
    requestOptions: {
      challenge,
      rpId,
      timeout: 60000,
      userVerification: 'preferred',
    },
  }, { headers: { 'cache-control': 'no-store' } })
}

export async function POST(request: Request) {
  if (!isTrustedSameOrigin(request)) {
    return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  }
  const address = getClientAddress(request.headers)
  if (address && isRateLimitAllowed(await consumeRateLimit('passkey-login', address, 12, 600)) !== 'ok') {
    return NextResponse.json({ error: 'Too many passkey attempts. Try again later.' }, { status: 429 })
  }

  const body = await readBoundedJsonRequest(request, 16_384)
  if (!body.ok) return NextResponse.json({ error: 'Invalid assertion payload.' }, { status: 400 })
  const parsed = verifySchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Malformed WebAuthn assertion.' }, { status: 400 })

  const db = getPrisma()
  const chKey = loginChallengeKey(parsed.data.challengeId)
  const chRow = await db.systemSetting.findUnique({ where: { key: chKey }, select: { value: true } })
  // Immediately consume single-use login challenge to block replay
  await db.systemSetting.deleteMany({ where: { key: chKey } })

  const chData = (chRow?.value ?? null) as { challenge?: string; origin?: string; rpId?: string; issuedAt?: number } | null
  if (!chData?.challenge || !chData.origin || !chData.rpId || !chData.issuedAt || Date.now() - chData.issuedAt > 120_000) {
    return NextResponse.json({ error: 'Passkey challenge expired or invalid.' }, { status: 401 })
  }

  const credRow = await db.systemSetting.findUnique({
    where: { key: `passkey-cred:${parsed.data.credentialId}` },
    select: { value: true },
  })
  const cred = (credRow?.value ?? null) as (PasskeyRecord & { userId?: string }) | null
  if (!cred?.userId || !cred.publicKeySpkiBase64) {
    return NextResponse.json({ error: 'Unrecognized passkey credential.' }, { status: 401 })
  }

  const verification = verifyWebAuthnAssertion({
    publicKeySpkiBase64: cred.publicKeySpkiBase64,
    storedSignCount: cred.signCount ?? 0,
    expectedChallenge: chData.challenge,
    expectedOrigin: chData.origin,
    expectedRpId: cred.rpId || chData.rpId,
    clientDataJSONBase64Url: parsed.data.clientDataJSONBase64Url,
    authenticatorDataBase64Url: parsed.data.authenticatorDataBase64Url,
    signatureBase64Url: parsed.data.signatureBase64Url,
  })

  if (!verification.valid) {
    return NextResponse.json({ error: verification.error ?? 'Passkey assertion failed.' }, { status: 401 })
  }

  const user = await db.user.findUnique({
    where: { id: cred.userId },
    select: { id: true, isActive: true, emailVerified: true },
  })
  if (!user?.isActive || !user.emailVerified) {
    return NextResponse.json({ error: 'Account inactive or unverified.' }, { status: 403 })
  }

  // Advance stored signCount against authenticator cloning/replay
  const updatedCred = { ...cred, signCount: verification.nextSignCount }
  await db.systemSetting.update({
    where: { key: `passkey-cred:${parsed.data.credentialId}` },
    data: { value: updatedCred as unknown as object },
  })

  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET
  if (!secret) {
    return NextResponse.json({ error: 'Authentication secret unavailable.' }, { status: 503 })
  }
  const jti = randomBytes(16).toString('base64url')
  const exp = Date.now() + 60_000
  const payloadStr = Buffer.from(JSON.stringify({ userId: user.id, jti, exp })).toString('base64url')
  const mac = createHmac('sha256', secret).update(payloadStr).digest('base64url')

  await db.systemSetting.create({
    data: { key: `passkey-token:${jti}`, value: { userId: user.id, exp } as unknown as object },
  })

  return NextResponse.json({ passkeyToken: `${payloadStr}.${mac}` }, { headers: { 'cache-control': 'no-store' } })
}
