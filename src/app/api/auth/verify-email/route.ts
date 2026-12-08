import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getPrisma } from '@/lib/prisma'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { consumeRateLimit } from '@/lib/rate-limit'
import { startConfiguredTrial } from '@/lib/trials'
import { hashOneTimeToken } from '@/lib/tokens'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { activateVerifiedRegistration } from '@/lib/registration-verification'
import { promoteConfiguredOwnerIfFirst } from '@/lib/owner-bootstrap'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const schema = z.object({
  email: z.string().trim().email().max(254),
  token: z.string().min(32).max(128),
}).strict()

export async function POST(request: Request) {
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  if (!process.env.DATABASE_URL || !(process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET) || process.env.AUTH_TRUST_HOST !== 'true') {
    return NextResponse.json({ error: 'Email verification is not configured.' }, { status: 503 })
  }

  const payload = await readBoundedJsonRequest(request, 2048)
  if (!payload.ok) return NextResponse.json({ error: 'Invalid verification request.' }, { status: payload.reason === 'too_large' ? 413 : 400 })
  const parsed = schema.safeParse(payload.value)
  if (!parsed.success) return NextResponse.json({ error: 'This verification link is invalid or expired.' }, { status: 400 })
  const email = parsed.data.email.toLowerCase()
  const rl = (await consumeRateLimit('verify-email', email, 8, 3600)) as { status: string } | boolean
  if ((typeof rl === 'boolean' ? !rl : rl.status !== 'ok')) {
    return NextResponse.json({ error: (typeof rl === 'boolean' ? !rl : rl.status === 'limited') ? 'Too many attempts. Try again later.' : 'Verification is temporarily unavailable.' }, { status: (typeof rl === 'boolean' ? !rl : rl.status === 'limited') ? 429 : 503 })
  }

  const token = hashOneTimeToken(parsed.data.token)
  try {
    const db = getPrisma()
    await db.$transaction(async (tx) => {
      if (process.env.OWNER_EMAIL?.trim().toLowerCase() === email) {
        // Keep the same lock order as the CLI bootstrap to avoid row/advisory lock inversion.
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended('omniai-owner-bootstrap', 0))`
      }
      await activateVerifiedRegistration(tx, email, token)

      const account = await tx.user.findUnique({
        where: { email },
        select: { id: true, email: true, emailVerified: true, role: true, isActive: true, billingExempt: true },
      })
      if (account) {
        await promoteConfiguredOwnerIfFirst(tx, account.id)
        await startConfiguredTrial(tx, account.id)
      }
    }, { isolationLevel: 'Serializable' })

    return NextResponse.json({ message: 'Email verified. You can now sign in.' })
  } catch {
    return NextResponse.json({ error: 'This verification link is invalid or expired.' }, { status: 400 })
  }
}
