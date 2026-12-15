import 'server-only'
import { getProviderApiKey, hasProviderApiKey } from './providers/credentials'
import { PROVIDER_CREDENTIAL_ENVIRONMENT_KEYS } from './providers/provider-config'

export const IMAGE_PROVIDER_KEYS = [
  'openai',
  'gemini',
  'gemini-vector-image',
  'cloudflare',
  'local-z-image',
  'pollinations-image',
  'subnp-image',
  'tongyi-image',
  'hf-zerogpu',
] as const
export type ImageProviderKey = typeof IMAGE_PROVIDER_KEYS[number]

export interface ImageGenerationInput {
  prompt: string
  modelId: string
  size?: '256x256' | '512x512' | '1024x1024' | '1792x1024' | '1024x1792'
  quality?: 'standard' | 'hd'
  style?: 'vivid' | 'natural'
  n?: number
  seed?: number
  /** Actual provider milestones; progress is a fraction, never a timer estimate. */
  onProgress?: (event: { progress: number; message: string }) => void
}

export interface ImageGenerationResult {
  urls: string[]
  revisedPrompts?: string[]
  usage?: {
    inputTokens: number
    outputTokens: number
  }
}

export interface ImageProviderAdapter {
  readonly providerKey: ImageProviderKey
  generateImage(input: ImageGenerationInput, signal?: AbortSignal): Promise<ImageGenerationResult>
}

export async function isImageProviderConfigured(providerKey: string): Promise<boolean> {
  if (providerKey === 'local-z-image') return (await import('./providers/local-z-image')).isLocalImageReady()
  if (
    providerKey === 'hf-zerogpu' ||
    providerKey === 'tongyi-image' ||
    providerKey === 'pollinations-image' ||
    providerKey === 'subnp-image'
  ) return true
  if (providerKey === 'gemini-vector-image') return hasProviderApiKey('gemini')
  if (providerKey === 'cloudflare') {
    const hasCfKey = await hasProviderApiKey('cloudflare')
    return hasCfKey && Boolean(process.env.CLOUDFLARE_ACCOUNT_ID?.trim() || process.env.CLOUDFLARE_EMAIL?.trim())
  }
  if (!Object.prototype.hasOwnProperty.call(PROVIDER_CREDENTIAL_ENVIRONMENT_KEYS, providerKey)) return false
  return hasProviderApiKey(providerKey as any)
}

export async function getImageProvider(providerKey: string, credentialOverride?: string): Promise<ImageProviderAdapter> {
  if (providerKey === 'local-z-image') return new (await import('./providers/local-z-image')).LocalZImageAdapter()
  if (providerKey === 'pollinations-image') {
    const apiKey =
      credentialOverride?.trim() ||
      process.env.POLLINATIONS_API_KEY?.trim() ||
      (await getProviderApiKey('pollinations' as any).catch(() => null)) ||
      undefined
    return new (await import('./providers/pollinations-image')).PollinationsImageAdapter(apiKey)
  }
  if (providerKey === 'subnp-image') {
    return new (await import('./providers/subnp-image')).SubnpImageAdapter()
  }
  if (providerKey === 'gemini-vector-image') {
    const apiKey = credentialOverride ?? await getProviderApiKey('gemini')
    if (!apiKey) throw new Error('PROVIDER_NOT_CONFIGURED')
    return new (await import('./providers/gemini-vector-image')).GeminiVectorImageAdapter(apiKey)
  }
  if (providerKey === 'hf-zerogpu' || providerKey === 'tongyi-image') {
    const token =
      credentialOverride?.trim() ||
      process.env.HF_TOKEN?.trim() ||
      (await getProviderApiKey(providerKey as any).catch(() => null)) ||
      (providerKey === 'tongyi-image' ? await getProviderApiKey('hf-zerogpu' as any).catch(() => null) : null) ||
      undefined
    return new (await import('./providers/hf-zerogpu-image')).HfZeroGpuImageAdapter(token, providerKey)
  }
  if (!Object.prototype.hasOwnProperty.call(PROVIDER_CREDENTIAL_ENVIRONMENT_KEYS, providerKey)) {
    throw new Error('PROVIDER_NOT_CONFIGURED')
  }
  const apiKey = credentialOverride ?? await getProviderApiKey(providerKey as any)
  if (!apiKey) throw new Error('PROVIDER_NOT_CONFIGURED')
  switch (providerKey) {
    case 'openai':
      const { OpenAIImageAdapter } = await import('./providers/openai-image')
      return new OpenAIImageAdapter(apiKey)
    case 'gemini':
      const { GeminiImageAdapter } = await import('./providers/gemini-image')
      return new GeminiImageAdapter(apiKey)
    case 'cloudflare': {
      const { CloudflareImageAdapter } = await import('./providers/cloudflare-image')
      return new CloudflareImageAdapter(apiKey)
    }
    default:
      throw new Error('PROVIDER_NOT_SUPPORTED')
  }
}
