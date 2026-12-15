export const TEXT_PROVIDER_KEYS = [
  'openai',
  'anthropic',
  'gemini',
  'deepseek',
  'groq',
  'openrouter',
  'nvidia',
  'cohere',
  'sambanova',
  'mistral',
  'ollama-cloud',
  'pollinations',
  'cloudflare',
  'ovhcloud',
  'ollama',
] as const
export type TextProviderKey = typeof TEXT_PROVIDER_KEYS[number]

export const VIDEO_SEARCH_PROVIDER_KEYS = ['youtube', 'vimeo', 'dailymotion'] as const
export type VideoSearchProviderKey = typeof VIDEO_SEARCH_PROVIDER_KEYS[number]

export type ChatInputMessage = {
  role: 'user' | 'assistant' | 'system'
  content: string
  videos?: Array<{ mimeType: string; data: string }>
  images?: Array<{ mimeType: string; data: string }>
}

export type ProviderUsage = {
  inputTokens: number
  outputTokens: number
  cachedInputTokens?: number
  reasoningTokens?: number
  /** Exact USD amount from providers that return per-request cost. */
  providerCostUsd?: string
}

export type ProviderStreamEvent =
  | { type: 'delta'; text: string }
  | { type: 'completed'; usage?: ProviderUsage }
  | { type: 'error'; code: string }

export interface TextProviderAdapter {
  readonly providerKey: TextProviderKey
  generateText(modelId: string, prompt: string, signal?: AbortSignal): Promise<string>
  streamText(
    modelId: string,
    messages: ChatInputMessage[],
    signal?: AbortSignal,
    maxOutputTokens?: number,
    options?: {
      reasoningEffort?: 'none' | 'low' | 'medium' | 'high'
      speedPreference?: 'fast' | 'balanced' | 'quality'
    },
  ): Promise<Response>
}
