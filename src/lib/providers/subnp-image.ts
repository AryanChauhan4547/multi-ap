import type { ImageProviderAdapter, ImageGenerationInput, ImageGenerationResult } from '../image-providers'

const REQUEST_TIMEOUT_MS = 50_000

function combineSignals(signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  return signal ? AbortSignal.any([signal, timeout]) : timeout
}

function parseSubnpImageUrl(sseText: string): string | null {
  for (const rawLine of sseText.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line.startsWith('data:')) continue
    const jsonText = line.slice('data:'.length).trim()
    if (!jsonText) continue
    try {
      const parsed = JSON.parse(jsonText) as Record<string, unknown>
      if (parsed.status === 'error' || parsed.success === false) {
        const msg = typeof parsed.error === 'string' ? parsed.error : typeof parsed.message === 'string' ? parsed.message : 'FLUX Relay failed.'
        throw new Error(`SUBNP_ERROR: ${msg}`)
      }
      if (parsed.status === 'complete' || parsed.success === true) {
        const url = parsed.imageUrl ?? parsed.url ?? parsed.image
        if (typeof url === 'string' && url.startsWith('http')) return url
      }
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('SUBNP_ERROR:')) throw err
    }
  }
  return null
}

export class SubnpImageAdapter implements ImageProviderAdapter {
  readonly providerKey = 'subnp-image' as const

  async generateImage(input: ImageGenerationInput, signal?: AbortSignal): Promise<ImageGenerationResult> {
    const { prompt, modelId = 'subnp/flux', n = 1, onProgress } = input
    const upstreamModel = modelId.includes('/') ? modelId.split('/').pop() || 'flux' : modelId
    const count = Math.min(Math.max(n, 1), 2)
    const urls: string[] = []

    for (let i = 0; i < count; i += 1) {
      onProgress?.({ progress: 0.25, message: 'Dispatching request to FLUX Relay…' })
      const res = await fetch('https://subnp.com/api/free/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, model: upstreamModel }),
        signal: combineSignals(signal),
      })
      if (!res.ok) {
        throw new Error(`FLUX Relay rejected request (HTTP ${res.status}).`)
      }

      onProgress?.({ progress: 0.6, message: 'Receiving rendered FLUX image…' })
      const sseText = await res.text()
      const imageUrl = parseSubnpImageUrl(sseText)
      if (!imageUrl) {
        throw new Error('FLUX Relay completed without an image URL.')
      }

      const imgRes = await fetch(imageUrl, { signal: combineSignals(signal) })
      if (!imgRes.ok) {
        throw new Error(`Could not download FLUX Relay output (HTTP ${imgRes.status}).`)
      }
      const contentType = (imgRes.headers.get('content-type') || 'image/png').split(';')[0].trim()
      const buf = Buffer.from(await imgRes.arrayBuffer())
      if (buf.length < 512) {
        throw new Error('FLUX Relay returned an empty image.')
      }
      onProgress?.({ progress: 0.9, message: 'Preparing image canvas…' })
      urls.push(`data:${contentType};base64,${buf.toString('base64')}`)
    }

    return { urls }
  }
}
