import { ImageProviderAdapter, ImageGenerationInput, ImageGenerationResult, VideoGenerationInput, VideoGenerationResult } from '../image-providers'

export class GeminiImageAdapter implements ImageProviderAdapter {
  readonly providerKey = 'gemini' as const
  private readonly baseUrl = 'https://generativelanguage.googleapis.com/v1beta'

  constructor(private readonly apiKey: string) {}

  async generateImage(input: ImageGenerationInput, signal?: AbortSignal): Promise<ImageGenerationResult> {
    const { prompt, modelId, size = '1024x1024', n = 1 } = input

    // Gemini uses Imagen models for image generation
    const body = {
      instances: [{ prompt }],
      parameters: {
        sampleCount: Math.min(n, 4),
        aspectRatio: this.sizeToAspectRatio(size),
      },
    }

    const response = await fetch(`${this.baseUrl}/models/${modelId}:predict`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': this.apiKey,
      },
      body: JSON.stringify(body),
      signal,
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      throw new Error(error.error?.message || `Gemini image generation failed: ${response.status}`)
    }

    const data = await response.json()
    const urls = data.predictions?.map((p: any) => p.bytesBase64Encoded ? `data:image/png;base64,${p.bytesBase64Encoded}` : p.imageUrl).filter(Boolean) || []

    return { urls }
  }

  async generateVideo(input: VideoGenerationInput, signal?: AbortSignal): Promise<VideoGenerationResult> {
    const { prompt, modelId, duration = 5, fps = 24, format = 'mp4', n = 1 } = input

    // Gemini Video API
    const body = {
      instances: [{ prompt }],
      parameters: {
        sampleCount: Math.min(n, 4),
        frameRate: fps,
        duration: duration,
        aspectRatio: '16:9',
      },
    }

    const response = await fetch(`${this.baseUrl}/models/${modelId}:predict`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': this.apiKey,
      },
      body: JSON.stringify(body),
      signal,
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      throw new Error(error.error?.message || `Gemini video generation failed: ${response.status}`)
    }

    const data = await response.json()
    const urls = data.predictions?.map((p: any) => p.bytesBase64Encoded ? `data:video/${format};base64,${p.bytesBase64Encoded}` : p.videoUrl).filter(Boolean) || []

    return {
      urls,
      metadata: {
        duration,
        fps,
        format,
        size: '1024x1024',  // Gemini video default size
      },
    }
  }

  private sizeToAspectRatio(size: string): string {
    switch (size) {
      case '256x256':
      case '512x512':
      case '1024x1024':
        return '1:1'
      case '1792x1024':
        return '16:9'
      case '1024x1792':
        return '9:16'
      default:
        return '1:1'
    }
  }
}