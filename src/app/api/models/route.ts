import { NextResponse } from 'next/server'
import { isChatModelEntitled, isOwnerAccount, hasFeatureEntitlement, isModelEntitled } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'
import { getPrisma } from '@/lib/prisma'
import { isTextProviderConfigured } from '@/lib/providers'
import { isImageProviderConfigured } from '@/lib/image-providers'
import { supportsTextStreaming } from '@/lib/model-capabilities'
import { isAllowedChatModel, isFlagshipModel } from '@/lib/flagship-models'
import { listProviderModels, type ListedModel } from '@/lib/providers/list-models'
import { getProviderApiKey } from '@/lib/providers/credentials'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type ModelForClient = {
  id: string
  providerModelId: string
  displayName: string
  contextWindow: number | null
  maxOutputTokens: number | null
  capabilities: unknown
  inputPricePerMTok: string | null
  outputPricePerMTok: string | null
  status: string
  lastVerifiedAt: Date | null
  knowledgeCutoff: Date | null
  provider: { key: string; name: string; costCurrency: string; status: string }
}

export async function GET(request: Request) {
  const mediaType = new URL(request.url).searchParams.get('type')
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })

  // Fetch static models from database (flagship + verified)
  const dbModels = await getPrisma().aIModel.findMany({
    where: { status: 'OPERATIONAL', provider: { status: 'OPERATIONAL' } },
    orderBy: [{ provider: { name: 'asc' } }, { displayName: 'asc' }],
    select: {
      id: true,
      providerModelId: true,
      displayName: true,
      contextWindow: true,
      maxOutputTokens: true,
      capabilities: true,
      inputPricePerMTok: true,
      outputPricePerMTok: true,
      status: true,
      lastVerifiedAt: true,
      knowledgeCutoff: true,
      provider: { select: { key: true, name: true, costCurrency: true, status: true } },
    },
  })

  // Convert DB models to client format
  const dbModelsForClient: ModelForClient[] = dbModels.map(m => ({
    id: m.id,
    providerModelId: m.providerModelId,
    displayName: m.displayName,
    contextWindow: m.contextWindow,
    maxOutputTokens: m.maxOutputTokens,
    capabilities: m.capabilities,
    inputPricePerMTok: m.inputPricePerMTok?.toString() ?? null,
    outputPricePerMTok: m.outputPricePerMTok?.toString() ?? null,
    status: m.status,
    lastVerifiedAt: m.lastVerifiedAt,
    knowledgeCutoff: m.knowledgeCutoff,
    provider: { key: m.provider.key, name: m.provider.name, costCurrency: m.provider.costCurrency, status: m.provider.status },
  }))

  // Fetch dynamic MeshAPI models if configured and not filtered by media type
  let meshapiModels: ModelForClient[] = []
  if (!mediaType) {
    try {
      if (await isTextProviderConfigured('meshapi')) {
        const meshapiResult = await listProviderModels('meshapi', request.signal, await getProviderApiKey('meshapi'))
        // Convert MeshAPI models to same format as DB models
        meshapiModels = meshapiResult.models.map(model => ({
          id: `meshapi:${model.id}`,
          providerModelId: model.id,
          displayName: model.displayName,
          contextWindow: model.contextWindow ?? null,
          maxOutputTokens: model.maxOutputTokens ?? null,
          capabilities: model.capabilities ?? {},
          inputPricePerMTok: model.inputPricePerMTok ?? null,
          outputPricePerMTok: model.outputPricePerMTok ?? null,
          status: 'OPERATIONAL',
          lastVerifiedAt: new Date(),
          knowledgeCutoff: null, // MeshAPI models typically don't have fixed knowledge cutoffs
          provider: { key: 'meshapi', name: 'MeshAPI', costCurrency: 'USD', status: 'OPERATIONAL' },
        }))
      }
    } catch {
      // Silently fail - MeshAPI models are optional enhancement
    }
  }

  // Combine DB models and MeshAPI models
  const models = [...dbModelsForClient, ...meshapiModels]

  // Determine capability filter based on media type
  let mediaCapability: string | null = null
  let filterFn: (capabilities: unknown) => boolean
  let entitlementFeature: string | null = null

  switch (mediaType) {
    case 'image':
      mediaCapability = 'imageGeneration'
      filterFn = (caps) => typeof caps === 'object' && caps !== null && !Array.isArray(caps) && (caps as Record<string, unknown>).imageGeneration === true
      entitlementFeature = 'image'
      break
    case 'video':
      mediaCapability = 'videoGeneration'
      filterFn = (caps) => typeof caps === 'object' && caps !== null && !Array.isArray(caps) && (caps as Record<string, unknown>).videoGeneration === true
      entitlementFeature = 'video'
      break
    case 'audio':
      mediaCapability = 'audioGeneration'
      filterFn = (caps) => typeof caps === 'object' && caps !== null && !Array.isArray(caps) && (caps as Record<string, unknown>).audioGeneration === true
      entitlementFeature = 'audio'
      break
    case 'animation':
      mediaCapability = 'animationGeneration'
      filterFn = (caps) => typeof caps === 'object' && caps !== null && !Array.isArray(caps) && (caps as Record<string, unknown>).animationGeneration === true
      entitlementFeature = 'animation'
      break
    default:
      mediaCapability = null
      filterFn = (caps) => typeof caps === 'object' && caps !== null && !Array.isArray(caps) && (caps as Record<string, unknown>).textGeneration === true
      entitlementFeature = 'chat'
  }

  const configuredProviderKeys = new Set((await Promise.all(
    [...new Set(models.map((model) => model.provider.key))].map(async (key) => {
      if (mediaCapability) return await isImageProviderConfigured(key) ? key : null
      return await isTextProviderConfigured(key) ? key : null
    }),
  )).filter((key): key is string => key !== null))

  let configuredModels = models
  if (mediaCapability) {
    configuredModels = models.filter((model) =>
      configuredProviderKeys.has(model.provider.key) &&
      filterFn(model.capabilities)
    )
  } else {
    // For chat: include flagship models, Ollama, and all MeshAPI models
    configuredModels = models.filter((model) => {
      const isFlagship = isFlagshipModel(model.provider.key, model.providerModelId)
      const isOllama = model.provider.key === 'ollama' && model.providerModelId === 'gemma4:12b'
      const isMeshapi = model.provider.key === 'meshapi'
      const isConfigured = configuredProviderKeys.has(model.provider.key)
      const supportsStreaming = supportsTextStreaming(model.capabilities)

      return (isFlagship || isOllama || isMeshapi) && isConfigured && supportsStreaming
    })
  }

  if (isOwnerAccount(user)) return NextResponse.json({ models: configuredModels })

  const subscription = user.subscriptions[0]
  if (!subscription) return NextResponse.json({ error: 'An active subscription or trial is required.' }, { status: 402 })

  if (mediaCapability && entitlementFeature) {
    return NextResponse.json({
      models: configuredModels.filter((model) =>
        hasFeatureEntitlement(subscription.plan.featureEntitlements, entitlementFeature) &&
        isModelEntitled(subscription.plan.featureEntitlements, `${model.provider.key}:${model.providerModelId}`)
      ),
    })
  }

  return NextResponse.json({
    models: configuredModels.filter((model) =>
      isChatModelEntitled(subscription.plan.featureEntitlements, `${model.provider.key}:${model.providerModelId}`)
    ),
  })
}
