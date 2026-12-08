import { hash } from 'bcryptjs'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getPrisma } from '@/lib/prisma'
import { getClientAddress, consumeRateLimit } from '@/lib/rate-limit'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { hashOneTimeToken } from '@/lib/tokens'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const schema = z.object({
  email: z.string().trim().email().max(254),
  token: z.string().min(32).max(128),
  password: z.string().min(12).max(72).refine((value) => Buffer.byteLength(value, 'utf8') <= 72),
}).strict()

export async function POST(request: Request) {
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  if (!process.env.DATABASE_URL || !(process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET) || process.env.AUTH_TRUST_HOST !== 'true') {
    return NextResponse.json({ error: 'Password recovery is not configured.' }, { status: 503 })
  }

  const address = getClientAddress(request.headers)
  if (address) {
    const rl = (await consumeRateLimit('password-reset-complete-ip', address, 8, 3600)) as { status: string } | boolean
    if ((typeof rl === 'boolean' ? !rl : rl.status !== 'ok')) {
      return NextResponse.json({ error: (typeof rl === 'boolean' ? !rl : rl.status === 'limited') ? 'Too many attempts. Try again later.' : 'Password recovery is temporarily unavailable.' }, { status: (typeof rl === 'boolean' ? !rl : rl.status === 'limited') ? 429 : 503 })
    }
  }

  const payload = await readBoundedJsonRequest(request, 4096)
  if (!payload.ok) return NextResponse.json({ error: 'Invalid reset request.' }, { status: payload.reason === 'too_large' ? 413 : 400 })
  const parsed = schema.safeParse(payload.value)
  if (!parsed.success) return NextResponse.json({ error: 'Use a password of at least 12 characters and at most 72 UTF-8 bytes.' }, { status: 400 })

  const email = parsed.data.email.toLowerCase()
  const emailRl = (await consumeRateLimit('password-reset-complete-email', email, 8, 3600)) as { status: string } | boolean
  if ((typeof emailRl === 'boolean' ? !emailRl : emailRl.status !== 'ok')) {
    return NextResponse.json({ error: (typeof emailRl === 'boolean' ? !emailRl : emailRl.status === 'limited') ? 'Too many attempts. Try again later.' : 'Password recovery is temporarily unavailable.' }, { status: (typeof emailRl === 'boolean' ? !emailRl : emailRl.status === 'limited') ? 429 : 503 })
  }

  const tokenHash = hashOneTimeToken(parsed.data.token)
  const db = getPrisma()
  try {
    const candidate = await db.passwordResetToken.findUnique({
      where: { tokenHash },
      include: { user: { select: { email: true, emailVerified: true, isActive: true } } },
    })
    if (!candidate || candidate.expiresAt <= new Date() || candidate.user.email !== email || !candidate.user.emailVerified || !candidate.user.isActive) {
      return NextResponse.json({ error: 'This reset link is invalid or expired. Request a new link and try again.' }, { status: 400 })
    }
    const passwordHash = await hash(parsed.data.password, 12)
    await db.$transaction(async (tx) => {
      const reset = await tx.passwordResetToken.findUnique({
        where: { tokenHash },
        include: { user: { select: { id: true, email: true, emailVerified: true, isActive: true } } },
      })
      const now = new Date()
      if (!reset || reset.expiresAt <= now || reset.user.email !== email || !reset.user.emailVerified || !reset.user.isActive) {
        throw new Error('INVALID_RESET')
      }
      const consumed = await tx.passwordResetToken.deleteMany({
        where: { id: reset.id, tokenHash, expiresAt: { gt: now } },
      })
      if (consumed.count !== 1) throw new Error('INVALID_RESET')

      const updated = await tx.user.updateMany({
        where: { id: reset.user.id, isActive: true, emailVerified: { not: null } },
        data: { passwordHash, sessionVersion: { increment: 1 } },
      })
      if (updated.count !== 1) throw new Error('INVALID_RESET')

      await tx.passwordResetToken.deleteMany({ where: { userId: reset.user.id } })
      await tx.auditLog.create({
        data: { actorId: reset.user.id, action: 'PASSWORD_RESET_COMPLETED', targetType: 'user', targetId: reset.user.id },
      })
    }, { isolationLevel: 'Serializable' })

    return NextResponse.json({ message: 'Password updated. Sign in with your new password.' })
  } catch {
    return NextResponse.json({ error: 'This reset link is invalid or expired. Request a new link and try again.' }, { status: 400 })
  }
}
