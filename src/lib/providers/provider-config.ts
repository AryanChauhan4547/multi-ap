import type { TextProviderKey, VideoSearchProviderKey } from './types'

export const PROVIDER_CREDENTIAL_ENVIRONMENT_KEYS: Record<TextProviderKey, string> = {
  freellmapi: 'FREELLMAPI_API_KEY',
  openai: 'OPENAI_API_KEY',
  anthropic: 'ANTHROPIC_API_KEY',
  gemini: 'GEMINI_API_KEY',
  xai: 'XAI_API_KEY',
  deepseek: 'DEEPSEEK_API_KEY',
  alibaba: 'DASHSCOPE_API_KEY',
  openrouter: 'OPENROUTER_API_KEY',
  mistral: 'MISTRAL_API_KEY',
  cohere: 'COHERE_API_KEY',
  perplexity: 'PERPLEXITY_API_KEY',
  moonshot: 'MOONSHOT_API_KEY',
  groq: 'GROQ_API_KEY',
  bedrock: 'AWS_REGION',
  ollama: 'OLLAMA_ENABLED',
  llama: 'LLAMA_ENABLED',
  replicate: 'REPLICATE_API_KEY',
  meshapi: 'MESHAPI_API_KEY',
}

export const VIDEO_SEARCH_PROVIDER_CREDENTIAL_ENVIRONMENT_KEYS: Record<VideoSearchProviderKey, string> = {
  youtube: 'YOUTUBE_API_KEY',
  vimeo: 'VIMEO_ACCESS_TOKEN',
  dailymotion: 'DAILYMOTION_API_KEY',
}

export function hasEnvironmentProviderCredential(providerKey: string, environment: NodeJS.ProcessEnv = process.env): boolean {
  const environmentKey = PROVIDER_CREDENTIAL_ENVIRONMENT_KEYS[providerKey as TextProviderKey]
  if (environmentKey) return Boolean(environment[environmentKey]?.trim())
  const videoSearchKey = VIDEO_SEARCH_PROVIDER_CREDENTIAL_ENVIRONMENT_KEYS[providerKey as VideoSearchProviderKey]
  return Boolean(videoSearchKey && environment[videoSearchKey]?.trim())
}
