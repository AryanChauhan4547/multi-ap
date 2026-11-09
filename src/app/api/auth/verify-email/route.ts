import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getPrisma } from '@/lib/prisma'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { consumeRateLimit } from '@/lib/rate-limit'
import { startConfiguredTrial } from '@/lib/trials'
import { hashOneTimeToken } from '@/lib/tokens'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { activateVerifiedRegistration } from '@/lib/registration-verification'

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
  if (!(await consumeRateLimit('verify-email', email, 8, 3600))) {
    return NextResponse.json({ error: 'Too many attempts. Try again later.' }, { status: 429 })
  }

  const token = hashOneTimeToken(parsed.data.token)
  try {
    const db = getPrisma()
    await db.$transaction(async (tx) => {
      await activateVerifiedRegistration(tx, email, token)

      const account = await tx.user.findUnique({
        where: { email },
        select: { id: true, email: true, emailVerified: true, role: true, isActive: true, billingExempt: true },
      })
      if (account) await startConfiguredTrial(tx, account.id)
    }, { isolationLevel: 'Serializable' })

    return NextResponse.json({ message: 'Email verified. You can now sign in.' })
  } catch {
    return NextResponse.json({ error: 'This verification link is invalid or expired.' }, { status: 400 })
  }
}
