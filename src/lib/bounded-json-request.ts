export type BoundedJsonResult =
  | { ok: true; value: unknown }
  | { ok: false; reason: 'too_large' | 'invalid' }
export type BoundedBodyResult =
  | { ok: true; value: Uint8Array }
  | { ok: false; reason: 'too_large' | 'invalid' }

/** Read an untrusted request body while keeping its buffered size within maxBytes. */
export async function readBoundedRequestBody(request: Request, maxBytes: number): Promise<BoundedBodyResult> {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 0) throw new RangeError('maxBytes must be a non-negative safe integer')
  const contentLength = Number(request.headers.get('content-length'))
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    await request.body?.cancel().catch(() => undefined)
    return { ok: false, reason: 'too_large' }
  }
  if (!request.body) return { ok: true, value: new Uint8Array() }

  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let totalBytes = 0
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      totalBytes += value.byteLength
      if (totalBytes > maxBytes) {
        await reader.cancel()
        return { ok: false, reason: 'too_large' }
      }
      chunks.push(value)
    }
    const bytes = new Uint8Array(totalBytes)
    let offset = 0
    for (const chunk of chunks) {
      bytes.set(chunk, offset)
      offset += chunk.byteLength
    }
    return { ok: true, value: bytes }
  } catch {
    await reader.cancel().catch(() => undefined)
    return { ok: false, reason: 'invalid' }
  } finally {
    reader.releaseLock()
  }
}

/** Parse JSON without buffering more than maxBytes from an untrusted request. */
export async function readBoundedJsonRequest(request: Request, maxBytes: number): Promise<BoundedJsonResult> {
  const body = await readBoundedRequestBody(request, maxBytes)
  if (!body.ok) return body
  try {
    return { ok: true, value: JSON.parse(new TextDecoder().decode(body.value)) as unknown }
  } catch {
    return { ok: false, reason: 'invalid' }
  }
}
