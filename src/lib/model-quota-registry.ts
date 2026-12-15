export type QuotaScope = 'model' | 'provider' | 'pool'
export type QuotaUnit = 'requests' | 'images' | 'tokens'

export interface ModelQuotaSpec {
  scope: QuotaScope
  bucketKey: string
  unit: QuotaUnit
  unitLabel: 'reqs' | 'imgs' | 'toks'
  dailyLimit: number
  weeklyLimit: number
  monthlyLimit: number
  scopeLabel: string
}

export interface QuotaModelInput {
  id: string
  displayName?: string
  providerModelId: string
  capabilities?: unknown
  provider: {
    key: string
    name?: string
  }
}

function readDailyLimitFromCaps(capabilities: unknown): number | null {
  if (typeof capabilities === 'object' && capabilities !== null && !Array.isArray(capabilities)) {
    const raw = (capabilities as Record<string, unknown>).dailyLimit
    if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return Math.round(raw)
  }
  return null
}

function isImageModel(model: QuotaModelInput, mode?: 'chat' | 'image'): boolean {
  if (mode === 'image') return true
  if (typeof model.capabilities === 'object' && model.capabilities !== null && !Array.isArray(model.capabilities)) {
    return (model.capabilities as Record<string, unknown>).imageGeneration === true
  }
  return false
}

/**
 * Resolves the real upstream daily / weekly / monthly quota for any specific
 * chat or image model. Shared-quota providers (OpenRouter 50/day, Cohere 1,000/mo,
 * HF ZeroGPU 25/day) share a provider bucket; per-model providers track per model.
 */
export function resolveModelQuotaSpec(
  model: QuotaModelInput,
  mode?: 'chat' | 'image',
): ModelQuotaSpec {
  const providerKey = model.provider.key
  const pmId = model.providerModelId.toLowerCase()

  if (isImageModel(model, mode)) {
    const capDaily = readDailyLimitFromCaps(model.capabilities)
    if (providerKey === 'pollinations-image') {
      const daily = capDaily ?? 120
      return {
        scope: 'model',
        bucketKey: model.id,
        unit: 'images',
        unitLabel: 'imgs',
        dailyLimit: daily,
        weeklyLimit: daily * 7,
        monthlyLimit: daily * 30,
        scopeLabel: 'Per-model image limit',
      }
    }
    if (providerKey === 'gemini-vector-image') {
      const daily = capDaily ?? 250
      return {
        scope: 'model',
        bucketKey: model.id,
        unit: 'images',
        unitLabel: 'imgs',
        dailyLimit: daily,
        weeklyLimit: daily * 7,
        monthlyLimit: daily * 30,
        scopeLabel: 'Per-model Gemini limit',
      }
    }
    if (providerKey === 'subnp-image') {
      const daily = capDaily ?? 40
      return {
        scope: 'model',
        bucketKey: model.id,
        unit: 'images',
        unitLabel: 'imgs',
        dailyLimit: daily,
        weeklyLimit: daily * 7,
        monthlyLimit: daily * 30,
        scopeLabel: 'Per-model relay limit',
      }
    }
    if (providerKey === 'hf-zerogpu' || providerKey === 'tongyi-image') {
      const daily = capDaily ?? 25
      return {
        scope: 'provider',
        bucketKey: 'hf-zerogpu',
        unit: 'images',
        unitLabel: 'imgs',
        dailyLimit: daily,
        weeklyLimit: daily * 7,
        monthlyLimit: daily * 30,
        scopeLabel: 'Shared ZeroGPU pool',
      }
    }
    const daily = capDaily ?? 25
    return {
      scope: 'model',
      bucketKey: model.id,
      unit: 'images',
      unitLabel: 'imgs',
      dailyLimit: daily,
      weeklyLimit: daily * 7,
      monthlyLimit: daily * 30,
      scopeLabel: 'Per-model image limit',
    }
  }

  switch (providerKey) {
    case 'groq':
      return {
        scope: 'model',
        bucketKey: model.id,
        unit: 'requests',
        unitLabel: 'reqs',
        dailyLimit: 100,
        weeklyLimit: 700,
        monthlyLimit: 3_000,
        scopeLabel: 'Per-model Groq limit',
      }
    case 'gemini': {
      const isLiteOrGemma = pmId.includes('flash-lite') || pmId.includes('gemma')
      const daily = isLiteOrGemma ? 1_000 : 250
      return {
        scope: 'model',
        bucketKey: model.id,
        unit: 'requests',
        unitLabel: 'reqs',
        dailyLimit: daily,
        weeklyLimit: daily * 7,
        monthlyLimit: daily * 30,
        scopeLabel: isLiteOrGemma ? 'Per-model Gemini Lite limit' : 'Per-model Gemini Flash limit',
      }
    }
    case 'openrouter':
      return {
        scope: 'provider',
        bucketKey: 'openrouter',
        unit: 'requests',
        unitLabel: 'reqs',
        dailyLimit: 50,
        weeklyLimit: 350,
        monthlyLimit: 1_500,
        scopeLabel: 'Shared OpenRouter pool (50/day)',
      }
    case 'nvidia':
      return {
        scope: 'model',
        bucketKey: model.id,
        unit: 'requests',
        unitLabel: 'reqs',
        dailyLimit: 1_000,
        weeklyLimit: 7_000,
        monthlyLimit: 30_000,
        scopeLabel: 'Per-model NVIDIA NIM limit',
      }
    case 'cohere':
      return {
        scope: 'provider',
        bucketKey: 'cohere',
        unit: 'requests',
        unitLabel: 'reqs',
        dailyLimit: 35,
        weeklyLimit: 250,
        monthlyLimit: 1_000,
        scopeLabel: 'Shared Cohere Trial pool (1,000/mo)',
      }
    case 'sambanova':
      return {
        scope: 'model',
        bucketKey: model.id,
        unit: 'requests',
        unitLabel: 'reqs',
        dailyLimit: 20,
        weeklyLimit: 140,
        monthlyLimit: 600,
        scopeLabel: 'Per-model SambaNova limit',
      }
    case 'cloudflare':
      return {
        scope: 'provider',
        bucketKey: 'cloudflare',
        unit: 'requests',
        unitLabel: 'reqs',
        dailyLimit: 1_500,
        weeklyLimit: 10_500,
        monthlyLimit: 45_000,
        scopeLabel: 'Shared Cloudflare Workers AI pool',
      }
    case 'ollama':
      return {
        scope: 'model',
        bucketKey: model.id,
        unit: 'requests',
        unitLabel: 'reqs',
        dailyLimit: 10_000,
        weeklyLimit: 70_000,
        monthlyLimit: 300_000,
        scopeLabel: 'Local Ollama (unlimited)',
      }
    default:
      return {
        scope: 'model',
        bucketKey: model.id,
        unit: 'requests',
        unitLabel: 'reqs',
        dailyLimit: 250,
        weeklyLimit: 1_750,
        monthlyLimit: 7_500,
        scopeLabel: 'Per-model limit',
      }
  }
}

/**
 * Computes deduplicated combined pool limits across all operational models
 * (used when Auto Route is selected in Chat, or when no model is selected).
 */
export function resolveCombinedPoolQuota(
  models: QuotaModelInput[],
  mode: 'chat' | 'image',
): ModelQuotaSpec {
  const seenSharedBuckets = new Set<string>()
  let daily = 0
  let weekly = 0
  let monthly = 0

  for (const model of models) {
    const spec = resolveModelQuotaSpec(model, mode)
    if (spec.scope === 'provider') {
      if (seenSharedBuckets.has(spec.bucketKey)) continue
      seenSharedBuckets.add(spec.bucketKey)
    }
    daily += spec.dailyLimit
    weekly += spec.weeklyLimit
    monthly += spec.monthlyLimit
  }

  if (daily <= 0) {
    daily = mode === 'image' ? 250 : 1_000
    weekly = daily * 7
    monthly = daily * 30
  }

  return {
    scope: 'pool',
    bucketKey: `pool:${mode}`,
    unit: mode === 'image' ? 'images' : 'requests',
    unitLabel: mode === 'image' ? 'imgs' : 'reqs',
    dailyLimit: daily,
    weeklyLimit: weekly,
    monthlyLimit: monthly,
    scopeLabel: mode === 'image' ? 'Combined image engine pool' : 'Combined Auto Route pool',
  }
}
