import { randomBytes } from 'node:crypto'
import { after, NextResponse } from 'next/server'
import { hash } from 'bcryptjs'
import { z } from 'zod'
import { getPrisma } from '@/lib/prisma'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { consumeRateLimit, getClientAddress } from '@/lib/rate-limit'
import { isEmailDeliveryConfigured, sendVerificationEmail } from '@/lib/email'
import { hashOneTimeToken } from '@/lib/tokens'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { cleanupFailedRegistration } from '@/lib/registration-cleanup'
import { getPlatformConfig } from '@/lib/platform-config'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const registrationSchema = z.object({
  name: z.string().trim().min(1).max(80),
  email: z.string().trim().email().max(254),
  password: z.string().min(12).max(72).refine((value) => Buffer.byteLength(value, 'utf8') <= 72),
}).strict()
const MAX_BODY_BYTES = 4096

const genericResponse = () => NextResponse.json({
  message: 'If registration can be completed, an email with verification instructions will be sent.',
})

export async function POST(request: Request) {
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  if (!process.env.DATABASE_URL || !(process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET) || process.env.AUTH_TRUST_HOST !== 'true' || !isEmailDeliveryConfigured()) {
    return NextResponse.json({ error: 'Registration is not configured on this server.' }, { status: 503 })
  }

  const platformConfig = await getPlatformConfig()
  if (platformConfig.maintenanceMode) {
    return NextResponse.json(
      {
        error:
          platformConfig.maintenanceMessage.trim() ||
          'Platform maintenance is in progress. New registrations are temporarily paused.',
      },
      { status: 503 },
    )
  }
  if (!platformConfig.allowNewRegistrations) {
    return NextResponse.json(
      { error: 'New account registrations are currently closed.' },
      { status: 403 },
    )
  }

  const address = getClientAddress(request.headers)
  if (address) {
    const rl = (await consumeRateLimit('register-ip', address, 5, 3600)) as { status: string } | boolean
    if ((typeof rl === 'boolean' ? !rl : rl.status !== 'ok')) {
      return NextResponse.json({ error: (typeof rl === 'boolean' ? !rl : rl.status === 'limited') ? 'Too many attempts. Try again later.' : 'Registration is temporarily unavailable.' }, { status: (typeof rl === 'boolean' ? !rl : rl.status === 'limited') ? 429 : 503 })
    }
  }

  const input = await readBoundedJsonRequest(request, MAX_BODY_BYTES)
  if (!input.ok) return NextResponse.json({ error: input.reason === 'too_large' ? 'Request is too large.' : 'Invalid request.' }, { status: input.reason === 'too_large' ? 413 : 400 })
  const parsed = registrationSchema.safeParse(input.value)
  if (!parsed.success) return NextResponse.json({ error: 'Enter a valid name, email, and password of at least 12 characters.' }, { status: 400 })

  const email = parsed.data.email.toLowerCase()
  const emailRl = (await consumeRateLimit('register-email', email, 3, 3600)) as { status: string } | boolean
  if ((typeof emailRl === 'boolean' ? !emailRl : emailRl.status !== 'ok')) {
    return NextResponse.json({ error: (typeof emailRl === 'boolean' ? !emailRl : emailRl.status === 'limited') ? 'Too many attempts. Try again later.' : 'Registration is temporarily unavailable.' }, { status: (typeof emailRl === 'boolean' ? !emailRl : emailRl.status === 'limited') ? 429 : 503 })
  }

  // Match the expensive password-hashing work for existing and new addresses.
  const passwordHash = await hash(parsed.data.password, 12)
  const db = getPrisma()
  const existing = await db.user.findUnique({ where: { email }, select: { id: true, emailVerified: true } })
  if (existing) {
    if (!existing.emailVerified) {
      const rawToken = randomBytes(32).toString('base64url')
      const storedToken = hashOneTimeToken(rawToken)
      const shouldSendVerification = await db.$transaction(async (tx) => {
        // Serialize verification-link rotation with token consumption and any
        // concurrent registration retry for this account.
        await tx.$queryRaw`SELECT id FROM users WHERE id = ${existing.id} FOR UPDATE`
        const current = await tx.user.findUnique({ where: { id: existing.id }, select: { emailVerified: true } })
        if (!current || current.emailVerified) return false
        await tx.verificationToken.deleteMany({ where: { identifier: email } })
        await tx.verificationToken.create({
          data: { identifier: email, token: storedToken, pendingPasswordHash: passwordHash, expires: new Date(Date.now() + 60 * 60 * 1000) },
        })
        return true
      })
      if (shouldSendVerification) {
        after(async () => {
          try {
            await sendVerificationEmail(email, rawToken)
          } catch {
            await db.verificationToken.deleteMany({ where: { identifier: email, token: storedToken } })
          }
        })
      }
    }
    return genericResponse()
  }

  const rawToken = randomBytes(32).toString('base64url')
  const storedToken = hashOneTimeToken(rawToken)
  let userId: string
  try {
    const created = await db.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { name: parsed.data.name, email, role: 'USER' },
        select: { id: true },
      })
      await tx.verificationToken.create({
        data: {
          identifier: email,
          token: storedToken,
          pendingPasswordHash: passwordHash,
          expires: new Date(Date.now() + 60 * 60 * 1000),
        },
      })
      return user
    })
    userId = created.id
  } catch {
    // Keep registration responses indistinguishable for duplicate and racing email attempts.
    return genericResponse()
  }

  after(async () => {
    try {
      await sendVerificationEmail(email, rawToken)
    } catch {
      await cleanupFailedRegistration(db, userId, email, storedToken)
    }
  })

  return genericResponse()
}
