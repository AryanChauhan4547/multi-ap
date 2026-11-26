import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { hasPlatformAccess } from '@/lib/access-control'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { verifyAgeConsent, getClientIpHash } from '@/lib/age-verification'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const verifySchema = z.object({
  purpose: z.enum(['research', 'educational', 'personal']),
  confirm: z.literal(true), // Explicit "I am 18+" confirmation
}).strict()

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!hasPlatformAccess(user)) return NextResponse.json({ error: 'Active subscription required.' }, { status: 402 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const rateLimitResult = await consumeRateLimit('age-verify', user.id, 5, 60)
  if (rateLimitResult.status === 'unavailable') return NextResponse.json({ error: 'Age confirmation is temporarily unavailable.' }, { status: 503 })
  if (rateLimitResult.status === 'limited') return NextResponse.json({ error: 'Too many attempts. Try again later.' }, { status: 429 })

  const body = await readBoundedJsonRequest(request, 2000)
  if (!body.ok) return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })

  const parsed = verifySchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid verification data.' }, { status: 400 })

  if (!parsed.data.confirm) return NextResponse.json({ error: 'Age confirmation required.' }, { status: 400 })

  const ipHash = getClientIpHash(request)
  const userAgent = request.headers.get('user-agent') || 'unknown'

  await verifyAgeConsent(user.id, {
    purpose: parsed.data.purpose,
    ipHash,
    userAgent,
  })

  return NextResponse.json({ success: true, message: 'Age verification recorded.' })
}