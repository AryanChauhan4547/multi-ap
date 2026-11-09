import 'server-only'
import type { ChatInputMessage, TextProviderAdapter } from './types.ts'
import { getProviderErrorCode } from './errors.ts'
import { consumeProviderEventStream } from './sse.ts'

const API_URL = 'https://api.groq.com/openai/v1/chat/completions'
const TIMEOUT_MS = 90_000

export class GroqChatCompletionsAdapter implements TextProviderAdapter {
  readonly providerKey = 'groq'
  private readonly apiKey: string

  constructor(apiKey = process.env.GROQ_API_KEY) {
    if (!apiKey) throw new Error('GROQ_NOT_CONFIGURED')
    this.apiKey = apiKey
  }

  async streamText(modelId: string, messages: ChatInputMessage[], signal?: AbortSignal, maxOutputTokens = 1024): Promise<Response> {
    const timeout = AbortSignal.timeout(TIMEOUT_MS)
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout
    return fetch(API_URL, {
      method: 'POST',
      cache: 'no-store',
      redirect: 'error',
      signal: combined,
      headers: { authorization: `Bearer ${this.apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model: modelId, messages, max_completion_tokens: maxOutputTokens, stream: true }),
    })
  }

  async generateText(modelId: string, prompt: string, signal?: AbortSignal): Promise<string> {
    const response = await this.streamText(modelId, [{ role: 'user', content: prompt }], signal, 32)
    if (!response.ok) throw new Error(await getProviderErrorCode(response, 'groq'))
    const result = await consumeProviderEventStream('groq', response, () => {})
    if (!result.text.trim()) throw new Error('GROQ_EMPTY_GENERATION')
    return result.text
  }
}
