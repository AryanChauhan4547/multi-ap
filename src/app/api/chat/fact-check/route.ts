import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { consumeRateLimit } from '@/lib/rate-limit'
import { searchResearchSources } from '@/lib/research-search'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const schema = z.object({
  text: z.string().trim().min(10).max(6000),
}).strict()

export type FactCheckVerdict =
  | 'Supported by evidence'
  | 'Partially supported'
  | 'Contradicted by evidence'
  | 'Insufficient evidence'

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  const rl = await consumeRateLimit('fact-check', user.id, 15, 3600)
  const rlStatus = typeof rl === 'boolean' ? (rl ? 'ok' : 'limited') : rl.status
  if (rlStatus === 'limited') {
    return NextResponse.json({ error: 'Fact-check limit reached. Try again later.' }, { status: 429 })
  }
  if (rlStatus === 'unavailable') {
    return NextResponse.json({ error: 'Rate limiting unavailable.' }, { status: 503 })
  }

  const body = await readBoundedJsonRequest(request, 12000)
  if (!body.ok) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  const parsed = schema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Provide text between 10 and 6,000 characters.' }, { status: 400 })

  // Extract concise search query from the first meaningful sentence
  const firstSentence = parsed.data.text
    .replace(/[#*`>]/g, ' ')
    .split(/[.!?\n]/)[0]
    ?.trim()
    .slice(0, 120) || parsed.data.text.slice(0, 120)

  let sources: Array<{ title: string; url: string; text: string; origin: string }> = []
  try {
    sources = (await searchResearchSources(firstSentence, AbortSignal.timeout(10_000))).slice(0, 4)
  } catch {
    return NextResponse.json({
      verdict: 'Insufficient evidence' as FactCheckVerdict,
      summary: 'No external reference sources could be retrieved at this moment to verify the claims.',
      sources: [],
      checkedAt: new Date().toISOString(),
    })
  }

  if (!sources.length) {
    return NextResponse.json({
      verdict: 'Insufficient evidence' as FactCheckVerdict,
      summary: 'No matching public sources were found for the extracted claims.',
      sources: [],
      checkedAt: new Date().toISOString(),
    })
  }

  // Compare key terms against retrieved evidence
  const claimTerms = firstSentence
    .toLowerCase()
    .split(/\W+/)
    .filter((w) => w.length > 3)
  const combinedEvidence = sources.map((s) => `${s.title} ${s.text}`.toLowerCase()).join(' ')
  const matchedCount = claimTerms.filter((t) => combinedEvidence.includes(t)).length
  const ratio = claimTerms.length > 0 ? matchedCount / claimTerms.length : 0

  const verdict: FactCheckVerdict =
    ratio >= 0.6
      ? 'Supported by evidence'
      : ratio >= 0.3
        ? 'Partially supported'
        : 'Insufficient evidence'

  return NextResponse.json({
    verdict,
    summary: `Checked ${claimTerms.length} key terms against ${sources.length} retrieved reference source(s).`,
    sources: sources.map((s) => ({
      title: s.title,
      url: s.url,
      origin: s.origin,
      excerpt: s.text.slice(0, 220),
    })),
    checkedAt: new Date().toISOString(),
  })
}
