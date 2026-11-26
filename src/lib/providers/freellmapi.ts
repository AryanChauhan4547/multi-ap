import 'server-only'
import type { ChatInputMessage, TextProviderAdapter } from './types.ts'
import { getProviderErrorCode } from './errors.ts'
import { consumeProviderEventStream } from './sse.ts'

// Fixed loopback destination: dashboard input cannot redirect stored credentials.
export const FREELLMAPI_BASE_URL = 'http://127.0.0.1:3001/v1'
export class FreeLLMAPIAdapter implements TextProviderAdapter {
  readonly providerKey = 'freellmapi'
  private readonly apiKey: string
  constructor(apiKey: string) {
    if (!apiKey) throw new Error('FREELLMAPI_NOT_CONFIGURED')
    this.apiKey = apiKey
  }
  async streamText(modelId: string, messages: ChatInputMessage[], signal?: AbortSignal, maxOutputTokens = 8192): Promise<Response> {
    const routes: Record<string, { model: string; cap: number }> = {
      'qwen3.5-397b': { model: 'ovh:Qwen3.5-397B-A17B', cap: 8192 },
      'qwen3.5-9b': { model: 'ovh:Qwen3.5-9B', cap: 8192 },
      'qwen3.5-4b': { model: 'ovh:Qwen3.5-4B', cap: 8192 },
    }
    const route = routes[modelId] || null
    if (!route) throw new Error('FREELLMAPI_MODEL_NOT_ALLOWED')
    if (!Number.isSafeInteger(maxOutputTokens) || maxOutputTokens < 1) throw new Error('FREELLMAPI_INVALID_OUTPUT_LIMIT')
    if (messages.some((message) => message.images?.length)) throw new Error('FREELLMAPI_IMAGE_INPUT_UNSUPPORTED')
    return fetch(`${FREELLMAPI_BASE_URL}/chat/completions`, {
      method: 'POST', cache: 'no-store', redirect: 'error',
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(240_000)]) : AbortSignal.timeout(240_000),
      headers: { authorization: `Bearer ${this.apiKey}`, 'content-type': 'application/json' },
      // Pin the OVH member as well as the logical model. Adding another paid
      // provider to the gateway must not silently change this route's host.
      body: JSON.stringify({ model: route.model, messages: messages.map(({ role, content }) => ({ role, content })),
        max_tokens: Math.min(route.cap, maxOutputTokens), stream: true, stream_options: { include_usage: true } }),
    })
  }
  async generateText(modelId: string, prompt: string, signal?: AbortSignal): Promise<string> {
    const response = await this.streamText(modelId, [{ role: 'user', content: prompt }], signal, 512)
    if (!response.ok) throw new Error(await getProviderErrorCode(response, 'freellmapi'))
    const result = await consumeProviderEventStream('freellmapi', response, () => {}, modelId)
    if (!result.text.trim()) throw new Error('FREELLMAPI_EMPTY_GENERATION')
    return result.text
  }
}
