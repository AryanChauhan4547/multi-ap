import 'server-only'
import { getPrisma } from '@/lib/prisma'
import { PROVIDER_CREDENTIAL_ENVIRONMENT_KEYS } from '@/lib/providers/provider-config'

const DEFAULT_TTL_MS = 60_000
const STALE_RECOVERY_THROTTLE_MS = 30_000

export interface CachedOperationalModel {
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
  provider: {
    key: string
    name: string
    costCurrency: string
    status: string
  }
}

interface CacheEntry<T> {
  value: T
  expiresAt: number
}

let operationalModelsCache: CacheEntry<CachedOperationalModel[]> | null = null
let operationalModelsInFlight: Promise<CachedOperationalModel[]> | null = null

export interface CachedActivePlan {
  id: string
  key: string
  name: string
  description: string | null
  currency: string
  monthlyPriceMinor: number | null
  yearlyPriceMinor: number | null
  trialDays: number
  monthlyTokenAllowance: bigint | null
  featureEntitlements: unknown
  isActive: boolean
}

let activePlansCache: CacheEntry<CachedActivePlan[]> | null = null
let activePlansInFlight: Promise<CachedActivePlan[]> | null = null

let providerCredentialSetCache: CacheEntry<Set<string>> | null = null
let providerCredentialSetInFlight: Promise<Set<string>> | null = null

const lastRecoveryCheckByUser = new Map<string, number>()

export function invalidateModelCatalogCache(): void {
  operationalModelsCache = null
  providerCredentialSetCache = null
}

export function invalidatePlanCatalogCache(): void {
  activePlansCache = null
}

export async function getCachedActivePlans(ttlMs = DEFAULT_TTL_MS): Promise<CachedActivePlan[]> {
  const now = Date.now()
  if (activePlansCache && activePlansCache.expiresAt > now) {
    return activePlansCache.value
  }
  if (activePlansInFlight) return activePlansInFlight

  activePlansInFlight = (async () => {
    try {
      const rows = await getPrisma().subscriptionPlan.findMany({
        where: { isActive: true },
        orderBy: [{ monthlyPriceMinor: 'asc' }, { createdAt: 'asc' }],
        select: {
          id: true,
          key: true,
          name: true,
          description: true,
          currency: true,
          monthlyPriceMinor: true,
          yearlyPriceMinor: true,
          trialDays: true,
          monthlyTokenAllowance: true,
          featureEntitlements: true,
          isActive: true,
        },
      })
      activePlansCache = { value: rows, expiresAt: Date.now() + ttlMs }
      return rows
    } finally {
      activePlansInFlight = null
    }
  })()

  return activePlansInFlight
}

/**
 * Returns all OPERATIONAL models whose parent provider is OPERATIONAL,
 * cached in memory for 60s to avoid repeated catalog queries across routes.
 */
export async function getCachedOperationalModels(ttlMs = DEFAULT_TTL_MS): Promise<CachedOperationalModel[]> {
  const now = Date.now()
  if (operationalModelsCache && operationalModelsCache.expiresAt > now) {
    return operationalModelsCache.value
  }
  if (operationalModelsInFlight) return operationalModelsInFlight

  operationalModelsInFlight = (async () => {
    try {
      const rows = await getPrisma().aIModel.findMany({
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

      const normalized: CachedOperationalModel[] = rows.map((m) => ({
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
        provider: {
          key: m.provider.key,
          name: m.provider.name,
          costCurrency: m.provider.costCurrency,
          status: m.provider.status,
        },
      }))

      operationalModelsCache = { value: normalized, expiresAt: Date.now() + ttlMs }
      return normalized
    } finally {
      operationalModelsInFlight = null
    }
  })()

  return operationalModelsInFlight
}

/**
 * Batches provider credential presence (env vars + ONE DB query for encrypted credentials)
 * and caches the resulting Set<providerKey> for 60s, eliminating N+1 provider lookups.
 */
export async function getCachedConfiguredProviderKeys(ttlMs = DEFAULT_TTL_MS): Promise<Set<string>> {
  const now = Date.now()
  if (providerCredentialSetCache && providerCredentialSetCache.expiresAt > now) {
    return providerCredentialSetCache.value
  }
  if (providerCredentialSetInFlight) return providerCredentialSetInFlight

  providerCredentialSetInFlight = (async () => {
    try {
      const configured = new Set<string>([
        'hf-zerogpu',
        'tongyi-image',
        'pollinations-image',
        'subnp-image',
      ])

      for (const [providerKey, envVar] of Object.entries(PROVIDER_CREDENTIAL_ENVIRONMENT_KEYS)) {
        if (providerKey === 'ollama' || providerKey === 'ovhcloud') {
          if (process.env[envVar]?.trim() === 'true') configured.add(providerKey)
          continue
        }
        if (envVar && process.env[envVar]?.trim()) {
          configured.add(providerKey)
        }
      }

      if (process.env.DATABASE_URL && process.env.PROVIDER_CREDENTIAL_ENCRYPTION_KEY?.trim()) {
        const dbProviders = await getPrisma().provider.findMany({
          where: { encryptedCredential: { not: null } },
          select: { key: true },
        })
        for (const row of dbProviders) {
          configured.add(row.key)
        }
      }

      // Cloudflare Workers AI requires account ID or email in addition to key
      if (
        configured.has('cloudflare') &&
        !process.env.CLOUDFLARE_ACCOUNT_ID?.trim() &&
        !process.env.CLOUDFLARE_EMAIL?.trim()
      ) {
        configured.delete('cloudflare')
      }

      // Gemini vector image uses GEMINI_API_KEY
      if (configured.has('gemini')) {
        configured.add('gemini-vector-image')
      }

      providerCredentialSetCache = { value: configured, expiresAt: Date.now() + ttlMs }
      return configured
    } finally {
      providerCredentialSetInFlight = null
    }
  })()

  return providerCredentialSetInFlight
}

/**
 * Throttles stale chat reservation recovery on read paths (GET /api/conversations)
 * to at most once every 30s per user, preventing redundant DB checks on every click.
 */
export function shouldRunStaleRecovery(userId: string): boolean {
  const now = Date.now()
  const last = lastRecoveryCheckByUser.get(userId)
  if (last !== undefined && now - last < STALE_RECOVERY_THROTTLE_MS) {
    return false
  }
  lastRecoveryCheckByUser.set(userId, now)
  if (lastRecoveryCheckByUser.size > 500) {
    const oldestKey = lastRecoveryCheckByUser.keys().next().value
    if (oldestKey) lastRecoveryCheckByUser.delete(oldestKey)
  }
  return true
}
