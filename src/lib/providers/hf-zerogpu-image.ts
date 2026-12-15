import type { ImageProviderAdapter, ImageGenerationInput, ImageGenerationResult } from '../image-providers'

const SPACE_ORIGIN = 'https://black-forest-labs-flux-1-schnell.hf.space'
const REQUEST_TIMEOUT_MS = 90_000

interface GradioImageOutput {
  url?: string | null
  path?: string | null
  mime_type?: string | null
}

function sizeToDimensions(size?: string): { width: number; height: number } {
  switch (size) {
    case '256x256':
    case '512x512':
      return { width: 512, height: 512 }
    case '1792x1024':
      return { width: 1344, height: 768 }
    case '1024x1792':
      return { width: 768, height: 1344 }
    case '1024x1024':
    default:
      return { width: 1024, height: 1024 }
  }
}

function combineSignals(signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  return signal ? AbortSignal.any([signal, timeout]) : timeout
}

function parseGradioCompleteUrl(sseText: string): string | null {
  const lines = sseText.split(/\r?\n/)
  let currentEvent = ''
  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line) continue
    if (line.startsWith('event:')) {
      currentEvent = line.slice('event:'.length).trim()
      if (currentEvent === 'error') {
        throw new Error('Daily GPU quota reached or upstream busy. Please try again shortly.')
      }
      continue
    }
    if (line.startsWith('data:') && currentEvent === 'complete') {
      const payloadText = line.slice('data:'.length).trim()
      const parsed = JSON.parse(payloadText) as unknown
      if (Array.isArray(parsed) && parsed.length > 0 && parsed[0] && typeof parsed[0] === 'object') {
        const first = parsed[0] as GradioImageOutput
        if (typeof first.url === 'string' && first.url.trim()) return first.url.trim()
        if (typeof first.path === 'string' && first.path.trim()) {
          return `${SPACE_ORIGIN}/gradio_api/file=${first.path.trim()}`
        }
      }
    }
  }
  return null
}

export class HfZeroGpuImageAdapter implements ImageProviderAdapter {
  readonly providerKey = 'hf-zerogpu' as const
  private readonly hfToken?: string

  constructor(hfToken?: string) {
    const resolved = (hfToken ?? process.env.HF_TOKEN ?? '').trim()
    this.hfToken = resolved || undefined
  }

  async generateImage(input: ImageGenerationInput, signal?: AbortSignal): Promise<ImageGenerationResult> {
    const { prompt, size = '1024x1024', quality = 'standard', n = 1, seed, onProgress } = input
    const { width, height } = sizeToDimensions(size)
    const steps = quality === 'hd' ? 8 : 4
    const count = Math.min(Math.max(n, 1), 2)

    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (this.hfToken) headers.Authorization = `Bearer ${this.hfToken}`

    const urls: string[] = []

    for (let i = 0; i < count; i += 1) {
      onProgress?.({ progress: 0.2, message: 'Submitting request to GPU cluster…' })

      const callRes = await fetch(`${SPACE_ORIGIN}/gradio_api/call/infer`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          data: [
            prompt,
            typeof seed === 'number' ? seed + i : 0,
            typeof seed !== 'number',
            width,
            height,
            steps,
          ],
        }),
        signal: combineSignals(signal),
      })

      if (!callRes.ok) {
        throw new Error(`Image GPU cluster rejected request (${callRes.status}). Please try again shortly.`)
      }

      const callJson = (await callRes.json()) as { event_id?: string }
      if (!callJson.event_id) {
        throw new Error('Image GPU cluster did not return a valid job identifier.')
      }

      onProgress?.({ progress: 0.55, message: 'Rendering image…' })

      const streamRes = await fetch(
        `${SPACE_ORIGIN}/gradio_api/call/infer/${encodeURIComponent(callJson.event_id)}`,
        {
          headers: this.hfToken ? { Authorization: `Bearer ${this.hfToken}` } : undefined,
          signal: combineSignals(signal),
        },
      )

      if (!streamRes.ok) {
        throw new Error(`Image rendering stream failed (${streamRes.status}).`)
      }

      const sseText = await streamRes.text()
      const fileUrl = parseGradioCompleteUrl(sseText)
      if (!fileUrl) {
        throw new Error('Image rendering completed without an output file. Please try again.')
      }

      const imageRes = await fetch(fileUrl, {
        headers: this.hfToken ? { Authorization: `Bearer ${this.hfToken}` } : undefined,
        signal: combineSignals(signal),
      })
      if (!imageRes.ok) {
        throw new Error(`Failed to fetch generated image (${imageRes.status}).`)
      }

      const contentType = (imageRes.headers.get('content-type') || 'image/webp').split(';')[0].trim()
      const buf = Buffer.from(await imageRes.arrayBuffer())
      urls.push(`data:${contentType};base64,${buf.toString('base64')}`)

      onProgress?.({ progress: 0.9, message: 'Preparing image canvas…' })
    }

    return { urls }
  }
}
