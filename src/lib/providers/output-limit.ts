export const MAX_PROVIDER_OUTPUT_BYTES = 1_000_000
const encoder = new TextEncoder()

export function appendBoundedOutput(
  current: string,
  currentBytes: number,
  chunk: string,
  maxBytes = MAX_PROVIDER_OUTPUT_BYTES,
): { text: string; bytes: number } | null {
  const chunkBytes = encoder.encode(chunk).byteLength
  if (!Number.isSafeInteger(currentBytes) || currentBytes < 0 || !Number.isSafeInteger(maxBytes) || maxBytes < 0 || currentBytes + chunkBytes > maxBytes) return null
  return { text: current + chunk, bytes: currentBytes + chunkBytes }
}
