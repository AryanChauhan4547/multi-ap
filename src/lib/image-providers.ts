import 'server-only'
import { getProviderApiKey, hasProviderApiKey } from './providers/credentials'
import { PROVIDER_CREDENTIAL_ENVIRONMENT_KEYS } from './providers/provider-config'

export const IMAGE_PROVIDER_KEYS = ['openai', 'gemini', 'bedrock', 'azure', 'replicate', 'local-z-image'] as const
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
  // Video-specific parameters
  duration?: number  // seconds (1-60)
  fps?: number       // frames per second (1-30)
  format?: 'mp4' | 'webm' | 'mov'
}

export interface ImageGenerationResult {
  urls: string[]
  revisedPrompts?: string[]
  usage?: {
    inputTokens: number
    outputTokens: number
  }
}

export interface VideoGenerationInput extends ImageGenerationInput {
  duration?: number  // seconds (1-60)
  fps?: number       // frames per second (1-30)
  format?: 'mp4' | 'webm' | 'mov'
}

export interface VideoGenerationResult {
  urls: string[]
  revisedPrompts?: string[]
  metadata?: {
    duration: number
    fps: number
    format: string
    size: string
  }
  usage?: {
    inputTokens: number
    outputTokens: number
  }
}

export interface ImageProviderAdapter {
  readonly providerKey: ImageProviderKey
  generateImage(input: ImageGenerationInput, signal?: AbortSignal): Promise<ImageGenerationResult>
  generateVideo?(input: VideoGenerationInput, signal?: AbortSignal): Promise<VideoGenerationResult>
}

export async function isImageProviderConfigured(providerKey: string): Promise<boolean> {
  if (providerKey === 'local-yue2') return (await import('./media-providers/local-yue2')).isLocalYue2Ready()
  if (providerKey === 'local-z-image') return (await import('./providers/local-z-image')).isLocalImageReady()
  if (providerKey === 'bedrock') return Boolean(process.env.AWS_REGION?.trim() || process.env.AWS_DEFAULT_REGION?.trim())
  if (!Object.prototype.hasOwnProperty.call(PROVIDER_CREDENTIAL_ENVIRONMENT_KEYS, providerKey)) return providerKey === 'azure' ? false : false
  return hasProviderApiKey(providerKey as any)
}

export async function getImageProvider(providerKey: string): Promise<ImageProviderAdapter> {
  if (providerKey === 'local-z-image') return new (await import('./providers/local-z-image')).LocalZImageAdapter()
  if (!Object.prototype.hasOwnProperty.call(PROVIDER_CREDENTIAL_ENVIRONMENT_KEYS, providerKey)) {
    throw new Error('PROVIDER_NOT_CONFIGURED')
  }
  if (providerKey === 'bedrock') {
    const { BedrockImageAdapter } = await import('./providers/bedrock-image')
    return new BedrockImageAdapter()
  }
  const apiKey = await getProviderApiKey(providerKey as any)
  if (!apiKey) throw new Error('PROVIDER_NOT_CONFIGURED')
  switch (providerKey) {
    case 'openai':
      const { OpenAIImageAdapter } = await import('./providers/openai-image')
      return new OpenAIImageAdapter(apiKey)
    case 'gemini':
      const { GeminiImageAdapter } = await import('./providers/gemini-image')
      return new GeminiImageAdapter(apiKey)
    case 'azure':
      const { AzureImageAdapter } = await import('./providers/azure-image')
      return new AzureImageAdapter(apiKey)
    case 'replicate':
      const { ReplicateVideoAdapter } = await import('./providers/replicate-video')
      return new ReplicateVideoAdapter(apiKey)
    default:
      throw new Error('PROVIDER_NOT_SUPPORTED')
  }
}
