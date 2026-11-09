import 'server-only'
import { isAllowedChatModel } from '@/lib/flagship-models'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { isOwnerAccount } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { getPrisma } from '@/lib/prisma'
import { consumeProviderEventStream } from '@/lib/providers/sse'
import { getProviderErrorCode } from '@/lib/providers/errors'
import { getTextProvider, isTextProviderConfigured } from '@/lib/providers'
import { getProviderApiKey } from '@/lib/providers/credentials'
import type { ProviderUsage, TextProviderKey } from '@/lib/providers/types'
import { consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { randomUUID } from 'node:crypto'
import { Prisma } from '@/generated/prisma/client'
import { canActivateVerifiedModel, providerStatusAfterFailedVerification, verificationConfigurationChanged } from '@/lib/providers/verification-state'
import { listProviderModels, type ListedModel } from '@/lib/providers/list-models'
import { estimateProviderTokenCost } from '@/lib/provider-cost'

const providerNames: Record<TextProviderKey, string> = {
  freellmapi: 'FreeLLMAPI · Free routes',
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  gemini: 'Google Gemini',
  xai: 'xAI',
  deepseek: 'DeepSeek',
  alibaba: 'Alibaba Cloud Model Studio',
  openrouter: 'OpenRouter',
  mistral: 'Mistral AI',
  cohere: 'Cohere',
  perplexity: 'Perplexity',
  moonshot: 'Moonshot AI (Kimi)',
  groq: 'Groq',
  bedrock: 'Amazon Bedrock',
  ollama: 'Ollama (local)',
}
const schema = z.object({
  modelId: z.string().trim().min(1).max(128).regex(/^[A-Za-z0-9._:/-]+$/),
  displayName: z.string().trim().min(1).max(128).optional(),
}).strict()
const MAX_REQUEST_BYTES = 2048

export async function verifyProviderModel(request: Request, providerKey: TextProviderKey) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isOwnerAccount(user)) return NextResponse.json({ error: 'Owner access required.' }, { status: 403 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  if (!(await isTextProviderConfigured(providerKey as string))) {
    return NextResponse.json({ error: `${providerKey.toUpperCase()} credentials are not configured on this server.` }, { status: 503 })
  }
  if (!(await consumeRateLimit(`admin-provider-verify-${providerKey}`, user.id, 20, 3600))) {
    return NextResponse.json({ error: 'Provider verification limit reached.' }, { status: 429 })
  }

  const body = await readBoundedJsonRequest(request, MAX_REQUEST_BYTES)
  if (!body.ok) return NextResponse.json({ error: body.reason === 'too_large' ? 'Request is too large.' : 'Invalid request.' }, { status: body.reason === 'too_large' ? 413 : 400 })
  const parsed = schema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Provide a valid provider model identifier.' }, { status: 400 })
  if (!isAllowedChatModel(providerKey, parsed.data.modelId)) return NextResponse.json({ error: 'This project supports only the selected flagship models and the approved FreeLLMAPI model.' }, { status: 400 })

  let discoveredModel: ListedModel | undefined
  if (providerKey === 'freellmapi' || providerKey === 'openrouter' || providerKey === 'alibaba' || providerKey === 'mistral' || providerKey === 'cohere' || providerKey === 'groq' || providerKey === 'bedrock') {
    try {
      const catalogue = await listProviderModels(providerKey, request.signal, await getProviderApiKey(providerKey))
      discoveredModel = catalogue.models.find((candidate) => candidate.id === parsed.data.modelId)
    } catch {
      // A successful real generation still controls operational status if the catalogue is temporarily unavailable.
    }
  }

  const db = getPrisma()
  const provider = await db.provider.upsert({
    where: { key: providerKey },
    create: { key: providerKey, name: providerNames[providerKey], status: 'CONFIGURED_UNVERIFIED' },
    update: { name: providerNames[providerKey] },
    select: { id: true, status: true, costCurrency: true, updatedAt: true },
  })
  const model = await db.aIModel.upsert({
    where: { providerId_providerModelId: { providerId: provider.id, providerModelId: parsed.data.modelId } },
    create: {
      providerId: provider.id,
      providerModelId: parsed.data.modelId,
      displayName: discoveredModel?.displayName ?? parsed.data.displayName ?? parsed.data.modelId,
      status: 'CONFIGURED_UNVERIFIED',
    },
    update: { displayName: discoveredModel?.displayName ?? parsed.data.displayName ?? parsed.data.modelId },
    select: { id: true, status: true, inputPricePerMTok: true, outputPricePerMTok: true },
  })

  const requestId = randomUUID()
  const startedAt = Date.now()
  let result: { text: string; usage?: ProviderUsage } | undefined
  let credentialUsed: string | null = null
  try {
    credentialUsed = await getProviderApiKey(providerKey)
    if (providerKey !== 'bedrock' && !credentialUsed) throw new Error('PROVIDER_NOT_CONFIGURED')
    const adapter = await getTextProvider(providerKey, credentialUsed ?? undefined)
    const upstream = await adapter.streamText(
      parsed.data.modelId,
      [{ role: 'user', content: 'Reply with exactly: OmniAI provider verification.' }],
      request.signal,
      32,
    )
    if (!upstream.ok) throw new Error(await getProviderErrorCode(upstream, providerKey))

    let failure = ''
    result = await consumeProviderEventStream(providerKey, upstream, (event) => {
      if (event.type === 'error') failure = event.code
    }, parsed.data.modelId)
    if (failure) throw new Error(failure)
    if (!result.text.trim()) throw new Error(`${providerKey.toUpperCase()}_EMPTY_GENERATION`)

  } catch (error) {
    const code = error instanceof Error && /^[A-Z0-9_]+$/.test(error.message)
      ? error.message
      : `${providerKey.toUpperCase()}_VERIFICATION_FAILED`
    const failedAt = new Date()
    const providerStatus = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM providers WHERE id = ${provider.id} FOR UPDATE`
      await tx.$queryRaw`SELECT id FROM ai_models WHERE id = ${model.id} FOR UPDATE`
      const [currentProvider, currentModel] = await Promise.all([
        tx.provider.findUnique({ where: { id: provider.id }, select: { status: true, updatedAt: true } }),
        tx.aIModel.findUnique({ where: { id: model.id }, select: { status: true } }),
      ])
      if (!currentProvider || !currentModel) throw new Error('VERIFICATION_TARGET_MISSING')

      const configurationChanged = verificationConfigurationChanged(provider.updatedAt, currentProvider.updatedAt, model.status, currentModel.status)
      let nextProviderStatus = currentProvider.status
      if (!configurationChanged) {
        const otherOperationalModels = await tx.aIModel.count({ where: { providerId: provider.id, id: { not: model.id }, status: 'OPERATIONAL' } })
        nextProviderStatus = providerStatusAfterFailedVerification(currentProvider.status, otherOperationalModels, currentModel.status === 'OPERATIONAL')
        if (nextProviderStatus === 'DEGRADED') {
          await tx.provider.update({ where: { id: provider.id }, data: { status: nextProviderStatus, lastVerifiedAt: failedAt } })
        }
        if (currentProvider.status !== 'DISABLED' && currentModel.status !== 'DISABLED' && currentModel.status !== 'OPERATIONAL') {
          await tx.aIModel.update({ where: { id: model.id }, data: { status: 'DEGRADED', lastVerifiedAt: failedAt } })
        }
      }

      await tx.usageRecord.create({ data: verificationUsageRecord({
        requestId, userId: user.id, modelId: model.id, providerKey, providerModelId: parsed.data.modelId,
        usage: result?.usage, inputPricePerMTok: discoveredModel?.inputPricePerMTok ?? model.inputPricePerMTok, outputPricePerMTok: discoveredModel?.outputPricePerMTok ?? model.outputPricePerMTok,
        currency: provider.costCurrency, owner: isOwnerAccount(user), latencyMs: Date.now() - startedAt, success: false,
      }) })
      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: 'PROVIDER_MODEL_VERIFICATION_FAILED',
          targetType: 'ai_model',
          targetId: model.id,
          metadata: { provider: providerKey, modelId: parsed.data.modelId, code, configurationChanged },
        },
      })
      return nextProviderStatus
    })
    return NextResponse.json({ status: providerStatus, error: code }, { status: 502 })
  }

  const verifiedAt = new Date()
  try {
    const verificationState = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM providers WHERE id = ${provider.id} FOR UPDATE`
      await tx.$queryRaw`SELECT id FROM ai_models WHERE id = ${model.id} FOR UPDATE`
      const [currentProvider, currentModel] = await Promise.all([
        tx.provider.findUnique({ where: { id: provider.id }, select: { status: true, updatedAt: true } }),
        tx.aIModel.findUnique({ where: { id: model.id }, select: { status: true } }),
      ])
      if (!currentProvider || !currentModel) throw new Error('VERIFICATION_TARGET_MISSING')

      const configurationChanged = verificationConfigurationChanged(provider.updatedAt, currentProvider.updatedAt, model.status, currentModel.status)
      const disabled = currentProvider.status === 'DISABLED' || currentModel.status === 'DISABLED'
      const operational = canActivateVerifiedModel(currentProvider.status, currentModel.status, configurationChanged)
      if (operational) {
        await tx.provider.update({ where: { id: provider.id }, data: { status: 'OPERATIONAL', lastVerifiedAt: verifiedAt } })
        await tx.aIModel.update({
          where: { id: model.id },
          data: {
            status: 'OPERATIONAL',
            lastVerifiedAt: verifiedAt,
            capabilities: {
              ...(discoveredModel?.capabilities ?? {}),
              streaming: true,
              toolCalling: discoveredModel?.capabilities?.toolCalling === true,
            },
            ...(discoveredModel?.description !== undefined ? { description: discoveredModel.description } : {}),
            ...(discoveredModel?.contextWindow !== undefined ? { contextWindow: discoveredModel.contextWindow } : {}),
            ...(discoveredModel?.maxOutputTokens !== undefined ? { maxOutputTokens: discoveredModel.maxOutputTokens } : {}),
            ...(discoveredModel?.inputPricePerMTok !== undefined ? { inputPricePerMTok: discoveredModel.inputPricePerMTok } : {}),
            ...(discoveredModel?.outputPricePerMTok !== undefined ? { outputPricePerMTok: discoveredModel.outputPricePerMTok } : {}),
          },
        })
      }

      await tx.usageRecord.create({ data: verificationUsageRecord({
        requestId, userId: user.id, modelId: model.id, providerKey, providerModelId: parsed.data.modelId,
        usage: result.usage, inputPricePerMTok: discoveredModel?.inputPricePerMTok ?? model.inputPricePerMTok, outputPricePerMTok: discoveredModel?.outputPricePerMTok ?? model.outputPricePerMTok,
        currency: provider.costCurrency, owner: isOwnerAccount(user), latencyMs: Date.now() - startedAt, success: true,
      }) })
      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: operational ? 'PROVIDER_MODEL_VERIFIED' : 'PROVIDER_MODEL_VERIFICATION_NOT_ACTIVATED',
          targetType: 'ai_model',
          targetId: model.id,
          metadata: { provider: providerKey, modelId: parsed.data.modelId, configurationChanged, disabled },
        },
      })
      return {
        operational,
        providerStatus: operational ? 'OPERATIONAL' : currentProvider.status,
        modelStatus: operational ? 'OPERATIONAL' : currentModel.status,
      }
    })
    if (!verificationState.operational) {
      return NextResponse.json({
        status: verificationState.modelStatus,
        providerStatus: verificationState.providerStatus,
        error: 'Generation succeeded, but provider configuration changed or was disabled during verification. Run the test again after resolving the change.',
      }, { status: 409 })
    }
  } catch {
    return NextResponse.json({ error: 'Provider generation succeeded, but its verification record could not be saved.' }, { status: 503 })
  }
  return NextResponse.json({
    status: 'OPERATIONAL',
    provider: providerKey,
    modelId: parsed.data.modelId,
    verifiedAt: verifiedAt.toISOString(),
    usage: result.usage ?? null,
  })
}

function verificationUsageRecord(input: {
  requestId: string
  userId: string
  modelId: string
  providerKey: TextProviderKey
  providerModelId: string
  usage?: ProviderUsage
  inputPricePerMTok: Prisma.Decimal | string | null
  outputPricePerMTok: Prisma.Decimal | string | null
  currency: string
  owner: boolean
  latencyMs: number
  success: boolean
}) {
  const usage = input.usage
  const estimatedCost = usage ? estimateProviderTokenCost(usage.inputTokens, usage.outputTokens, input.inputPricePerMTok, input.outputPricePerMTok) : null
  const cost = usage?.providerCostUsd !== undefined
    ? new Prisma.Decimal(usage.providerCostUsd)
    : estimatedCost !== null ? new Prisma.Decimal(estimatedCost) : null
  return {
    requestId: input.requestId,
    userId: input.userId,
    modelId: input.modelId,
    providerKey: input.providerKey,
    providerModelId: input.providerModelId,
    inputTokens: usage ? BigInt(usage.inputTokens) : null,
    outputTokens: usage ? BigInt(usage.outputTokens) : null,
    cachedInputTokens: usage?.cachedInputTokens === undefined ? null : BigInt(usage.cachedInputTokens),
    reasoningTokens: usage?.reasoningTokens === undefined ? null : BigInt(usage.reasoningTokens),
    tokenCountsEstimated: false,
    providerCost: cost,
    providerCostCurrency: cost ? (usage?.providerCostUsd !== undefined ? 'USD' : input.currency) : null,
    billableUnits: BigInt(0),
    platformBillingExempt: input.owner,
    latencyMs: input.latencyMs,
    success: input.success,
  }
}
