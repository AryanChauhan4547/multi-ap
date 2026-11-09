import 'server-only'
import type { ChatInputMessage, TextProviderAdapter } from './types.ts'
import { getProviderErrorCode } from './errors.ts'
import { consumeProviderEventStream } from './sse.ts'

const API_URL = 'https://api.perplexity.ai/v1/agent'
const TIMEOUT_MS = 120_000

export class PerplexityAgentAdapter implements TextProviderAdapter {
  readonly providerKey = 'perplexity'
  private readonly apiKey: string

  constructor(apiKey = process.env.PERPLEXITY_API_KEY) {
    if (!apiKey) throw new Error('PERPLEXITY_NOT_CONFIGURED')
    this.apiKey = apiKey
  }

  private async request(modelId: string, messages: ChatInputMessage[], signal?: AbortSignal, maxOutputTokens = 1024) {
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
        accept: 'text/event-stream',
      },
      body: JSON.stringify({
        model: modelId,
        input: messages.map(({ role, content }) => ({ type: 'message', role, content })),
        max_output_tokens: maxOutputTokens,
        stream: true,
      }),
    })
  }

  streamText(modelId: string, messages: ChatInputMessage[], signal?: AbortSignal, maxOutputTokens = 1024) {
    return this.request(modelId, messages, signal, maxOutputTokens)
  }

  async generateText(modelId: string, prompt: string, signal?: AbortSignal) {
    const response = await this.streamText(modelId, [{ role: 'user', content: prompt }], signal, 32)
    if (!response.ok) throw new Error(await getProviderErrorCode(response, 'perplexity'))
    const result = await consumeProviderEventStream('perplexity', response, () => {})
    if (!result.text.trim()) throw new Error('PERPLEXITY_EMPTY_GENERATION')
    return result.text
  }
}
