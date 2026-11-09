import { randomBytes } from 'node:crypto'
import { after, NextResponse } from 'next/server'
import { z } from 'zod'
import { getPrisma } from '@/lib/prisma'
import { getClientAddress, consumeRateLimit } from '@/lib/rate-limit'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { isEmailDeliveryConfigured, sendPasswordResetEmail } from '@/lib/email'
import { hashOneTimeToken } from '@/lib/tokens'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const schema = z.object({ email: z.string().trim().email().max(254) }).strict()
const genericResponse = () => NextResponse.json({
  message: 'If an eligible account exists, password reset instructions will be sent.',
})

export async function POST(request: Request) {
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  if (!process.env.DATABASE_URL || !(process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET) || process.env.AUTH_TRUST_HOST !== 'true' || !isEmailDeliveryConfigured()) {
    return NextResponse.json({ error: 'Password recovery is not configured on this server.' }, { status: 503 })
  }

  const address = getClientAddress(request.headers)
  if (address && !(await consumeRateLimit('password-reset-ip', address, 5, 3600))) {
    return NextResponse.json({ error: 'Too many attempts. Try again later.' }, { status: 429 })
  }

  const payload = await readBoundedJsonRequest(request, 2048)
  if (!payload.ok) return NextResponse.json({ error: 'Invalid request.' }, { status: payload.reason === 'too_large' ? 413 : 400 })
  const parsed = schema.safeParse(payload.value)
  if (!parsed.success) return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 })

  const email = parsed.data.email.toLowerCase()
  if (!(await consumeRateLimit('password-reset-email', email, 4, 3600))) {
    return NextResponse.json({ error: 'Too many attempts. Try again later.' }, { status: 429 })
  }

  const db = getPrisma()
  try {
    const user = await db.user.findUnique({
      where: { email },
      select: { id: true, emailVerified: true, isActive: true, passwordHash: true },
    })
    if (!user?.emailVerified || !user.isActive || !user.passwordHash) return genericResponse()

    const rawToken = randomBytes(32).toString('base64url')
    const tokenHash = hashOneTimeToken(rawToken)
    await db.$transaction(async (tx) => {
      // Serialize concurrent reset requests for this account so only the
      // latest issued token remains valid after both transactions commit.
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.id} FOR UPDATE`
      await tx.passwordResetToken.deleteMany({ where: { userId: user.id } })
      await tx.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt: new Date(Date.now() + 30 * 60 * 1000),
        },
      })
    })
    after(async () => {
      try {
        await sendPasswordResetEmail(email, rawToken)
      } catch {
        await db.passwordResetToken.deleteMany({ where: { userId: user.id, tokenHash } })
      }
    })
  } catch {
    // Keep the public response independent of whether an account exists.
  }
  return genericResponse()
}
