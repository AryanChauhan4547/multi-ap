import { NextResponse } from 'next/server'
import { isChatModelEntitled, isOwnerAccount, hasFeatureEntitlement, isModelEntitled } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'
import { getPrisma } from '@/lib/prisma'
import { isTextProviderConfigured } from '@/lib/providers'
import { isImageProviderConfigured } from '@/lib/image-providers'
import { supportsTextStreaming } from '@/lib/model-capabilities'
import { isAllowedChatModel } from '@/lib/flagship-models'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const mediaType = new URL(request.url).searchParams.get('type')
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })

  const models = await getPrisma().aIModel.findMany({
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
      provider: { select: { key: true, name: true, costCurrency: true, status: true } },
    },
  })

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
    configuredModels = models.filter((model) =>
      isAllowedChatModel(model.provider.key, model.providerModelId) &&
      configuredProviderKeys.has(model.provider.key) &&
      supportsTextStreaming(model.capabilities)
    )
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
