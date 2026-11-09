/**
 * Interpret persisted model capabilities conservatively while preserving
 * compatibility with older registry rows that predate capability metadata.
 */
export function supportsTextStreaming(capabilities: unknown): boolean {
  if (typeof capabilities !== 'object' || capabilities === null || Array.isArray(capabilities)) return true
  const value = capabilities as Record<string, unknown>
  if (typeof value.streaming === 'boolean') return value.streaming
  if (value.imageGeneration === true || value.videoGeneration === true || value.audioGeneration === true) return false
  return true
}
