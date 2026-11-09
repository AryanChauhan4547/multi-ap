import 'server-only'
import type { ChatInputMessage, TextProviderAdapter } from './types.ts'
import { getProviderErrorCode } from './errors.ts'
import { consumeProviderEventStream } from './sse.ts'

const API_URL = 'https://api.x.ai/v1/responses'
const TIMEOUT_MS = 90_000

export class XAIResponsesAdapter implements TextProviderAdapter {
  readonly providerKey = 'xai'
  private readonly apiKey: string

  constructor(apiKey = process.env.XAI_API_KEY) {
    if (!apiKey) throw new Error('XAI_NOT_CONFIGURED')
    this.apiKey = apiKey
  }

  private async request(body: Record<string, unknown>, signal?: AbortSignal): Promise<Response> {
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
      },
      body: JSON.stringify(body),
    })
  }

  async streamText(modelId: string, messages: ChatInputMessage[], signal?: AbortSignal, maxOutputTokens = 1024): Promise<Response> {
    return this.request({
      model: modelId,
      input: messages.map(({ role, content }) => ({ role, content })),
      max_output_tokens: maxOutputTokens,
      stream: true,
      store: false,
    }, signal)
  }

  async generateText(modelId: string, prompt: string, signal?: AbortSignal): Promise<string> {
    const response = await this.streamText(modelId, [{ role: 'user', content: prompt }], signal, 32)
    if (!response.ok) throw new Error(await getProviderErrorCode(response, 'xai'))
    const result = await consumeProviderEventStream('xai', response, () => {})
    if (!result.text.trim()) throw new Error('XAI_EMPTY_GENERATION')
    return result.text
  }
}
