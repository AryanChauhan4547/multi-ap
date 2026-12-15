export type QuotaScope = 'model' | 'pool'
export type QuotaUnit = 'requests' | 'images' | 'tokens'

export interface ModelQuotaSpec {
  scope: QuotaScope
  bucketKey: string
  sharedProviderKey?: string
  sharedDailyLimit?: number
  sharedMonthlyLimit?: number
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

function scaleForPlan(baseDaily: number, planKey?: string): number {
  switch ((planKey || '').toLowerCase()) {
    case 'free':
      return Math.max(5, Math.min(25, Math.round(baseDaily * 0.1)))
    case 'pro':
      return Math.max(15, Math.min(200, Math.round(baseDaily * 0.45)))
    case 'ultra':
    default:
      return baseDaily
  }
}

/**
 * Resolves the real per-model daily / weekly / monthly quota for EVERY individual
 * chat or image model, scaled truthfully by the user's active subscription plan
 * (`free`, `pro`, `ultra`). Every model tracks its own independent usage counter
 * (`scope: 'model'`, `bucketKey: model.id`), while exposing any upstream shared
 * provider ceiling for transparency in the details popover.
 */
export function resolveModelQuotaSpec(
  model: QuotaModelInput,
  mode?: 'chat' | 'image',
  planKey?: string,
): ModelQuotaSpec {
  const providerKey = model.provider.key
  const pmId = model.providerModelId.toLowerCase()
  const tier = (planKey || 'ultra').toLowerCase()
  const tierTag = tier === 'free' ? 'Free' : tier === 'pro' ? 'Pro' : 'Ultra'

  if (isImageModel(model, mode)) {
    const capDaily = readDailyLimitFromCaps(model.capabilities)
    if (tier === 'free') {
      return {
        scope: 'model',
        bucketKey: model.id,
        unit: 'images',
        unitLabel: 'imgs',
        dailyLimit: 0,
        weeklyLimit: 0,
        monthlyLimit: 0,
        scopeLabel: 'Upgrade to Pro/Ultra for Image Studio',
      }
    }
    if (providerKey === 'pollinations-image') {
      const defaultUltra =
        pmId === 'sana'
          ? 120
          : pmId === 'turbo'
            ? 100
            : pmId.includes('z-image') || pmId.includes('moss') || pmId.includes('klein') || pmId === 'flux'
              ? 60
              : pmId.includes('flux.1.1-pro')
                ? 15
                : 35
      const daily = tier === 'pro' ? Math.min(25, capDaily ?? 25) : (capDaily ?? defaultUltra)
      const label = pmId === 'sana'
        ? 'SANA'
        : pmId.includes('z-image')
          ? 'Z-Image Turbo'
          : pmId.includes('moss')
            ? 'MOSS Image'
            : pmId.includes('klein')
              ? 'FLUX.2 Klein'
              : pmId.includes('kontext')
                ? 'FLUX.1 Kontext'
                : pmId.includes('flux.1.1-pro')
                  ? 'FLUX 1.1 Pro'
                  : pmId.includes('flux.2-flex')
                    ? 'FLUX.2 Flex'
                    : pmId === 'flux'
                      ? 'FLUX.1'
                      : pmId === 'turbo'
                        ? 'SDXL Turbo'
                        : 'GPT-Image'
      return {
        scope: 'model',
        bucketKey: model.id,
        unit: 'images',
        unitLabel: 'imgs',
        dailyLimit: daily,
        weeklyLimit: daily * 7,
        monthlyLimit: daily * 30,
        scopeLabel: `${tierTag} · Per-model ${label} quota`,
      }
    }
    if (providerKey === 'gemini-vector-image') {
      const daily = tier === 'pro' ? 50 : Math.min(200, capDaily ?? 200)
      return {
        scope: 'model',
        bucketKey: model.id,
        unit: 'images',
        unitLabel: 'imgs',
        dailyLimit: daily,
        weeklyLimit: daily * 7,
        monthlyLimit: daily * 30,
        scopeLabel: `${tierTag} · Per-model Gemini Vector quota`,
      }
    }
    if (providerKey === 'subnp-image') {
      const daily = tier === 'pro' ? 15 : (capDaily ?? 40)
      return {
        scope: 'model',
        bucketKey: model.id,
        unit: 'images',
        unitLabel: 'imgs',
        dailyLimit: daily,
        weeklyLimit: daily * 7,
        monthlyLimit: daily * 30,
        scopeLabel: `${tierTag} · Per-model FLUX Relay quota`,
      }
    }
    if (providerKey === 'cloudflare') {
      const daily = tier === 'pro' ? 35 : (capDaily ?? 150)
      return {
        scope: 'model',
        bucketKey: model.id,
        sharedProviderKey: 'cloudflare',
        sharedDailyLimit: 150,
        unit: 'images',
        unitLabel: 'imgs',
        dailyLimit: daily,
        weeklyLimit: daily * 7,
        monthlyLimit: daily * 30,
        scopeLabel: `${tierTag} · Per-model Workers AI (10K Neurons/d)`,
      }
    }
    if (providerKey === 'hf-zerogpu' || providerKey === 'tongyi-image') {
      const daily = tier === 'pro' ? 10 : (capDaily ?? 25)
      return {
        scope: 'model',
        bucketKey: model.id,
        sharedProviderKey: 'hf-zerogpu',
        sharedDailyLimit: 25,
        unit: 'images',
        unitLabel: 'imgs',
        dailyLimit: daily,
        weeklyLimit: daily * 7,
        monthlyLimit: daily * 30,
        scopeLabel: `${tierTag} · Per-model ZeroGPU quota`,
      }
    }
    const daily = tier === 'pro' ? 15 : (capDaily ?? 25)
    return {
      scope: 'model',
      bucketKey: model.id,
      unit: 'images',
      unitLabel: 'imgs',
      dailyLimit: daily,
      weeklyLimit: daily * 7,
      monthlyLimit: daily * 30,
      scopeLabel: `${tierTag} · Per-model image limit`,
    }
  }

  // Individual per-model daily quota calibrated to real upstream size/tier + plan
  switch (providerKey) {
    case 'groq': {
      const baseDaily = pmId.includes('120b') ? 80 : pmId.includes('qwen') ? 100 : 150
      const daily = scaleForPlan(baseDaily, tier)
      return {
        scope: 'model',
        bucketKey: model.id,
        unit: 'requests',
        unitLabel: 'reqs',
        dailyLimit: daily,
        weeklyLimit: daily * 7,
        monthlyLimit: daily * 30,
        scopeLabel: `${tierTag} · Per-model Groq limit`,
      }
    }
    case 'gemini': {
      const baseDaily = pmId.includes('gemma')
        ? 600
        : pmId.includes('flash-lite')
          ? 500
          : pmId.includes('preview')
            ? 150
            : 200
      const daily = scaleForPlan(baseDaily, tier)
      return {
        scope: 'model',
        bucketKey: model.id,
        unit: 'requests',
        unitLabel: 'reqs',
        dailyLimit: daily,
        weeklyLimit: daily * 7,
        monthlyLimit: daily * 30,
        scopeLabel: `${tierTag} · Per-model Gemini limit`,
      }
    }
    case 'openrouter': {
      const baseDaily = pmId.includes('550b') ? 30 : pmId.includes('1.7b') ? 50 : 40
      const daily = scaleForPlan(baseDaily, tier)
      return {
        scope: 'model',
        bucketKey: model.id,
        sharedProviderKey: 'openrouter',
        sharedDailyLimit: 50,
        unit: 'requests',
        unitLabel: 'reqs',
        dailyLimit: daily,
        weeklyLimit: daily * 7,
        monthlyLimit: daily * 30,
        scopeLabel: `${tierTag} · Per-model OpenRouter limit`,
      }
    }
    case 'nvidia': {
      const baseDaily =
        pmId.includes('550b') || pmId.includes('120b')
          ? 120
          : pmId.includes('step-5') || pmId.includes('nano-omni') || pmId.includes('laguna')
            ? 200
            : 300
      const daily = scaleForPlan(baseDaily, tier)
      return {
        scope: 'model',
        bucketKey: model.id,
        unit: 'requests',
        unitLabel: 'reqs',
        dailyLimit: daily,
        weeklyLimit: daily * 7,
        monthlyLimit: daily * 30,
        scopeLabel: `${tierTag} · Per-model NVIDIA NIM limit`,
      }
    }
    case 'cohere': {
      const baseDaily =
        pmId.includes('tiny-aya') || pmId.includes('north-') || pmId.includes('r7b')
          ? 50
          : pmId.includes('reasoning') || pmId.includes('plus')
            ? 25
            : 35
      const daily = scaleForPlan(baseDaily, tier)
      const monthly = tier === 'free' ? daily * 30 : tier === 'pro' ? Math.min(450, daily * 25) : Math.min(1_000, daily * 28)
      return {
        scope: 'model',
        bucketKey: model.id,
        sharedProviderKey: 'cohere',
        sharedMonthlyLimit: 1_000,
        unit: 'requests',
        unitLabel: 'reqs',
        dailyLimit: daily,
        weeklyLimit: daily * 7,
        monthlyLimit: monthly,
        scopeLabel: `${tierTag} · Per-model Cohere limit`,
      }
    }
    case 'cloudflare': {
      const daily = scaleForPlan(600, tier)
      return {
        scope: 'model',
        bucketKey: model.id,
        sharedProviderKey: 'cloudflare',
        sharedDailyLimit: 1500,
        unit: 'requests',
        unitLabel: 'reqs',
        dailyLimit: daily,
        weeklyLimit: daily * 7,
        monthlyLimit: daily * 30,
        scopeLabel: `${tierTag} · Per-model Cloudflare Workers AI (10K Neurons/d)`,
      }
    }
    case 'ovhcloud': {
      const daily = scaleForPlan(120, tier)
      return {
        scope: 'model',
        bucketKey: model.id,
        sharedProviderKey: 'ovhcloud',
        sharedDailyLimit: 300,
        unit: 'requests',
        unitLabel: 'reqs',
        dailyLimit: daily,
        weeklyLimit: daily * 7,
        monthlyLimit: daily * 30,
        scopeLabel: `${tierTag} · Per-model OVHcloud (2 RPM pool)`,
      }
    }
    case 'pollinations': {
      const baseDaily = pmId.includes('nano') || pmId.includes('hy4') || pmId.includes('flash') ? 300 : pmId.includes('gpt-6') ? 100 : 180
      const daily = scaleForPlan(baseDaily, tier)
      return {
        scope: 'model',
        bucketKey: model.id,
        unit: 'requests',
        unitLabel: 'reqs',
        dailyLimit: daily,
        weeklyLimit: daily * 7,
        monthlyLimit: daily * 30,
        scopeLabel: `${tierTag} · Per-model Pollinations limit`,
      }
    }
    case 'ollama': {
      const daily = 10_000
      return {
        scope: 'model',
        bucketKey: model.id,
        unit: 'requests',
        unitLabel: 'reqs',
        dailyLimit: daily,
        weeklyLimit: daily * 7,
        monthlyLimit: daily * 30,
        scopeLabel: 'Local Ollama (unlimited)',
      }
    }
    default: {
      const daily = scaleForPlan(120, tier)
      return {
        scope: 'model',
        bucketKey: model.id,
        unit: 'requests',
        unitLabel: 'reqs',
        dailyLimit: daily,
        weeklyLimit: daily * 7,
        monthlyLimit: daily * 30,
        scopeLabel: `${tierTag} · Per-model limit`,
      }
    }
  }
}

/**
 * Computes combined pool limits across the user's entitled models
 * (used when Auto Route is active in Chat, or when no single model is selected).
 */
export function resolveCombinedPoolQuota(
  models: QuotaModelInput[],
  mode: 'chat' | 'image',
  planKey?: string,
): ModelQuotaSpec {
  let daily = 0
  let weekly = 0
  let monthly = 0

  for (const model of models) {
    const spec = resolveModelQuotaSpec(model, mode, planKey)
    daily += spec.dailyLimit
    weekly += spec.weeklyLimit
    monthly += spec.monthlyLimit
  }

  if (daily <= 0) {
    daily = scaleForPlan(mode === 'image' ? 200 : 500, planKey)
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
