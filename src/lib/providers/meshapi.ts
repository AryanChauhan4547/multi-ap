import 'server-only'
import { MeshAPI, MeshAPIApiError, type ChatMessage, type ContentPart } from 'meshapi-node-sdk'
import type { ChatInputMessage, TextProviderAdapter, ProviderUsage } from './types.ts'
import { getProviderErrorCode } from './errors.ts'
import { consumeProviderEventStream } from './sse.ts'

const MESHAPI_BASE_URL = 'https://api.meshapi.ai'
const TIMEOUT_MS = 120_000

export class MeshAPIAdapter implements TextProviderAdapter {
  readonly providerKey = 'meshapi' as const
  private readonly client: MeshAPI

  constructor(apiKey: string) {
    if (!apiKey) throw new Error('MESHAPI_NOT_CONFIGURED')
    this.client = new MeshAPI({
      baseUrl: MESHAPI_BASE_URL,
      token: apiKey,
      timeoutMs: TIMEOUT_MS,
    })
  }

  async generateText(modelId: string, prompt: string, signal?: AbortSignal): Promise<string> {
    try {
      const response = await this.client.chat.completions.create({
        model: modelId,
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 32,
        stream: false,
      }, { signal })

      const choice = response.choices?.[0]
      const content = choice?.message?.content
      if (!content || (typeof content === 'string' && !content.trim()) || (Array.isArray(content) && content.length === 0)) {
        throw new Error('MESHAPI_EMPTY_GENERATION')
      }
      return typeof content === 'string' ? content : JSON.stringify(content)
    } catch (error) {
      if (error instanceof MeshAPIApiError) {
        throw new Error(this.mapMeshError(error))
      }
      throw error
    }
  }

  async streamText(modelId: string, messages: ChatInputMessage[], signal?: AbortSignal, maxOutputTokens = 1024): Promise<Response> {
    try {
      // Convert our message format to MeshAPI format
      const meshMessages: ChatMessage[] = messages.map(({ role, content, images, videos }) => {
        if (images?.length || videos?.length) {
          const parts: ContentPart[] = [{ type: 'text', text: content }]
          for (const img of images ?? []) {
            parts.push({
              type: 'image_url',
              image_url: { url: `data:${img.mimeType};base64,${img.data}`, detail: 'auto' },
            })
          }
          for (const vid of videos ?? []) {
            parts.push({
              type: 'video_url',
              video_url: { url: `data:${vid.mimeType};base64,${vid.data}` },
            })
          }
          return { role, content: parts }
        }
        return { role, content }
      })

      const stream = await this.client.chat.completions.create({
        model: modelId,
        messages: meshMessages as any,
        max_tokens: maxOutputTokens,
        stream: true,
      }, { signal })

      // Convert AsyncIterable to Response for existing SSE infrastructure
      return this.streamToResponse(stream)
    } catch (error) {
      if (error instanceof MeshAPIApiError) {
        throw new Error(this.mapMeshError(error))
      }
      throw error
    }
  }

  private async streamToResponse(stream: AsyncIterable<unknown>): Promise<Response> {
    const encoder = new TextEncoder()
    let requestId: string | undefined
    const self = this

    const readable = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          for await (const chunk of stream as AsyncIterable<Record<string, unknown>>) {
            // Check if chunk has requestId (non-enumerable property)
            if ('requestId' in chunk && typeof chunk.requestId === 'string') {
              requestId = chunk.requestId
            }

            // Handle streaming chunks
            if (isChatCompletionChunk(chunk)) {
              const delta = chunk.choices?.[0]?.delta
              if (delta?.content) {
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({
                  type: 'delta',
                  text: delta.content,
                })}\n\n`))
              }
              if (chunk.usage) {
                // Include usage in final chunk
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({
                  type: 'completed',
                  usage: self.convertUsage(chunk.usage),
                  cost: chunk.cost,
                })}\n\n`))
              }
              // Check for finish reason
              const finishReason = chunk.choices?.[0]?.finish_reason
              if (finishReason && finishReason !== 'stop') {
                const errorCode = finishReason === 'length' ? 'MESHAPI_RESPONSE_INCOMPLETE_MAX_TOKENS' : `MESHAPI_FINISH_${finishReason.toUpperCase()}`
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({
                  type: 'error',
                  code: errorCode,
                })}\n\n`))
              }
            }
          }
          controller.close()
        } catch (error) {
          if (error instanceof MeshAPIApiError) {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({
              type: 'error',
              code: self.mapMeshError(error),
            })}\n\n`))
          } else {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({
              type: 'error',
              code: 'MESHAPI_STREAM_FAILED',
            })}\n\n`))
          }
          controller.close()
        }
      },
      cancel() {
        // Stream cancellation handled by AbortSignal
      },
    })

    // Add requestId as a non-standard header for tracking
    return new Response(readable, {
      headers: {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache, no-transform',
        'connection': 'keep-alive',
        'x-meshapi-request-id': requestId ?? '',
      },
    })
  }

  private convertUsage(usage: { prompt_tokens: number; completion_tokens: number; total_tokens: number; prompt_tokens_details?: { cached_tokens?: number }; completion_tokens_details?: { reasoning_tokens?: number } }): ProviderUsage {
    return {
      inputTokens: usage.prompt_tokens,
      outputTokens: usage.completion_tokens,
      cachedInputTokens: usage.prompt_tokens_details?.cached_tokens,
      reasoningTokens: usage.completion_tokens_details?.reasoning_tokens,
    }
  }

  private mapMeshError(error: MeshAPIApiError): string {
    const base = 'MESHAPI'
    if (error.errorCode) {
      return `${base}_${error.errorCode.toUpperCase().replace(/[^A-Z0-9_]/g, '_').slice(0, 64)}`
    }
    return `${base}_HTTP_${error.status}`
  }
}

function isChatCompletionChunk(chunk: unknown): chunk is {
  choices: Array<{
    delta?: { content?: string }
    finish_reason?: string
  }>
  usage?: { prompt_tokens: number; completion_tokens: number; total_tokens: number; prompt_tokens_details?: { cached_tokens?: number }; completion_tokens_details?: { reasoning_tokens?: number } }
  cost?: string
  requestId?: string
} {
  return (
    typeof chunk === 'object' &&
    chunk !== null &&
    Array.isArray((chunk as Record<string, unknown>).choices)
  )
}