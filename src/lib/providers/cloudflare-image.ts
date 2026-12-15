import type { ImageProviderAdapter, ImageGenerationInput, ImageGenerationResult } from '../image-providers'

const REQUEST_TIMEOUT_MS = 45_000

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

function displayCfEngine(modelId: string): string {
  const short = modelId.split('/').pop() || modelId
  return `Cloudflare · ${short}`
}

/**
 * Image adapter for Cloudflare Workers AI Text-to-Image models
 * (@cf/black-forest-labs/flux-*, @cf/leonardo/*).
 * Supports both Global API Key (X-Auth-Email + X-Auth-Key) and Scoped Bearer Tokens.
 */
export class CloudflareImageAdapter implements ImageProviderAdapter {
  readonly providerKey = 'cloudflare' as const
  private readonly apiKey: string
  private cachedAccountId: string | null = null

  constructor(apiKey: string) {
    if (!apiKey) throw new Error('CLOUDFLARE_NOT_CONFIGURED')
    this.apiKey = apiKey
  }

  private getAuthHeaders(): Record<string, string> {
    const email = process.env.CLOUDFLARE_EMAIL?.trim()
    if (this.apiKey.startsWith('cfk_') && email) {
      return { 'X-Auth-Email': email, 'X-Auth-Key': this.apiKey }
    }
    return { Authorization: `Bearer ${this.apiKey}` }
  }

  private async resolveAccountId(signal?: AbortSignal): Promise<string> {
    const fromEnv = process.env.CLOUDFLARE_ACCOUNT_ID?.trim() || this.cachedAccountId
    if (fromEnv) return fromEnv

    const email = process.env.CLOUDFLARE_EMAIL?.trim()
    if (this.apiKey.startsWith('cfk_') && !email) {
      throw new Error('CLOUDFLARE_EMAIL_OR_ACCOUNT_ID_REQUIRED')
    }

    const res = await fetch('https://api.cloudflare.com/client/v4/accounts', {
      headers: { ...this.getAuthHeaders(), Accept: 'application/json' },
      signal: combineSignals(signal),
    })
    if (!res.ok) throw new Error('CLOUDFLARE_ACCOUNT_LOOKUP_FAILED')
    const json = (await res.json().catch(() => ({}))) as { result?: Array<{ id?: string }> }
    const id = json.result?.[0]?.id?.trim()
    if (!id) throw new Error('CLOUDFLARE_ACCOUNT_ID_REQUIRED')
    this.cachedAccountId = id
    return id
  }

  async generateImage(input: ImageGenerationInput, signal?: AbortSignal): Promise<ImageGenerationResult> {
    const {
      prompt,
      modelId = '@cf/black-forest-labs/flux-1-schnell',
      size = '1024x1024',
      quality = 'standard',
      n = 1,
      seed,
      onProgress,
    } = input
    const { width, height } = sizeToDimensions(size)
    const count = Math.min(Math.max(n, 1), 2)
    const accountId = await this.resolveAccountId(signal)
    const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${modelId}`
    const authHeaders = this.getAuthHeaders()
    const isFlux2Multipart = modelId.includes('flux-2')
    const engineLabel = displayCfEngine(modelId)

    const urls: string[] = []
    for (let i = 0; i < count; i += 1) {
      onProgress?.({ progress: 0.25, message: `Generating image with ${engineLabel}…` })

      let body: BodyInit
      const headers: Record<string, string> = { ...authHeaders }
      if (isFlux2Multipart) {
        const form = new FormData()
        form.append('prompt', prompt)
        form.append('width', String(width))
        form.append('height', String(height))
        if (typeof seed === 'number') form.append('seed', String(seed + i))
        body = form
      } else {
        headers['Content-Type'] = 'application/json'
        body = JSON.stringify({
          prompt,
          ...(typeof seed === 'number' ? { seed: seed + i } : {}),
          ...(modelId.includes('schnell') ? { steps: quality === 'hd' ? 8 : 4 } : {}),
        })
      }

      const res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body,
        signal: combineSignals(signal),
      })

      const contentType = (res.headers.get('content-type') || '').split(';')[0].trim()
      if (!res.ok) {
        const errText = await res.text().catch(() => '')
        throw new Error(`Cloudflare Workers AI returned HTTP ${res.status}: ${errText.slice(0, 140)}`)
      }

      onProgress?.({ progress: 0.85, message: 'Decoding Workers AI image…' })

      if (contentType.startsWith('image/')) {
        const buf = Buffer.from(await res.arrayBuffer())
        if (buf.length < 512) throw new Error('Cloudflare returned an empty image payload.')
        urls.push(`data:${contentType};base64,${buf.toString('base64')}`)
        continue
      }

      const json = (await res.json().catch(() => null)) as {
        result?: { image?: string }
        errors?: Array<{ message?: string }>
      } | null
      const base64Image = json?.result?.image?.trim()
      if (!base64Image) {
        const errMsg = json?.errors?.[0]?.message || 'Cloudflare returned no image output.'
        throw new Error(errMsg)
      }
      const dataUrl = base64Image.startsWith('data:')
        ? base64Image
        : `data:image/jpeg;base64,${base64Image}`
      urls.push(dataUrl)
    }

    return { urls }
  }
}
