import { NextResponse } from 'next/server'
import { isChatModelEntitled, isOwnerAccount, hasFeatureEntitlement, isModelEntitled } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'
import { getCachedConfiguredProviderKeys, getCachedOperationalModels } from '@/lib/server-cache'
import { supportsTextStreaming } from '@/lib/model-capabilities'
import { isAllowedChatModel } from '@/lib/flagship-models'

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

  if (mediaType === 'video') return NextResponse.json({ models: [] })

  // Fetch cached operational models & batched provider credential set (zero N+1 queries)
  const [models, configuredProviderKeys] = await Promise.all([
    getCachedOperationalModels(),
    getCachedConfiguredProviderKeys(),
  ])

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

  let configuredModels = models
  if (mediaCapability) {
    configuredModels = models.filter((model) =>
      configuredProviderKeys.has(model.provider.key) &&
      filterFn(model.capabilities)
    )
  } else {
    configuredModels = models.filter((model) => {
      const isAllowed = isAllowedChatModel(model.provider.key, model.providerModelId)
      const isConfigured = configuredProviderKeys.has(model.provider.key)
      const supportsStreaming = supportsTextStreaming(model.capabilities)

      return isAllowed && isConfigured && supportsStreaming
    })
  }

  const subscription = user.subscriptions[0]
  if (!subscription) {
    if (isOwnerAccount(user)) return NextResponse.json({ models: configuredModels })
    return NextResponse.json({ error: 'An active subscription or trial is required.' }, { status: 402 })
  }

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
