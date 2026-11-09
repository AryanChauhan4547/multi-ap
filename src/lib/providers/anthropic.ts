import 'server-only'
import type { ChatInputMessage, TextProviderAdapter } from './types.ts'
import { getProviderErrorCode } from './errors.ts'
import { consumeProviderEventStream } from './sse.ts'

const API_URL = 'https://api.anthropic.com/v1/messages'
const API_VERSION = '2023-06-01'
const TIMEOUT_MS = 90_000

export class AnthropicMessagesAdapter implements TextProviderAdapter {
  readonly providerKey = 'anthropic'
  private readonly apiKey: string

  constructor(apiKey = process.env.ANTHROPIC_API_KEY) {
    if (!apiKey) throw new Error('ANTHROPIC_NOT_CONFIGURED')
    this.apiKey = apiKey
  }

  async streamText(modelId: string, messages: ChatInputMessage[], signal?: AbortSignal, maxOutputTokens = 1024): Promise<Response> {
    const timeout = AbortSignal.timeout(TIMEOUT_MS)
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout
    const system = messages.filter((message) => message.role === 'system').map((message) => message.content).join('\n')
    const conversation = messages.filter((message) => message.role !== 'system')
    return fetch(API_URL, {
      method: 'POST',
      cache: 'no-store',
      redirect: 'error',
      signal: combined,
      headers: {
        'x-api-key': this.apiKey,
        'anthropic-version': API_VERSION,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: modelId,
        max_tokens: maxOutputTokens,
        stream: true,
        ...(system ? { system } : {}),
        messages: conversation.map(({ role, content }) => ({ role, content })),
      }),
    })
  }

  async generateText(modelId: string, prompt: string, signal?: AbortSignal): Promise<string> {
    const response = await this.streamText(modelId, [{ role: 'user', content: prompt }], signal, 32)
    if (!response.ok) throw new Error(await getProviderErrorCode(response, 'anthropic'))
    const result = await consumeProviderEventStream('anthropic', response, () => {})
    if (!result.text.trim()) throw new Error('ANTHROPIC_EMPTY_GENERATION')
    return result.text
  }
}
