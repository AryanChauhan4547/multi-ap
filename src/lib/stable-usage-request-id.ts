import { createHash } from 'node:crypto'

/** Derive a UUID-shaped usage key scoped to a user, comparison, and model. */
export function stableUsageRequestId(userId: string, comparisonRequestId: string, modelId: string): string {
  const bytes = createHash('sha256').update(JSON.stringify([userId, comparisonRequestId, modelId])).digest().subarray(0, 16)
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = bytes.toString('hex')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
