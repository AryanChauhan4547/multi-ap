export interface FailoverCandidate {
  id: string
  providerKey: string
  displayName: string
  isLocal: boolean
  estimatedCostPerMTok: number
  isConfigured: boolean
}

export interface FailoverPlan {
  primary: FailoverCandidate | null
  fallbacks: FailoverCandidate[]
  allowPaidFallback: boolean
  reason?: string
}

const circuitOpenUntil = new Map<string, number>()

export function recordProviderFailure(providerKey: string, cooldownMs = 30_000): void {
  circuitOpenUntil.set(providerKey, Date.now() + cooldownMs)
}

export function recordProviderSuccess(providerKey: string): void {
  circuitOpenUntil.delete(providerKey)
}

export function isCircuitOpen(providerKey: string, now = Date.now()): boolean {
  const until = circuitOpenUntil.get(providerKey)
  if (!until) return false
  if (until <= now) {
    circuitOpenUntil.delete(providerKey)
    return false
  }
  return true
}

/**
 * Selects compatible failover routes without silently routing a free/local
 * request to a paid external API unless allowPaidFallback is explicitly true.
 */
export function buildSafeFailoverPlan(
  candidates: FailoverCandidate[],
  options: { allowPaidFallback?: boolean; now?: number } = {},
): FailoverPlan {
  const allowPaidFallback = options.allowPaidFallback === true
  const now = options.now ?? Date.now()
  const ready = candidates.filter((c) => c.isConfigured && !isCircuitOpen(c.providerKey, now))
  if (!ready.length) {
    return {
      primary: null,
      fallbacks: [],
      allowPaidFallback,
      reason: 'No healthy configured providers available (circuit breakers or credentials).',
    }
  }
  const primary = ready[0]
  const fallbacks = ready.slice(1).filter((c) => {
    if (primary.isLocal && !c.isLocal && c.estimatedCostPerMTok > 0 && !allowPaidFallback) {
      return false
    }
    return true
  })
  return { primary, fallbacks, allowPaidFallback }
}
