import { ImageProviderAdapter, ImageGenerationInput, ImageGenerationResult, VideoGenerationInput, VideoGenerationResult } from '../image-providers'

export class AzureImageAdapter implements ImageProviderAdapter {
  readonly providerKey = 'azure' as const

  constructor(private readonly apiKey: string) {}

  async generateImage(input: ImageGenerationInput, signal?: AbortSignal): Promise<ImageGenerationResult> {
    // Placeholder for Azure OpenAI DALL-E image generation
    // Requires Azure OpenAI resource with DALL-E deployment
    throw new Error('Azure image generation not yet implemented. Requires @azure/openai.')
  }

  async generateVideo(input: VideoGenerationInput, signal?: AbortSignal): Promise<VideoGenerationResult> {
    // Placeholder for Azure OpenAI video generation
    throw new Error('Azure video generation not yet implemented.')
  }
}