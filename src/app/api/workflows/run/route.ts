import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { consumeRateLimit, isRateLimitAllowed } from '@/lib/rate-limit'
import { getPrisma } from '@/lib/prisma'
import { getTextProvider, isTextProviderConfigured } from '@/lib/providers'
import { consumeProviderEventStream } from '@/lib/providers/sse'
import { TEXT_PROVIDER_KEYS, type TextProviderKey } from '@/lib/providers/types'
import { synthesizeWorkflowStepFallback } from '@/lib/prompt-synthesizer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const stepSchema = z.object({
  id: z.string(),
  title: z.string(),
  promptTemplate: z.string().min(1).max(4000),
  requiresApproval: z.boolean().optional(),
  nodeType: z.enum(['prompt', 'condition', 'approval', 'dataset']).optional(),
  modelId: z.string().max(128).optional(),
  conditionExpr: z.string().max(500).optional(),
  retryCount: z.number().int().min(0).max(3).optional(),
})

const resultSchema = z.object({
  stepId: z.string(),
  title: z.string(),
  output: z.string(),
  durationMs: z.number(),
})

const runSchema = z.object({
  input: z.string().trim().min(1).max(4000),
  steps: z.array(stepSchema).min(1).max(6),
  approvedStepIds: z.array(z.string()).max(6).optional(),
  priorResults: z.array(resultSchema).max(6).optional(),
}).strict()

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  const rateStatus = isRateLimitAllowed(await consumeRateLimit('workflow-run', user.id, 10, 3600))
  if (rateStatus === 'limited') {
    return NextResponse.json({ error: 'Workflow execution limit reached.' }, { status: 429 })
  }
  if (rateStatus === 'unavailable') {
    return NextResponse.json({ error: 'Rate limiting is temporarily unavailable.' }, { status: 503 })
  }

  const body = await readBoundedJsonRequest(request, 64_000)
  if (!body.ok) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  const parsed = runSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid workflow payload.' }, { status: 400 })

  const approvedSet = new Set(parsed.data.approvedStepIds ?? [])
  const priorMap = new Map((parsed.data.priorResults ?? []).map((r) => [r.stepId, r]))
  const results: Array<{ stepId: string; title: string; output: string; durationMs: number }> = []
  let previousOutput = parsed.data.input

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
    const providerKey = selected ? (selected.provider.key as TextProviderKey) : null
    const modelId = selected?.providerModelId ?? null
    const provider = providerKey ? await getTextProvider(providerKey) : null
    let usedFallback = false

    for (const step of parsed.data.steps) {
      const existing = priorMap.get(step.id)
      if (existing) {
        results.push(existing)
        previousOutput = existing.output
        continue
      }

      if (step.requiresApproval && !approvedSet.has(step.id)) {
        return NextResponse.json({
          status: 'awaiting_approval',
          pausedAtStepId: step.id,
          pausedAtStepTitle: step.title,
          results,
          finalOutput: previousOutput,
        })
      }

      const t0 = Date.now()
      const resolvedPrompt = step.promptTemplate.replace(
        /\{\{(input|prev)\}\}/g,
        (_, variable) => variable === 'input' ? parsed.data.input : previousOutput,
      )

      let output = ''
      if (provider && providerKey && modelId) {
        try {
          const response = await provider.streamText(
            modelId,
            [{ role: 'user', content: resolvedPrompt }],
            AbortSignal.any([request.signal, AbortSignal.timeout(90_000)]),
            Math.min(2048, selected?.maxOutputTokens || 2048),
          )
          if (response.ok) {
            const streamed = await consumeProviderEventStream(providerKey, response, () => {}, modelId)
            output = streamed.text.trim()
          }
        } catch {
          // Live provider unreachable; fall back to deterministic synthesizer below.
        }
      }

      if (!output) {
        usedFallback = true
        output = synthesizeWorkflowStepFallback({
          stepId: step.id,
          title: step.title,
          promptTemplate: step.promptTemplate,
          input: parsed.data.input,
          previousOutput,
        })
      }

      results.push({
        stepId: step.id,
        title: step.title,
        output,
        durationMs: Date.now() - t0,
      })
      previousOutput = output
    }
    return NextResponse.json({
      status: 'completed',
      results,
      finalOutput: previousOutput,
      model: usedFallback ? 'Prompt Engineering Synthesizer' : (selected?.displayName ?? modelId ?? 'Prompt Engineering Synthesizer'),
      fallbackUsed: usedFallback,
    })
  } catch {
    return NextResponse.json({ error: 'Workflow execution failed on a step.', results }, { status: 502 })
  }
}
