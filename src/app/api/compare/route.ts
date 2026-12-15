import { NextResponse } from 'next/server'
import { z } from 'zod'
import { Prisma } from '@/generated/prisma/client'
import { hasPlatformAccess, hasFeatureEntitlement, isChatModelEntitled, isOwnerAccount } from '@/lib/access-control'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { estimateTokenUnits, resolveChatUsage } from '@/lib/chat-accounting'
import { buildConsensusSynthesisPrompt, CONSENSUS_SYNTHESIS_SYSTEM_PROMPT } from '@/lib/consensus-prompt'
import { getCurrentUser } from '@/lib/current-user'
import { isAllowedChatModel, requiresTrainingConsent } from '@/lib/flagship-models'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { supportsTextStreaming } from '@/lib/model-capabilities'
import { getPrisma } from '@/lib/prisma'
import { estimateProviderTokenCost } from '@/lib/provider-cost'
import { providerErrorMessage } from '@/lib/provider-error-message'
import { getTextProvider, isTextProviderConfigured } from '@/lib/providers'
import { getUserByokKey } from '@/lib/providers/credentials'
import { getProviderErrorCode } from '@/lib/providers/errors'
import { markModelFailure, markModelSuccess } from '@/lib/providers/failover-tracker'
import { consumeProviderEventStream } from '@/lib/providers/sse'
import { TEXT_PROVIDER_KEYS, type ChatInputMessage, type ProviderUsage, type TextProviderKey } from '@/lib/providers/types'
import { consumeRateLimit, isRateLimitAllowed } from '@/lib/rate-limit'
import { stableUsageRequestId } from '@/lib/stable-usage-request-id'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_COMPARE_REQUEST_BYTES = 128 * 1024

const compareInputSchema = z.object({
  requestId: z.string().uuid(),
  prompt: z.string().trim().min(1).max(16_000),
  modelIds: z
    .array(z.string().min(1).max(128))
    .min(2)
    .max(8)
    .refine((ids) => new Set(ids).size === ids.length, 'Select 2 to 8 distinct models to compare.'),
  maxOutputTokens: z.number().int().min(128).max(4096).default(1024),
  synthesize: z.boolean().default(true),
})

function serializeRun(run: {
  id: string
  requestId: string
  prompt: string
  maxOutputTokens: number
  selectedModelIds: unknown
  createdAt: Date
  results: Array<{
    id: string
    modelId: string | null
    providerKey: string
    providerModelId: string
    modelName: string
    providerName: string
    responseText: string
    status: string
    error: string | null
    inputTokens: bigint | null
    outputTokens: bigint | null
    latencyMs: number
    kind: string
  }>
}) {
  return {
    id: run.id,
    requestId: run.requestId,
    prompt: run.prompt,
    maxOutputTokens: run.maxOutputTokens,
    selectedModelIds: Array.isArray(run.selectedModelIds) ? run.selectedModelIds : [],
    createdAt: run.createdAt.toISOString(),
    results: run.results.map((r) => ({
      id: r.id,
      modelId: r.modelId,
      providerKey: r.providerKey,
      providerModelId: r.providerModelId,
      modelName: r.modelName,
      providerName: r.providerName,
      responseText: r.responseText,
      status: r.status,
      error: r.error,
      inputTokens: r.inputTokens !== null ? Number(r.inputTokens) : null,
      outputTokens: r.outputTokens !== null ? Number(r.outputTokens) : null,
      latencyMs: r.latencyMs,
      kind: r.kind,
    })),
  }
}

export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })

  const db = getPrisma()
  const runs = await db.comparisonRun.findMany({
    where: { userId: user.id },
    orderBy: [{ createdAt: 'desc' }],
    take: 12,
    include: {
      results: {
        orderBy: [{ kind: 'asc' }, { createdAt: 'asc' }],
      },
    },
  })

  return NextResponse.json({ runs: runs.map(serializeRun) })
}

export async function POST(request: Request) {
  if (!isTrustedSameOrigin(request)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  }

  const owner = isOwnerAccount(user)
  const entitlements = user.subscriptions[0]?.plan.featureEntitlements
  if (!owner && (!hasPlatformAccess(user) || !hasFeatureEntitlement(entitlements, 'compare'))) {
    return NextResponse.json(
      { error: 'Multi-model comparison requires a Pro or Ultra subscription.' },
      { status: 403 },
    )
  }

  const rl = await consumeRateLimit('compare-user', user.id, 30, 3600)
  if (isRateLimitAllowed(rl) !== 'ok') {
    return NextResponse.json(
      { error: 'Comparison rate limit reached. Please try again in a little while.' },
      { status: 429 },
    )
  }

  const bodyResult = await readBoundedJsonRequest(request, MAX_COMPARE_REQUEST_BYTES)
  if (!bodyResult.ok) {
    return NextResponse.json(
      { error: 'Invalid comparison payload.' },
      { status: bodyResult.reason === 'too_large' ? 413 : 400 },
    )
  }

  const parsed = compareInputSchema.safeParse(bodyResult.value)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid comparison parameters.' },
      { status: 400 },
    )
  }

  const { requestId, prompt, modelIds, maxOutputTokens, synthesize } = parsed.data
  const db = getPrisma()

  const priorRun = await db.comparisonRun.findUnique({
    where: { userId_requestId: { userId: user.id, requestId } },
    select: { id: true },
  })
  if (priorRun) {
    return NextResponse.json({ error: 'This comparison request was already submitted.' }, { status: 409 })
  }

  const rows = await db.aIModel.findMany({
    where: {
      id: { in: modelIds },
      status: 'OPERATIONAL',
      provider: { key: { in: [...TEXT_PROVIDER_KEYS] }, status: 'OPERATIONAL' },
    },
    include: {
      provider: { select: { key: true, name: true, costCurrency: true } },
    },
  })

  const rowMap = new Map(rows.map((r) => [r.id, r]))
  const selectedModels = modelIds
    .map((id) => rowMap.get(id))
    .filter((m): m is NonNullable<typeof m> => Boolean(m))

  if (selectedModels.length !== modelIds.length) {
    return NextResponse.json(
      { error: 'One or more selected models are unavailable or no longer operational.' },
      { status: 400 },
    )
  }

  for (const m of selectedModels) {
    if (
      !isAllowedChatModel(m.provider.key, m.providerModelId) ||
      requiresTrainingConsent(m.provider.key, m.providerModelId) ||
      !supportsTextStreaming(m.capabilities)
    ) {
      return NextResponse.json(
        { error: `${m.displayName} is not eligible for side-by-side comparison.` },
        { status: 400 },
      )
    }
    if (!owner && !isChatModelEntitled(entitlements, `${m.provider.key}:${m.providerModelId}`)) {
      return NextResponse.json(
        { error: `Your current plan does not include ${m.displayName}.` },
        { status: 403 },
      )
    }
    const configured = (await getUserByokKey(user.id, m.provider.key)) || (await isTextProviderConfigured(m.provider.key))
    if (!configured) {
      return NextResponse.json(
        { error: `${m.provider.name} is not configured on this server.` },
        { status: 400 },
      )
    }
  }

  const run = await db.comparisonRun.create({
    data: {
      userId: user.id,
      requestId,
      prompt,
      maxOutputTokens,
      selectedModelIds: modelIds,
      results: {
        create: selectedModels.map((m) => ({
          modelId: m.id,
          providerKey: m.provider.key,
          providerModelId: m.providerModelId,
          modelName: m.displayName,
          providerName: m.provider.name,
          status: 'RUNNING',
          latencyMs: 0,
          platformBillingExempt: owner,
          kind: 'MODEL',
          requestId: stableUsageRequestId(user.id, requestId, m.id),
        })),
      },
    },
    include: { results: true },
  })

  const resultByModelId = new Map(run.results.filter((r) => r.modelId).map((r) => [r.modelId!, r]))
  const encoder = new TextEncoder()

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const sendEvent = (payload: unknown) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`))
        } catch {
          // stream already closed
        }
      }

      sendEvent({ type: 'run_started', runId: run.id, modelIds })

      const keepAlive = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(': keepalive\n\n'))
        } catch {
          clearInterval(keepAlive)
        }
      }, 10_000)

      const systemMessage: ChatInputMessage = {
        role: 'system',
        content:
          'You are participating in a side-by-side multi-model comparison in OmniAI Studio. Give a direct, well-structured, accurate answer without exposing internal chain-of-thought.',
      }
      const messages: ChatInputMessage[] = [systemMessage, { role: 'user', content: prompt }]

      const completedAnswers: Array<{
        modelId: string
        modelName: string
        providerName: string
        text: string
      }> = []

      await Promise.allSettled(
        selectedModels.map(async (model) => {
          const startedAt = Date.now()
          const resultRecord = resultByModelId.get(model.id)
          const usageReqId = resultRecord?.requestId ?? stableUsageRequestId(user.id, requestId, model.id)
          let content = ''
          let providerUsage: ProviderUsage | undefined
          let failureText: string | null = null

          try {
            const byok = await getUserByokKey(user.id, model.provider.key)
            const adapter = await getTextProvider(model.provider.key, byok ?? undefined)
            const boundedOut = Math.min(maxOutputTokens, model.maxOutputTokens ?? maxOutputTokens)
            const upstream = await adapter.streamText(
              model.providerModelId,
              messages,
              request.signal,
              boundedOut,
              { reasoningEffort: 'medium' },
            )

            if (!upstream.ok) {
              const code = await getProviderErrorCode(upstream, model.provider.key as TextProviderKey)
              markModelFailure(model.id, model.provider.key, upstream.status, code)
              throw new Error(code)
            }

            await consumeProviderEventStream(
              model.provider.key as TextProviderKey,
              upstream,
              (ev) => {
                if (ev.type === 'delta' && ev.text) {
                  content += ev.text
                  sendEvent({ type: 'model_delta', modelId: model.id, text: ev.text })
                } else if (ev.type === 'completed' && ev.usage) {
                  providerUsage = ev.usage
                } else if (ev.type === 'error') {
                  failureText = providerErrorMessage(ev.code)
                }
              },
              model.providerModelId,
            )

            if (failureText || !content.trim()) {
              throw new Error(failureText || 'PROVIDER_EMPTY_RESPONSE')
            }

            markModelSuccess(model.id, model.provider.key)
            const latencyMs = Date.now() - startedAt
            const usageStats = resolveChatUsage(prompt, content, providerUsage)
            const estCost =
              providerUsage?.providerCostUsd !== undefined
                ? new Prisma.Decimal(providerUsage.providerCostUsd)
                : estimateProviderTokenCost(
                    Number(usageStats.inputTokens),
                    Number(usageStats.outputTokens),
                    model.inputPricePerMTok,
                    model.outputPricePerMTok,
                  )
                  ? new Prisma.Decimal(
                      estimateProviderTokenCost(
                        Number(usageStats.inputTokens),
                        Number(usageStats.outputTokens),
                        model.inputPricePerMTok,
                        model.outputPricePerMTok,
                      )!,
                    )
                  : null

            if (resultRecord) {
              await db.comparisonResult.update({
                where: { id: resultRecord.id },
                data: {
                  status: 'SUCCESS',
                  responseText: content,
                  latencyMs,
                  inputTokens: usageStats.inputTokens,
                  outputTokens: usageStats.outputTokens,
                  cachedInputTokens: providerUsage?.cachedInputTokens !== undefined ? BigInt(providerUsage.cachedInputTokens) : null,
                  reasoningTokens: providerUsage?.reasoningTokens !== undefined ? BigInt(providerUsage.reasoningTokens) : null,
                  tokenCountsEstimated: usageStats.estimated,
                  providerCost: estCost,
                  providerCostCurrency: estCost ? model.provider.costCurrency : null,
                },
              })
            }

            await db.usageRecord
              .create({
                data: {
                  requestId: usageReqId,
                  userId: user.id,
                  modelId: model.id,
                  providerKey: model.provider.key,
                  providerModelId: model.providerModelId,
                  inputTokens: usageStats.inputTokens,
                  outputTokens: usageStats.outputTokens,
                  tokenCountsEstimated: usageStats.estimated,
                  providerCost: estCost,
                  providerCostCurrency: estCost ? model.provider.costCurrency : null,
                  billableUnits: usageStats.inputTokens + usageStats.outputTokens,
                  platformBillingExempt: owner,
                  latencyMs,
                  success: true,
                },
              })
              .catch(() => {})

            completedAnswers.push({
              modelId: model.id,
              modelName: model.displayName,
              providerName: model.provider.name,
              text: content,
            })

            sendEvent({
              type: 'model_done',
              modelId: model.id,
              latencyMs,
              inputTokens: Number(usageStats.inputTokens),
              outputTokens: Number(usageStats.outputTokens),
            })
          } catch (error) {
            const latencyMs = Date.now() - startedAt
            const rawCode = error instanceof Error ? error.message : 'PROVIDER_REQUEST_FAILED'
            const friendly = /^[A-Z0-9_]+$/.test(rawCode) ? providerErrorMessage(rawCode) : rawCode
            if (resultRecord) {
              await db.comparisonResult
                .update({
                  where: { id: resultRecord.id },
                  data: {
                    status: 'ERROR',
                    responseText: content,
                    error: friendly.slice(0, 500),
                    latencyMs,
                  },
                })
                .catch(() => {})
            }
            sendEvent({
              type: 'model_error',
              modelId: model.id,
              latencyMs,
              error: friendly,
            })
          }
        }),
      )

      // Optional consensus synthesis when >= 3 models succeed
      if (synthesize && completedAnswers.length >= 3 && !request.signal.aborted) {
        const synthesizerModel = selectedModels.find((m) => completedAnswers.some((a) => a.modelId === m.id))
        if (synthesizerModel) {
          const synthStarted = Date.now()
          const synthReqId = stableUsageRequestId(user.id, requestId, `synthesis:${synthesizerModel.id}`)
          try {
            const synthesisUserPrompt = buildConsensusSynthesisPrompt(
              prompt,
              completedAnswers.slice(0, 5).map((a) => ({
                model: a.modelName,
                provider: a.providerName,
                text: a.text,
              })),
            )
            const synthByok = await getUserByokKey(user.id, synthesizerModel.provider.key)
            const synthAdapter = await getTextProvider(synthesizerModel.provider.key, synthByok ?? undefined)
            const synthRes = await synthAdapter.streamText(
              synthesizerModel.providerModelId,
              [
                { role: 'system', content: CONSENSUS_SYNTHESIS_SYSTEM_PROMPT },
                { role: 'user', content: synthesisUserPrompt },
              ],
              request.signal,
              Math.min(1280, synthesizerModel.maxOutputTokens ?? 1280),
              { reasoningEffort: 'low' },
            )
            if (synthRes.ok) {
              let synthText = ''
              await consumeProviderEventStream(
                synthesizerModel.provider.key as TextProviderKey,
                synthRes,
                (ev) => {
                  if (ev.type === 'delta' && ev.text) {
                    synthText += ev.text
                    sendEvent({ type: 'synthesis_delta', text: ev.text })
                  }
                },
                synthesizerModel.providerModelId,
              )
              if (synthText.trim()) {
                await db.comparisonResult
                  .create({
                    data: {
                      comparisonRunId: run.id,
                      modelId: synthesizerModel.id,
                      providerKey: `synthesis:${synthesizerModel.provider.key}`,
                      providerModelId: `${synthesizerModel.providerModelId}#synthesis`,
                      modelName: `Consensus Synthesis (${synthesizerModel.displayName})`,
                      providerName: synthesizerModel.provider.name,
                      responseText: synthText,
                      status: 'SUCCESS',
                      latencyMs: Date.now() - synthStarted,
                      inputTokens: BigInt(estimateTokenUnits(synthesisUserPrompt)),
                      outputTokens: BigInt(estimateTokenUnits(synthText)),
                      platformBillingExempt: owner,
                      kind: 'SYNTHESIS',
                      requestId: synthReqId,
                    },
                  })
                  .catch(() => {})
                sendEvent({ type: 'synthesis_done', latencyMs: Date.now() - synthStarted })
              }
            }
          } catch {
            // Optional synthesis failure does not fail the comparison run
          }
        }
      }

      clearInterval(keepAlive)
      sendEvent({ type: 'done', runId: run.id })
      controller.close()
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'x-accel-buffering': 'no',
    },
  })
}
