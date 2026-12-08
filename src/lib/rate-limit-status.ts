export function isRateLimitAllowed(
  result: boolean | { status: 'ok' | 'limited' | 'unavailable'; remaining?: number },
): 'ok' | 'limited' | 'unavailable' {
  if (typeof result === 'boolean') return result ? 'ok' : 'limited'
  return result.status
}
