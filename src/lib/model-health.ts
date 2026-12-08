import type { PrismaClient } from '@/generated/prisma/client'
import { isTextProviderConfigured } from './providers'
import { supportsTextStreaming } from './model-capabilities'
import { isAllowedChatModel } from './flagship-models'
import { isChatModelEntitled, isOwnerAccount, type AccessPrincipal } from './access-control'

export type ModelHealthStatus = 'available' | 'busy' | 'connecting' | 'unavailable' | 'recovering'

interface HealthRecord {
  status: ModelHealthStatus
  failures: number
  lastFailureAt: number | null
  lastSuccessAt: number | null
}

const healthMap = new Map<string, HealthRecord>()
const RECOVERY_WINDOW_MS = 60_000

export function recordModelSuccess(modelKey: string) {
  healthMap.set(modelKey, {
    status: 'available',
    failures: 0,
    lastFailureAt: null,
    lastSuccessAt: Date.now(),
  })
}

export function recordModelFailure(modelKey: string) {
  const prev = healthMap.get(modelKey)
  const failures = (prev?.failures ?? 0) + 1
  healthMap.set(modelKey, {
    status: failures >= 2 ? 'unavailable' : 'recovering',
    failures,
    lastFailureAt: Date.now(),
    lastSuccessAt: prev?.lastSuccessAt ?? null,
  })
}

export function getModelHealthStatus(modelKey: string): ModelHealthStatus {
  const rec = healthMap.get(modelKey)
  if (!rec) return 'available'
  if (rec.status === 'unavailable' && rec.lastFailureAt && Date.now() - rec.lastFailureAt > RECOVERY_WINDOW_MS) {
    return 'recovering'
  }
  return rec.status
}

export async function findCompatibleFallbackModel(
  db: PrismaClient,
  failedModelId: string,
  user: AccessPrincipal & { subscriptions: Array<{ plan: { featureEntitlements: unknown } }> },
) {
  const candidates = await db.aIModel.findMany({
    where: {
      id: { not: failedModelId },
      status: 'OPERATIONAL',
      provider: { status: 'OPERATIONAL' },
    },
    select: {
      id: true,
      displayName: true,
      providerModelId: true,
      capabilities: true,
      provider: { select: { key: true } },
    },
  })

  const owner = isOwnerAccount(user)
  const entitlements = user.subscriptions[0]?.plan.featureEntitlements

  for (const candidate of candidates) {
    const key = `${candidate.provider.key}:${candidate.providerModelId}`
    if (getModelHealthStatus(key) === 'unavailable') continue
    if (!isAllowedChatModel(candidate.provider.key, candidate.providerModelId)) continue
    if (!supportsTextStreaming(candidate.capabilities)) continue
    if (!owner && !isChatModelEntitled(entitlements, key)) continue
    if (await isTextProviderConfigured(candidate.provider.key)) {
      return candidate
    }
  }
  return null
}
