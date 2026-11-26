export const TEXT_PROVIDER_KEYS = ['freellmapi', 'openai', 'anthropic', 'gemini', 'xai', 'deepseek', 'alibaba', 'openrouter', 'mistral', 'cohere', 'perplexity', 'moonshot', 'groq', 'bedrock', 'ollama', 'llama', 'replicate', 'meshapi'] as const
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
  streamText(modelId: string, messages: ChatInputMessage[], signal?: AbortSignal, maxOutputTokens?: number): Promise<Response>
}
