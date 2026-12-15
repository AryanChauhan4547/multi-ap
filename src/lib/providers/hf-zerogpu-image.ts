import type { ImageProviderAdapter, ImageGenerationInput, ImageGenerationResult } from '../image-providers'

const REQUEST_TIMEOUT_MS = 90_000

interface GradioImageFile {
  url?: string | null
  path?: string | null
  mime_type?: string | null
}

interface GradioEndpointSpec {
  origin: string
  path: string
  buildData: (params: {
    prompt: string
    width: number
    height: number
    seed: number
    randomize: boolean
    quality: 'standard' | 'hd'
  }) => unknown[]
}

const MODEL_ENDPOINTS: Record<string, GradioEndpointSpec[]> = {
  'Tongyi-MAI/Z-Image-Turbo': [
    {
      origin: 'https://mrfakename-z-image-turbo.hf.space',
      path: '/gradio_api/call/generate_image',
      buildData: ({ prompt, width, height, seed, randomize, quality }) => [
        prompt,
        height,
        width,
        quality === 'hd' ? 12 : 9,
        seed,
        randomize,
      ],
    },
    {
      origin: 'https://tongyi-mai-z-image-turbo.hf.space',
      path: '/gradio_api/call/generate',
      buildData: ({ prompt, width, height, seed, randomize, quality }) => [
        prompt,
        width > height ? '1280x720 ( 16:9 )' : height > width ? '720x1280 ( 9:16 )' : '1024x1024 ( 1:1 )',
        seed,
        quality === 'hd' ? 10 : 8,
        3,
        randomize,
        [],
      ],
    },
  ],
  'black-forest-labs/FLUX.1-schnell': [
    {
      origin: 'https://black-forest-labs-flux-1-schnell.hf.space',
      path: '/gradio_api/call/infer',
      buildData: ({ prompt, width, height, seed, randomize }) => [
        prompt,
        seed,
        randomize,
        width,
        height,
        4,
      ],
    },
  ],
  'multimodalart/FLUX.1-merged': [
    {
      origin: 'https://multimodalart-flux-1-merged.hf.space',
      path: '/gradio_api/call/infer',
      buildData: ({ prompt, width, height, seed, randomize }) => [
        prompt,
        seed,
        randomize,
        width,
        height,
        3.5,
        4,
      ],
    },
  ],
  'black-forest-labs/FLUX.2-klein-4B': [
    {
      origin: 'https://black-forest-labs-flux-2-klein-4b.hf.space',
      path: '/gradio_api/call/infer',
      buildData: ({ prompt, width, height, seed, randomize }) => [
        prompt,
        [],
        'Distilled (4 steps)',
        seed,
        randomize,
        width,
        height,
        4,
        1,
        false,
      ],
    },
  ],
  'black-forest-labs/FLUX.1-dev': [
    {
      origin: 'https://black-forest-labs-flux-1-dev.hf.space',
      path: '/gradio_api/call/infer',
      buildData: ({ prompt, width, height, seed, randomize, quality }) => [
        prompt,
        seed,
        randomize,
        width,
        height,
        3.5,
        quality === 'hd' ? 28 : 22,
      ],
    },
  ],
  'Qwen/Qwen-Image': [
    {
      origin: 'https://qwen-qwen-image.hf.space',
      path: '/gradio_api/call/infer',
      buildData: ({ prompt, width, height, seed, randomize, quality }) => [
        prompt,
        seed,
        randomize,
        width > height ? '16:9' : height > width ? '9:16' : '1:1',
        4,
        quality === 'hd' ? 36 : 28,
        true,
      ],
    },
  ],
}

function sizeToDimensions(size?: string): { width: number; height: number } {
  switch (size) {
    case '256x256':
    case '512x512':
      return { width: 512, height: 512 }
    case '1792x1024':
      return { width: 1024, height: 576 }
    case '1024x1792':
      return { width: 576, height: 1024 }
    case '1024x1024':
    default:
      return { width: 1024, height: 1024 }
  }
}

function combineSignals(signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  return signal ? AbortSignal.any([signal, timeout]) : timeout
}

function extractFileUrl(item: unknown, origin: string): string | null {
  if (!item || typeof item !== 'object') return null
  const rec = item as Record<string, unknown>
  if (typeof rec.url === 'string' && rec.url.trim()) return rec.url.trim()
  if (typeof rec.path === 'string' && rec.path.trim()) {
    return `${origin}/gradio_api/file=${rec.path.trim()}`
  }
  if (rec.image && typeof rec.image === 'object') {
    return extractFileUrl(rec.image, origin)
  }
  return null
}

function parseGradioCompleteUrl(sseText: string, origin: string): string | null {
  const lines = sseText.split(/\r?\n/)
  let currentEvent = ''
  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line) continue
    if (line.startsWith('event:')) {
      currentEvent = line.slice('event:'.length).trim()
      continue
    }
    if (line.startsWith('data:')) {
      const payloadText = line.slice('data:'.length).trim()
      if (currentEvent === 'error') {
        if (/zerogpu.*quota|exceeded your zerogpu runs limit/i.test(payloadText)) {
          throw new Error(
            'ZEROGPU_QUOTA_EXCEEDED: Daily GPU burst limit reached on anonymous connection. Add HF_TOKEN in .env.local (from huggingface.co/settings/tokens) for 25x higher daily GPU quota, or retry in a few minutes.',
          )
        }
        throw new Error('UPSTREAM_MODEL_UNAVAILABLE: Selected GPU space requires authentication or is busy.')
      }
      if (currentEvent === 'complete') {
        const parsed = JSON.parse(payloadText) as unknown
        if (Array.isArray(parsed) && parsed.length > 0) {
          const first = parsed[0]
          const direct = extractFileUrl(first, origin)
          if (direct) return direct
          if (Array.isArray(first) && first.length > 0) {
            const galleryFirst = extractFileUrl(first[0], origin)
            if (galleryFirst) return galleryFirst
          }
        }
      }
    }
  }
  return null
}

export class HfZeroGpuImageAdapter implements ImageProviderAdapter {
  readonly providerKey: 'hf-zerogpu' | 'tongyi-image'
  private readonly hfToken?: string

  constructor(hfToken?: string, providerKey: 'hf-zerogpu' | 'tongyi-image' = 'hf-zerogpu') {
    this.providerKey = providerKey
    const resolved = (hfToken ?? process.env.HF_TOKEN ?? '').trim()
    this.hfToken = resolved || undefined
  }

  private async runEndpoint(
    spec: GradioEndpointSpec,
    params: {
      prompt: string
      width: number
      height: number
      seed: number
      randomize: boolean
      quality: 'standard' | 'hd'
    },
    onProgress?: ImageGenerationInput['onProgress'],
    signal?: AbortSignal,
  ): Promise<string> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (this.hfToken) headers.Authorization = `Bearer ${this.hfToken}`

    onProgress?.({ progress: 0.2, message: 'Submitting request to GPU cluster…' })

    const callRes = await fetch(`${spec.origin}${spec.path}`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ data: spec.buildData(params) }),
      signal: combineSignals(signal),
    })

    if (!callRes.ok) {
      throw new Error(`Image GPU cluster rejected request (${callRes.status}).`)
    }

    const callJson = (await callRes.json()) as { event_id?: string }
    if (!callJson.event_id) {
      throw new Error('Image GPU cluster did not return a valid job identifier.')
    }

    onProgress?.({ progress: 0.55, message: 'Rendering high-resolution image…' })

    const streamRes = await fetch(
      `${spec.origin}${spec.path}/${encodeURIComponent(callJson.event_id)}`,
      {
        headers: this.hfToken ? { Authorization: `Bearer ${this.hfToken}` } : undefined,
        signal: combineSignals(signal),
      },
    )

    if (!streamRes.ok) {
      throw new Error(`Image rendering stream failed (${streamRes.status}).`)
    }

    const sseText = await streamRes.text()
    const fileUrl = parseGradioCompleteUrl(sseText, spec.origin)
    if (!fileUrl) {
      throw new Error('Image rendering completed without an output file.')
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
    onProgress?.({ progress: 0.9, message: 'Preparing image canvas…' })
    return `data:${contentType};base64,${buf.toString('base64')}`
  }

  async generateImage(input: ImageGenerationInput, signal?: AbortSignal): Promise<ImageGenerationResult> {
    const { prompt, modelId, size = '1024x1024', quality = 'standard', n = 1, seed, onProgress } = input
    const { width, height } = sizeToDimensions(size)
    const count = Math.min(Math.max(n, 1), 2)
    const specs = MODEL_ENDPOINTS[modelId] ?? MODEL_ENDPOINTS['black-forest-labs/FLUX.1-schnell']

    const urls: string[] = []
    for (let i = 0; i < count; i += 1) {
      let lastError: Error | null = null
      let generatedUrl: string | null = null
      for (const spec of specs) {
        try {
          generatedUrl = await this.runEndpoint(
            spec,
            {
              prompt,
              width,
              height,
              seed: typeof seed === 'number' ? seed + i : 42,
              randomize: typeof seed !== 'number',
              quality,
            },
            onProgress,
            signal,
          )
          break
        } catch (err) {
          lastError = err instanceof Error ? err : new Error('Image generation failed.')
          if (lastError.message.startsWith('ZEROGPU_QUOTA_EXCEEDED')) {
            throw lastError
          }
        }
      }
      if (!generatedUrl) {
        throw lastError ?? new Error('Image generation failed.')
      }
      urls.push(generatedUrl)
    }

    return { urls }
  }
}
