import type { ImageProviderAdapter, ImageGenerationInput, ImageGenerationResult } from '../image-providers'

const REQUEST_TIMEOUT_MS = 95_000
const MAX_COOLDOWN_WAIT_SECONDS = 48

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

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new Error('Aborted'))
      return
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(timer)
      reject(signal?.reason ?? new Error('Aborted'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

const GEN_POLLINATIONS_IMAGE_MODELS = new Set([
  'tongyi-mai/z-image-turbo',
  'zimage',
  'openmoss/moss-image',
  'black-forest-labs/flux.1.1-pro',
  'black-forest-labs/flux.2-flex',
  'black-forest-labs/flux.2-klein-4b',
  'klein',
  'black-forest-labs/flux.1-kontext-pro',
  'kontext',
  'microsoft/mai-image-2.7-flash',
  'microsoft/mai-image-2.6',
  'microsoft/mai-image-2.6-flash',
])

function displayEngineName(modelId: string): string {
  switch (modelId) {
    case 'sana':
      return 'NVIDIA SANA 1.6B'
    case 'flux':
    case 'black-forest-labs/flux.1-schnell':
      return 'FLUX.1 Schnell'
    case 'tongyi-mai/z-image-turbo':
    case 'zimage':
      return 'Z-Image Turbo'
    case 'openmoss/moss-image':
      return 'MOSS Image'
    case 'black-forest-labs/flux.1.1-pro':
      return 'FLUX 1.1 Pro'
    case 'black-forest-labs/flux.2-flex':
      return 'FLUX.2 Flex'
    case 'black-forest-labs/flux.2-klein-4b':
    case 'klein':
      return 'FLUX.2 Klein 4B'
    case 'black-forest-labs/flux.1-kontext-pro':
    case 'kontext':
      return 'FLUX.1 Kontext Pro'
    case 'microsoft/mai-image-2.7-flash':
      return 'MAI Image 2.7 Flash'
    case 'microsoft/mai-image-2.6':
      return 'MAI Image 2.6'
    case 'microsoft/mai-image-2.6-flash':
      return 'MAI Image 2.6 Flash'
    case 'turbo':
      return 'SDXL Turbo'
    case 'gptimage':
      return 'GPT-Image'
    default:
      return modelId
  }
}

export class PollinationsImageAdapter implements ImageProviderAdapter {
  readonly providerKey = 'pollinations-image' as const
  private readonly apiKey?: string

  constructor(apiKey?: string) {
    const resolved = (apiKey ?? process.env.POLLINATIONS_API_KEY ?? '').trim()
    this.apiKey = resolved || undefined
  }

  private async fetchSingle(
    prompt: string,
    modelId: string,
    width: number,
    height: number,
    seed: number,
    onProgress?: ImageGenerationInput['onProgress'],
    signal?: AbortSignal,
  ): Promise<string> {
    const engineName = displayEngineName(modelId)
    const useGenEndpoint = Boolean(this.apiKey && GEN_POLLINATIONS_IMAGE_MODELS.has(modelId))
    const url = useGenEndpoint
      ? `https://gen.pollinations.ai/image/${encodeURIComponent(prompt)}?width=${width}&height=${height}&model=${encodeURIComponent(modelId)}&nologo=true&seed=${seed}`
      : `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=${width}&height=${height}&model=${encodeURIComponent(modelId)}&nologo=true&seed=${seed}`
    const headers = useGenEndpoint && this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : undefined

    for (let attempt = 0; attempt < 2; attempt += 1) {
      onProgress?.({ progress: attempt === 0 ? 0.25 : 0.45, message: `Rendering image with ${engineName}…` })
      const res = await fetch(url, { headers, signal: combineSignals(signal) })
      const contentType = (res.headers.get('content-type') || '').split(';')[0].trim()

      if (res.ok && contentType.startsWith('image/')) {
        const buf = Buffer.from(await res.arrayBuffer())
        if (buf.length < 512) {
          throw new Error('Pollinations returned an empty image payload.')
        }
        onProgress?.({ progress: 0.9, message: 'Finalizing canvas…' })
        return `data:${contentType};base64,${buf.toString('base64')}`
      }

      const errText = await res.text().catch(() => '')
      if (res.status === 402 && /more than your balance|enter\.pollinations\.ai|paid balance/i.test(errText)) {
        throw new Error(`POLLINATIONS_INSUFFICIENT_BALANCE: Pollinations Pollen balance is empty for ${engineName}. Use FLUX.1 Schnell, NVIDIA SANA 1.6B, or Gemini · Studio Vector Illustrator.`)
      }
      if (res.status === 402 || res.status === 429 || res.status === 503) {
        const match = /retry after\s+(\d+)\s*s/i.exec(errText)
        const retryAfter = match ? Number(match[1]) : 45
        if (attempt === 0 && retryAfter > 0 && retryAfter <= MAX_COOLDOWN_WAIT_SECONDS) {
          onProgress?.({ progress: 0.3, message: `Waiting ${retryAfter}s for ${engineName} slot…` })
          await sleep((retryAfter + 1) * 1000, signal)
          continue
        }
        throw new Error(`POLLINATIONS_COOLDOWN: Pollinations rate/capacity slot busy (1 image / 45s per IP). Try Gemini · Studio Vector Illustrator for instant generation or retry in 45s.`)
      }

      throw new Error(`Pollinations image service returned HTTP ${res.status}.`)
    }

    throw new Error('POLLINATIONS_COOLDOWN: Image service temporarily busy.')
  }

  async generateImage(input: ImageGenerationInput, signal?: AbortSignal): Promise<ImageGenerationResult> {
    const { prompt, modelId = 'sana', size = '1024x1024', quality = 'standard', style = 'vivid', n = 1, seed, onProgress } = input
    const { width, height } = sizeToDimensions(size)
    const count = Math.min(Math.max(n, 1), 2)
    const styledPrompt =
      quality === 'hd' || style === 'vivid'
        ? `${prompt}, crisp studio detail, clean lighting`
        : prompt

    const urls: string[] = []
    for (let i = 0; i < count; i += 1) {
      const effectiveSeed = typeof seed === 'number' ? seed + i : Math.floor(Math.random() * 1_000_000) + i
      const dataUrl = await this.fetchSingle(styledPrompt, modelId || 'sana', width, height, effectiveSeed, onProgress, signal)
      urls.push(dataUrl)
    }

    return { urls }
  }
}
