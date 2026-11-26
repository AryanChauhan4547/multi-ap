import { ImageProviderAdapter, VideoGenerationInput, VideoGenerationResult } from '../image-providers'

export class ReplicateVideoAdapter implements ImageProviderAdapter {
  readonly providerKey = 'replicate' as const
  private readonly baseUrl = 'https://api.replicate.com/v1'

  constructor(private readonly apiKey: string) {}

  async generateImage(input: VideoGenerationInput, signal?: AbortSignal): Promise<VideoGenerationResult> {
    // Delegate to generateVideo for image generation with single frame
    return this.generateVideo({ ...input, duration: 1, fps: 1 }, signal)
  }

  async generateVideo(input: VideoGenerationInput, signal?: AbortSignal): Promise<VideoGenerationResult> {
    const { prompt, modelId, size = '1024x1024', duration = 5, fps = 24, format = 'mp4', n = 1 } = input

    // Parse size to width/height
    const [width, height] = size.split('x').map(Number)

    const body = {
      input: {
        prompt,
        width,
        height,
        num_frames: duration * fps,
        fps,
        model_version: modelId,
      },
    }

    const response = await fetch(`${this.baseUrl}/predictions`, {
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
      throw new Error(error.detail || error.error || `Replicate video generation failed: ${response.status}`)
    }

    const prediction = await response.json()

    // Poll for completion
    let result = prediction
    while (result.status === 'starting' || result.status === 'processing') {
      await new Promise(resolve => setTimeout(resolve, 2000))
      const pollResponse = await fetch(`${this.baseUrl}/predictions/${result.id}`, {
        headers: { 'Authorization': `Bearer ${this.apiKey}` },
        signal,
      })
      if (!pollResponse.ok) break
      result = await pollResponse.json()
    }

    if (result.status === 'failed') {
      throw new Error(result.error || 'Video generation failed')
    }

    const urls = result.output?.map((url: string) => url).filter(Boolean) || []

    return {
      urls: urls.slice(0, n),
      metadata: {
        duration,
        fps,
        format,
        size,
      },
    }
  }
}