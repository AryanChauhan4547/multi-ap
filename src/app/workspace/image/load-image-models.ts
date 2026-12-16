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
  const sub = user.subscriptions[0]
  if (sub) {
    return hasPlatformAccess(user) && hasFeatureEntitlement(sub.plan.featureEntitlements, 'image')
  }
  return isOwnerAccount(user)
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

  const sub = user.subscriptions[0]
  const enforcePlanEntitlements = Boolean(sub)
  const entitlements = sub?.plan.featureEntitlements

  const available = candidates.filter((model) => {
    if (!configuredProviders.has(model.provider.key)) return false
    if (enforcePlanEntitlements && !isModelEntitled(entitlements, `${model.provider.key}:${model.providerModelId}`)) {
      return false
    }
    return true
  })

  const providerPriority: Record<string, number> = {
    'local-z-image': 0,
    'pollinations-image': 1,
    cloudflare: 2,
    'hf-zerogpu': 3,
    'tongyi-image': 4,
    'gemini-vector-image': 5,
    'subnp-image': 6,
    gemini: 7,
    openai: 8,
  }

  return available.sort((a, b) => {
    if (a.providerModelId === 'sana' && b.providerModelId !== 'sana') return -1
    if (b.providerModelId === 'sana' && a.providerModelId !== 'sana') return 1
    const af = Boolean((a.capabilities as Record<string, unknown> | null)?.flagged === true)
    const bf = Boolean((b.capabilities as Record<string, unknown> | null)?.flagged === true)
    if (af !== bf) return Number(af) - Number(bf)
    const pa = providerPriority[a.provider.key] ?? 99
    const pb = providerPriority[b.provider.key] ?? 99
    if (pa !== pb) return pa - pb
    return a.displayName.localeCompare(b.displayName)
  })
}
