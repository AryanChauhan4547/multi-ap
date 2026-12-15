import 'server-only'
import type { ChatInputMessage, TextProviderAdapter } from './types.ts'
import { getProviderErrorCode } from './errors.ts'

const API_URL = 'https://api.cohere.com/v2/chat'
const TIMEOUT_MS = 90_000

export class CohereChatAdapter implements TextProviderAdapter {
  readonly providerKey = 'cohere' as const
  private readonly apiKey: string

  constructor(apiKey = process.env.COHERE_API_KEY) {
    if (!apiKey) throw new Error('COHERE_NOT_CONFIGURED')
    this.apiKey = apiKey
  }

  private async request(body: Record<string, unknown>, accept: string, signal?: AbortSignal): Promise<Response> {
    const timeout = AbortSignal.timeout(TIMEOUT_MS)
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout
    return fetch(API_URL, {
      method: 'POST',
      cache: 'no-store',
      redirect: 'error',
      signal: combined,
      headers: {
        authorization: `Bearer ${this.apiKey}`,
        'content-type': 'application/json',
        accept,
      },
      body: JSON.stringify(body),
    })
  }

  async generateText(modelId: string, prompt: string, signal?: AbortSignal): Promise<string> {
    const response = await this.request(
      {
        model: modelId,
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 64,
        stream: false,
      },
      'application/json',
      signal,
    )
    if (!response.ok) throw new Error(await getProviderErrorCode(response, 'cohere'))
    const body = (await response.json()) as {
      message?: { content?: Array<{ type?: string; text?: string }> }
    }
    const textPart = body.message?.content?.find((c) => c.type === 'text' && typeof c.text === 'string')?.text
    if (!textPart?.trim()) throw new Error('COHERE_EMPTY_GENERATION')
    return textPart
  }

  async streamText(
    modelId: string,
    messages: ChatInputMessage[],
    signal?: AbortSignal,
    maxOutputTokens = 1024,
    options?: {
      reasoningEffort?: 'none' | 'low' | 'medium' | 'high'
      speedPreference?: 'fast' | 'balanced' | 'quality'
    },
  ): Promise<Response> {
    const boundedMaxTokens = Math.max(1, Math.min(maxOutputTokens, 4096))
    const temperature =
      options?.speedPreference === 'fast' ? 0.25 : options?.speedPreference === 'quality' ? 0.7 : 0.5
    return this.request(
      {
        model: modelId,
        messages: messages.map(({ role, content }) => ({ role, content })),
        max_tokens: boundedMaxTokens,
        temperature,
        stream: true,
      },
      'text/event-stream',
      signal,
    )
  }
}
