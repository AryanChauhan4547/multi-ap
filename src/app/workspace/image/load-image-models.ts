import 'server-only'
import { getCachedConfiguredProviderKeys, getCachedOperationalModels } from '@/lib/server-cache'
import {
  hasFeatureEntitlement,
  hasPlatformAccess,
  isModelEntitled,
  isOwnerAccount,
} from '@/lib/access-control'
import type { getCurrentUser } from '@/lib/current-user'

export interface StudioImageModel {
  id: string
  displayName: string
  providerModelId: string
  capabilities: unknown
  provider: {
    key: string
    name: string
    costCurrency: string
  }
}

type CurrentUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>

export function hasImageAccess(user: CurrentUser): boolean {
  return (
    isOwnerAccount(user) ||
    (hasPlatformAccess(user) &&
      hasFeatureEntitlement(user.subscriptions[0]?.plan.featureEntitlements, 'image'))
  )
}

export async function loadConfiguredImageModels(
  user: CurrentUser,
): Promise<StudioImageModel[]> {
  const [allModels, configuredProviders] = await Promise.all([
    getCachedOperationalModels(),
    getCachedConfiguredProviderKeys(),
  ])

  const candidates = allModels.filter((model) => {
    const caps = model.capabilities
    return (
      typeof caps === 'object' &&
      caps !== null &&
      !Array.isArray(caps) &&
      (caps as Record<string, unknown>).imageGeneration === true
    )
  })

  const owner = isOwnerAccount(user)
  const entitlements = user.subscriptions[0]?.plan.featureEntitlements

  const available = candidates.filter((model) => {
    if (!configuredProviders.has(model.provider.key)) return false
    if (!owner && !isModelEntitled(entitlements, `${model.provider.key}:${model.providerModelId}`)) {
      return false
    }
    return true
  })

  const providerPriority: Record<string, number> = {
    'local-z-image': 0,
    'pollinations-image': 1,
    'hf-zerogpu': 2,
    'subnp-image': 3,
    'gemini-vector-image': 4,
    'tongyi-image': 5,
    gemini: 6,
    openai: 7,
  }

  return available.sort((a, b) => {
    const pa = providerPriority[a.provider.key] ?? 99
    const pb = providerPriority[b.provider.key] ?? 99
    if (pa !== pb) return pa - pb
    return a.displayName.localeCompare(b.displayName)
  })
}
