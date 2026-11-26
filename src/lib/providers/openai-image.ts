import { ImageProviderAdapter, ImageGenerationInput, ImageGenerationResult, VideoGenerationInput, VideoGenerationResult } from '../image-providers'

export class OpenAIImageAdapter implements ImageProviderAdapter {
  readonly providerKey = 'openai' as const
  private readonly baseUrl = 'https://api.openai.com/v1'

  constructor(private readonly apiKey: string) {}

  async generateImage(input: ImageGenerationInput, signal?: AbortSignal): Promise<ImageGenerationResult> {
    const { prompt, modelId, size = '1024x1024', quality = 'standard', style = 'vivid', n = 1 } = input

    const body = {
      model: modelId,
      prompt,
      n: Math.min(n, 4),
      size,
      quality: modelId === 'dall-e-2' ? undefined : quality,
      style: modelId === 'dall-e-2' ? undefined : style,
      response_format: 'url',
    }

    const response = await fetch(`${this.baseUrl}/images/generations`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal,
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      throw new Error(error.error?.message || `OpenAI image generation failed: ${response.status}`)
    }

    const data = await response.json()
    return {
      urls: data.data?.map((d: any) => d.url).filter(Boolean) || [],
      revisedPrompts: data.data?.map((d: any) => d.revised_prompt).filter(Boolean),
    }
  }

  async generateVideo(input: VideoGenerationInput, signal?: AbortSignal): Promise<VideoGenerationResult> {
    const { prompt, modelId, size = '1024x1024', duration = 5, fps = 24, format = 'mp4', n = 1 } = input

    const body = {
      model: modelId,
      prompt,
      n: Math.min(n, 4),
      size,
      duration,
      fps,
      format,
    }

    const response = await fetch(`${this.baseUrl}/videos/generations`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal,
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      throw new Error(error.error?.message || `OpenAI video generation failed: ${response.status}`)
    }

    const data = await response.json()
    return {
      urls: data.data?.map((d: any) => d.url).filter(Boolean) || [],
      metadata: {
        duration,
        fps,
        format,
        size,
      },
    }
  }
}