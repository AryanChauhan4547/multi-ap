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

function displayEngineName(modelId: string): string {
  switch (modelId) {
    case 'sana':
      return 'NVIDIA SANA 1.6B'
    case 'flux':
      return 'FLUX.1 Schnell'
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
    const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=${width}&height=${height}&model=${encodeURIComponent(modelId)}&nologo=true&seed=${seed}`

    for (let attempt = 0; attempt < 2; attempt += 1) {
      onProgress?.({ progress: attempt === 0 ? 0.25 : 0.45, message: `Rendering image with ${engineName}…` })
      const res = await fetch(url, { signal: combineSignals(signal) })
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
