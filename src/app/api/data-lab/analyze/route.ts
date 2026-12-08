import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { consumeRateLimit } from '@/lib/rate-limit'
import { getPrisma } from '@/lib/prisma'
import { getTextProvider, isTextProviderConfigured } from '@/lib/providers'
import { consumeProviderEventStream } from '@/lib/providers/sse'
import { TEXT_PROVIDER_KEYS, type TextProviderKey } from '@/lib/providers/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const schema = z.object({
  question: z.string().trim().min(2).max(1000),
  fileName: z.string().max(120),
  rowCount: z.number().int().min(0).max(100000),
  columns: z.array(z.object({
    name: z.string(),
    type: z.string(),
    missing: z.number(),
    min: z.number().optional(),
    max: z.number().optional(),
    avg: z.number().optional(),
  })).max(50),
  sampleRows: z.array(z.record(z.string(), z.unknown())).max(15),
}).strict()

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const rateLimitResult = await consumeRateLimit('data-lab', user.id, 20, 3600)
  if (rateLimitResult.status === 'limited') {
    return NextResponse.json({ error: 'Data Lab query limit reached.' }, { status: 429 })
  }
  if (rateLimitResult.status === 'unavailable') {
    return NextResponse.json({ error: 'Rate limiting is temporarily unavailable.' }, { status: 503 })
  }

  const body = await readBoundedJsonRequest(request, 64_000)
  if (!body.ok) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  const parsed = schema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Provide a valid question and dataset summary.' }, { status: 400 })

  const columnSummary = parsed.data.columns.map((c) => {
    const stats = c.type === 'number' && c.min !== undefined && c.max !== undefined
      ? `, min=${c.min}, max=${c.max}, avg=${c.avg ?? 'n/a'}`
      : ''
    return `${c.name} (${c.type}, ${c.missing} missing${stats})`
  }).join(', ')

  const prompt = [
    'You are an AI Data Analyst. Answer strictly based on the provided dataset schema, aggregate statistics, row count, and sample rows. Never fabricate numbers.',
    `Dataset: ${parsed.data.fileName} (${parsed.data.rowCount} rows)`,
    `Columns: ${columnSummary}`,
    `Sample rows (JSON): ${JSON.stringify(parsed.data.sampleRows)}`,
    `Question: ${parsed.data.question}`,
  ].join('\n\n')

  try {
    const db = getPrisma()
    const candidates = await db.aIModel.findMany({
      where: {
        status: 'OPERATIONAL',
        provider: { key: { in: [...TEXT_PROVIDER_KEYS] }, status: 'OPERATIONAL' },
      },
      orderBy: { id: 'asc' },
      include: { provider: true },
    })

    let selected = null
    for (const candidate of candidates) {
      if (await isTextProviderConfigured(candidate.provider.key)) {
        selected = candidate
        break
      }
    }

    const providerKey = (selected?.provider.key ?? 'ollama') as TextProviderKey
    const modelId = selected?.providerModelId ?? 'qwen3.5:4b'
    const provider = await getTextProvider(providerKey)
    const response = await provider.streamText(
      modelId,
      [{ role: 'user', content: prompt }],
      AbortSignal.timeout(90_000),
      Math.min(2048, selected?.maxOutputTokens || 2048),
    )
    if (!response.ok) {
      return NextResponse.json({ error: 'Analysis model request failed. Check provider status in Admin.' }, { status: 503 })
    }
    const result = await consumeProviderEventStream(providerKey, response, () => {}, modelId)
    if (!result.text.trim()) {
      return NextResponse.json({ error: 'Analysis model returned an empty response.' }, { status: 502 })
    }
    return NextResponse.json({ answer: result.text.trim(), model: selected?.displayName ?? modelId })
  } catch {
    return NextResponse.json({ error: 'Analysis model unavailable or timed out.' }, { status: 503 })
  }
}
