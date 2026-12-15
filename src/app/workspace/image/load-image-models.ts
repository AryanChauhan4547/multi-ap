import 'server-only'
import { getPrisma } from '@/lib/prisma'
import { isImageProviderConfigured } from '@/lib/image-providers'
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
  const candidates = await getPrisma().aIModel.findMany({
    where: {
      status: 'OPERATIONAL',
      provider: { status: 'OPERATIONAL' },
      capabilities: { path: ['imageGeneration'], equals: true },
    },
    select: {
      id: true,
      displayName: true,
      providerModelId: true,
      capabilities: true,
      provider: { select: { key: true, name: true, costCurrency: true } },
    },
  })

  const owner = isOwnerAccount(user)
  const entitlements = user.subscriptions[0]?.plan.featureEntitlements

  const available = await Promise.all(
    candidates.map(async (model) => {
      const configured = await isImageProviderConfigured(model.provider.key)
      if (!configured) return null
      if (!owner && !isModelEntitled(entitlements, `${model.provider.key}:${model.providerModelId}`)) {
        return null
      }
      return model
    }),
  )

  const providerPriority: Record<string, number> = {
    'local-z-image': 0,
    'tongyi-image': 1,
    'hf-zerogpu': 2,
    gemini: 3,
    openai: 4,
  }

  return available
    .filter((model): model is NonNullable<typeof model> => model !== null)
    .sort((a, b) => {
      const pa = providerPriority[a.provider.key] ?? 99
      const pb = providerPriority[b.provider.key] ?? 99
      if (pa !== pb) return pa - pb
      return a.displayName.localeCompare(b.displayName)
    })
}
