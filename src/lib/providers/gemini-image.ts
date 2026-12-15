import type { ImageProviderAdapter, ImageGenerationInput, ImageGenerationResult } from '../image-providers'

interface GeminiInlineData {
  mimeType?: string
  data?: string
}

interface GeminiContentPart {
  text?: string
  inlineData?: GeminiInlineData
}

interface GeminiGenerateContentResponse {
  candidates?: Array<{
    content?: {
      parts?: GeminiContentPart[]
    }
  }>
  usageMetadata?: {
    promptTokenCount?: number
    candidatesTokenCount?: number
  }
}

export class GeminiImageAdapter implements ImageProviderAdapter {
  readonly providerKey = 'gemini' as const
  private readonly baseUrl = 'https://generativelanguage.googleapis.com/v1beta'
  private readonly apiKey: string

  constructor(apiKey: string) {
    this.apiKey = apiKey
  }

  async generateImage(input: ImageGenerationInput, signal?: AbortSignal): Promise<ImageGenerationResult> {
    if (input.modelId.startsWith('imagen-')) {
      return this.generateWithImagenPredict(input, signal)
    }
    return this.generateWithNanoBanana(input, signal)
  }

  private async generateWithNanoBanana(
    input: ImageGenerationInput,
    signal?: AbortSignal,
  ): Promise<ImageGenerationResult> {
    const { prompt, modelId, size = '1024x1024', n = 1, onProgress } = input
    const count = Math.min(Math.max(n, 1), 4)
    const aspectRatio = this.sizeToAspectRatio(size)

    onProgress?.({ progress: 0.15, message: 'Dispatching prompt to Gemini Nano Banana…' })

    const urls: string[] = []
    const revisedPrompts: string[] = []
    let totalIn = 0
    let totalOut = 0

    for (let i = 0; i < count; i += 1) {
      const response = await fetch(
        `${this.baseUrl}/models/${encodeURIComponent(modelId)}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': this.apiKey,
          },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              responseModalities: ['TEXT', 'IMAGE'],
              imageConfig: { aspectRatio },
            },
          }),
          signal,
        },
      )

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}))
        const rawMsg = String((errJson as { error?: { message?: string } })?.error?.message || '')
        if (response.status === 429 && /limit:\s*0|free_tier/i.test(rawMsg)) {
          throw new Error(
            'Nano Banana requires Billing Tier 1 enabled on the configured Google AI Studio project (Google API sets unbilled Nano Banana quota to 0). Select FLUX.1 Schnell in the Model menu to generate immediately, or enable Tier 1 billing on your Gemini project.',
          )
        }
        throw new Error(rawMsg || `Gemini image generation failed: ${response.status}`)
      }

      const data = (await response.json()) as GeminiGenerateContentResponse
      const parts = data.candidates?.[0]?.content?.parts ?? []
      for (const part of parts) {
        if (part.inlineData?.data) {
          const mime = part.inlineData.mimeType || 'image/png'
          urls.push(`data:${mime};base64,${part.inlineData.data}`)
        } else if (part.text?.trim()) {
          revisedPrompts.push(part.text.trim())
        }
      }

      if (data.usageMetadata) {
        totalIn += Number(data.usageMetadata.promptTokenCount ?? 0)
        totalOut += Number(data.usageMetadata.candidatesTokenCount ?? 0)
      }

      onProgress?.({
        progress: Math.min(0.85, 0.25 + ((i + 1) / count) * 0.6),
        message: count > 1 ? `Generated image ${i + 1} of ${count}…` : 'Decoding Nano Banana image output…',
      })
    }

    onProgress?.({ progress: 0.9, message: 'Decoding Nano Banana image output…' })

    return {
      urls,
      ...(revisedPrompts.length ? { revisedPrompts } : {}),
      ...(totalIn || totalOut ? { usage: { inputTokens: totalIn, outputTokens: totalOut } } : {}),
    }
  }

  private async generateWithImagenPredict(
    input: ImageGenerationInput,
    signal?: AbortSignal,
  ): Promise<ImageGenerationResult> {
    const { prompt, modelId, size = '1024x1024', n = 1 } = input

    const body = {
      instances: [{ prompt }],
      parameters: {
        sampleCount: Math.min(n, 4),
        aspectRatio: this.sizeToAspectRatio(size),
      },
    }

    const response = await fetch(`${this.baseUrl}/models/${encodeURIComponent(modelId)}:predict`, {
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
      throw new Error(
        (error as { error?: { message?: string } }).error?.message ||
          `Gemini image generation failed: ${response.status}`,
      )
    }

    const data = await response.json()
    const urls =
      data.predictions
        ?.map((p: { bytesBase64Encoded?: string; imageUrl?: string }) =>
          p.bytesBase64Encoded ? `data:image/png;base64,${p.bytesBase64Encoded}` : p.imageUrl,
        )
        .filter(Boolean) || []

    return { urls }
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
