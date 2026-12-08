import 'server-only'
import type { ChatInputMessage, TextProviderAdapter } from './types.ts'
import { getProviderErrorCode } from './errors.ts'
import { readProviderJson } from './bounded-json.ts'

const API_URL = 'https://api.openai.com/v1/responses'
const TIMEOUT_MS = 90_000

export class OpenAIResponsesAdapter implements TextProviderAdapter {
  readonly providerKey = 'openai'
  private readonly apiKey: string

  constructor(apiKey = process.env.OPENAI_API_KEY) {
    if (!apiKey) throw new Error('OPENAI_NOT_CONFIGURED')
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

  async generateText(modelId: string, prompt: string, signal?: AbortSignal): Promise<string> {
    const response = await this.request({
      model: modelId,
      input: prompt,
      max_output_tokens: 32,
      store: false,
    }, signal)
    if (!response.ok) throw new Error(await getProviderErrorCode(response, 'openai'))

    const body = await readProviderJson(response, 256_000)
    if (!isRecord(body) || typeof body.output_text !== 'string' || !body.output_text.trim()) {
      throw new Error('OPENAI_EMPTY_GENERATION')
    }
    return body.output_text
  }

  async streamText(
    modelId: string,
    messages: ChatInputMessage[],
    signal?: AbortSignal,
    maxOutputTokens = 1024,
    options?: { reasoningEffort?: 'none' | 'low' | 'medium' | 'high' },
  ): Promise<Response> {
    const reasoningEffort = options?.reasoningEffort
    return this.request({
      model: modelId,
      input: messages.map(({ role, content }) => ({ role, content })),
      max_output_tokens: maxOutputTokens,
      ...(reasoningEffort && reasoningEffort !== 'none' ? { reasoning: { effort: reasoningEffort } } : {}),
      stream: true,
      store: false,
    }, signal)
  }
}


function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
