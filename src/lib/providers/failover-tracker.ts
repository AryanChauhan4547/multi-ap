const MODEL_COOLDOWN_MS = 90_000
const PROVIDER_COOLDOWN_MS = 10 * 60_000

interface CooldownEntry {
  until: number
  reason: string
}

const modelCooldowns = new Map<string, CooldownEntry>()
const providerCooldowns = new Map<string, CooldownEntry>()

const FAILOVER_HTTP_STATUSES = new Set([401, 402, 403, 404, 408, 409, 410, 422, 429, 500, 502, 503, 504])
const NON_FAILOVER_CODES = new Set([
  'CLIENT_CANCELLED',
  'GENERATION_PAUSED',
  'OUTPUT_LIMIT_EXCEEDED',
])
const FAILOVER_CODE_PATTERN =
  /RATE_LIMIT|QUOTA|RESOURCE_EXHAUSTED|INSUFFICIENT|PAYMENT|BILLING|CREDIT|BALANCE|EXPIRED|UNAVAILABLE|OVERLOADED|TIMEOUT|EMPTY_RESPONSE|EMPTY_GENERATION|STREAM_INCOMPLETE|STREAM_EMPTY|UPSTREAM_ERROR|NO_SERVING_CAPACITY|HTTP_40[123489]|HTTP_410|HTTP_422|HTTP_429|HTTP_5\d\d/i
const PROVIDER_EXHAUSTION_PATTERN =
  /INSUFFICIENT|PAYMENT|BILLING|CREDIT|BALANCE|INVALID_API_KEY|UNAUTHORIZED|HTTP_401|HTTP_402/i

export function isFailoverEligibleError(status: number | null, code: string): boolean {
  const normalized = (code || '').trim().toUpperCase()
  if (NON_FAILOVER_CODES.has(normalized)) return false
  if (normalized.endsWith('_RESPONSE_INCOMPLETE_MAX_TOKENS')) return false
  if (status !== null && FAILOVER_HTTP_STATUSES.has(status)) return true
  if (FAILOVER_CODE_PATTERN.test(normalized)) return true
  return false
}

export function markModelFailure(
  modelId: string,
  providerKey: string,
  status: number | null,
  code: string,
  now = Date.now(),
): void {
  const reason = code || (status ? `HTTP_${status}` : 'UPSTREAM_ERROR')
  if (status === 401 || status === 402 || PROVIDER_EXHAUSTION_PATTERN.test(reason)) {
    providerCooldowns.set(providerKey, { until: now + PROVIDER_COOLDOWN_MS, reason })
    return
  }
  modelCooldowns.set(modelId, { until: now + MODEL_COOLDOWN_MS, reason })
}

export function markModelSuccess(modelId: string, providerKey: string): void {
  modelCooldowns.delete(modelId)
  providerCooldowns.delete(providerKey)
}

export function isModelInCooldown(modelId: string, providerKey: string, now = Date.now()): boolean {
  const providerEntry = providerCooldowns.get(providerKey)
  if (providerEntry) {
    if (providerEntry.until > now) return true
    providerCooldowns.delete(providerKey)
  }
  const modelEntry = modelCooldowns.get(modelId)
  if (modelEntry) {
    if (modelEntry.until > now) return true
    modelCooldowns.delete(modelId)
  }
  return false
}

export function resetFailoverTracker(): void {
  modelCooldowns.clear()
  providerCooldowns.clear()
}
