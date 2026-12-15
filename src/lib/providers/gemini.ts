import 'server-only'
import type { ChatInputMessage, TextProviderAdapter } from './types.ts'
import { getProviderErrorCode } from './errors.ts'
import { consumeProviderEventStream } from './sse.ts'

const API_URL = 'https://generativelanguage.googleapis.com/v1beta/models/'
const TIMEOUT_MS = 240_000

export class GeminiGenerateContentAdapter implements TextProviderAdapter {
  readonly providerKey = 'gemini'
  private readonly apiKey: string

  constructor(apiKey = process.env.GEMINI_API_KEY) {
    if (!apiKey) throw new Error('GEMINI_NOT_CONFIGURED')
    this.apiKey = apiKey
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
    const timeout = AbortSignal.timeout(TIMEOUT_MS)
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout
    const system = messages.filter((message) => message.role === 'system').map((message) => message.content).join('\n')
    const conversation = messages.filter((message) => message.role !== 'system')
    const temperature =
      options?.speedPreference === 'fast' ? 0.25 : options?.speedPreference === 'quality' ? 0.7 : 0.5
    const endpoint = new URL(`${API_URL}${encodeURIComponent(modelId)}:streamGenerateContent`)
    endpoint.searchParams.set('alt', 'sse')
    return fetch(endpoint, {
      method: 'POST',
      cache: 'no-store',
      redirect: 'error',
      signal: combined,
      headers: {
        'x-goog-api-key': this.apiKey,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
        contents: conversation.map((message) => ({
          role: message.role === 'assistant' ? 'model' : 'user',
          parts: [
            ...(message.content ? [{ text: message.content }] : []),
            ...[...(message.images ?? []), ...(message.videos ?? [])].map((image) => ({ inlineData: { mimeType: image.mimeType, data: image.data } })),
          ],
        })),
        generationConfig: { maxOutputTokens, temperature },
      }),
    })
  }

  async generateText(modelId: string, prompt: string, signal?: AbortSignal): Promise<string> {
    const response = await this.streamText(modelId, [{ role: 'user', content: prompt }], signal, 32)
    if (!response.ok) throw new Error(await getProviderErrorCode(response, 'gemini'))
    const result = await consumeProviderEventStream('gemini', response, () => {})
    if (!result.text.trim()) throw new Error('GEMINI_EMPTY_GENERATION')
    return result.text
  }
}
