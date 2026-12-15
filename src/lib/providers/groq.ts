import 'server-only'
import type { ChatInputMessage, TextProviderAdapter } from './types.ts'
import { getProviderErrorCode } from './errors.ts'

const API_URL = 'https://api.groq.com/openai/v1/chat/completions'
const TIMEOUT_MS = 90_000

export class GroqChatAdapter implements TextProviderAdapter {
  readonly providerKey = 'groq' as const
  private readonly apiKey: string

  constructor(apiKey = process.env.GROQ_API_KEY) {
    if (!apiKey) throw new Error('GROQ_NOT_CONFIGURED')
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
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 32,
      stream: false,
    }, signal)
    if (!response.ok) throw new Error(await getProviderErrorCode(response, 'groq'))
    const body = await response.json() as { choices?: Array<{ message?: { content?: string } }> }
    const text = body.choices?.[0]?.message?.content
    if (!text?.trim()) throw new Error('GROQ_EMPTY_GENERATION')
    return text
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
    const modelMaxTokens =
      modelId === 'allam-2-7b'
        ? 2048
        : modelId === 'qwen/qwen3.8-27b' || modelId === 'openai/gpt-oss-safeguard-20b'
          ? 16384
          : 65536
    const boundedMaxTokens = Math.max(1, Math.min(maxOutputTokens, modelMaxTokens))
    const temperature =
      options?.speedPreference === 'fast' ? 0.25 : options?.speedPreference === 'quality' ? 0.7 : 0.5
    const supportsReasoningEffort = modelId.startsWith('openai/gpt-oss')
    const mappedEffort =
      options?.reasoningEffort === 'high'
        ? 'high'
        : options?.reasoningEffort === 'medium'
          ? 'medium'
          : 'low'
    return this.request({
      model: modelId,
      messages: messages.map(({ role, content }) => ({ role, content })),
      max_tokens: boundedMaxTokens,
      temperature,
      ...(supportsReasoningEffort ? { reasoning_effort: mappedEffort } : {}),
      stream: true,
      stream_options: { include_usage: true },
    }, signal)
  }
}
