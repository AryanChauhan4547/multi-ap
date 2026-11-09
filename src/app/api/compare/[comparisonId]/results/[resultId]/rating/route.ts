import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { getPrisma } from '@/lib/prisma'
import { consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const schema = z.object({ rating: z.number().int().min(1).max(5) }).strict()

export async function PUT(request: Request, context: { params: Promise<{ comparisonId: string; resultId: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  if (!(await consumeRateLimit('comparison-rating', user.id, 60, 3600))) {
    return NextResponse.json({ error: 'Rating update limit reached. Try again later.' }, { status: 429 })
  }

  const body = await readBoundedJsonRequest(request, 1024)
  if (!body.ok) return NextResponse.json({ error: body.reason === 'too_large' ? 'Request is too large.' : 'Invalid request body.' }, { status: body.reason === 'too_large' ? 413 : 400 })
  const parsed = schema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Rating must be a whole number from 1 to 5.' }, { status: 400 })

  const { comparisonId, resultId } = await context.params
  const updated = await getPrisma().comparisonResult.updateMany({
    where: { id: resultId, comparisonRunId: comparisonId, status: 'SUCCESS', comparisonRun: { userId: user.id } },
    data: { userRating: parsed.data.rating },
  })
  if (!updated.count) return NextResponse.json({ error: 'Completed comparison result not found.' }, { status: 404 })
  return NextResponse.json({ rating: parsed.data.rating }, { headers: { 'cache-control': 'no-store' } })
}
