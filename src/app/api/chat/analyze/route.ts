import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { hasPlatformAccess, hasFeatureEntitlement, isOwnerAccount } from '@/lib/access-control'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { getPrisma } from '@/lib/prisma'
import { consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getTextProvider, isTextProviderConfigured } from '@/lib/providers'
import { TEXT_PROVIDER_KEYS, type TextProviderKey } from '@/lib/providers/types'
import { supportsTextStreaming } from '@/lib/model-capabilities'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const analyzeSchema = z.object({
  documentText: z.string().trim().min(1).max(200_000),
  question: z.string().trim().min(1).max(2000),
  modelId: z.string().min(1).max(128).optional(),
}).strict()

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!hasPlatformAccess(user)) return NextResponse.json({ error: 'An active subscription or trial is required.' }, { status: 402 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  if (!isOwnerAccount(user) && !hasFeatureEntitlement(user.subscriptions[0]?.plan.featureEntitlements, 'chat')) {
    return NextResponse.json({ error: 'Your plan does not include chat access.' }, { status: 403 })
  }

  const rateLimitResult = await consumeRateLimit('document-analyze', user.id, 30, 3600)
  if (rateLimitResult.status === 'limited') return NextResponse.json({ error: 'Analysis limit reached. Try again later.' }, { status: 429 })
  if (rateLimitResult.status === 'unavailable') return NextResponse.json({ error: 'Rate limiting is temporarily unavailable.' }, { status: 503 })

  const body = await readBoundedJsonRequest(request, 204_000)
  if (!body.ok) return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })

  const parsed = analyzeSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Provide a document text and a question.' }, { status: 400 })

  const db = getPrisma()
  let model = parsed.data.modelId ? await db.aIModel.findFirst({
    where: { id: parsed.data.modelId, status: 'OPERATIONAL', provider: { key: { in: [...TEXT_PROVIDER_KEYS] }, status: 'OPERATIONAL' } },
    include: { provider: { select: { key: true } } },
  }) : null

  if (!model) {
    model = await db.aIModel.findFirst({
      where: { status: 'OPERATIONAL', provider: { key: { in: [...TEXT_PROVIDER_KEYS] }, status: 'OPERATIONAL' } },
      orderBy: { id: 'asc' },
      include: { provider: { select: { key: true } } },
    })
  }

  if (!model || !(await isTextProviderConfigured(model.provider.key)) || !supportsTextStreaming(model.capabilities)) {
    return NextResponse.json({ error: 'No operational text model available for document analysis.' }, { status: 503 })
  }

  const systemPrompt = 'You are an expert document analyst. Answer the user\'s question using ONLY the provided document text. If the answer is not present in the document, say so clearly. Quote relevant passages when helpful. Be concise and accurate.'

  try {
    const provider = await getTextProvider(model.provider.key as TextProviderKey)
    const upstream = await provider.streamText(
      model.providerModelId,
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: `DOCUMENT TEXT:\n${parsed.data.documentText}\n\nQUESTION:\n${parsed.data.question}` },
      ],
      new AbortController().signal,
      4096,
    )

    if (!upstream.ok) {
      return NextResponse.json({ error: 'Could not analyze document.' }, { status: 502 })
    }

    const reader = upstream.body?.getReader()
    if (!reader) return NextResponse.json({ error: 'Streaming unavailable.' }, { status: 502 })

    const decoder = new TextDecoder()
    let answer = ''
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      answer += decoder.decode(value, { stream: true })
    }

    return NextResponse.json({ answer: answer.trim() || 'No answer generated.' })
  } catch {
    return NextResponse.json({ error: 'Document analysis failed.' }, { status: 503 })
  }
}