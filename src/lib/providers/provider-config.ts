import type { TextProviderKey, VideoSearchProviderKey } from './types'

export const PROVIDER_CREDENTIAL_ENVIRONMENT_KEYS: Record<TextProviderKey, string> = {
  openai: 'OPENAI_API_KEY',
  anthropic: 'ANTHROPIC_API_KEY',
  gemini: 'GEMINI_API_KEY',
  deepseek: 'DEEPSEEK_API_KEY',
  ollama: 'OLLAMA_ENABLED',
  groq: 'GROQ_API_KEY',
  openrouter: 'OPENROUTER_API_KEY',
  nvidia: 'NVIDIA_API_KEY',
  cohere: 'COHERE_API_KEY',
  sambanova: 'SAMBANOVA_API_KEY',
  mistral: 'MISTRAL_API_KEY',
  'ollama-cloud': 'OLLAMA_CLOUD_API_KEY',
  pollinations: 'POLLINATIONS_API_KEY',
  cloudflare: 'CLOUDFLARE_API_KEY',
  ovhcloud: 'OVHCLOUD_ENABLED',
}

export const VIDEO_SEARCH_PROVIDER_CREDENTIAL_ENVIRONMENT_KEYS: Record<VideoSearchProviderKey, string> = {
  youtube: 'YOUTUBE_API_KEY',
  vimeo: 'VIMEO_ACCESS_TOKEN',
  dailymotion: 'DAILYMOTION_API_KEY',
}

export function hasEnvironmentProviderCredential(providerKey: string, environment: NodeJS.ProcessEnv = process.env): boolean {
  const environmentKey = PROVIDER_CREDENTIAL_ENVIRONMENT_KEYS[providerKey as TextProviderKey]
  if (providerKey === 'ollama' || providerKey === 'ovhcloud') return environment[environmentKey]?.trim() === 'true'
  if (environmentKey) return Boolean(environment[environmentKey]?.trim())
  const videoSearchKey = VIDEO_SEARCH_PROVIDER_CREDENTIAL_ENVIRONMENT_KEYS[providerKey as VideoSearchProviderKey]
  return Boolean(videoSearchKey && environment[videoSearchKey]?.trim())
}
