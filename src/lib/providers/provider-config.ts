import type { TextProviderKey } from './types'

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
}

export function hasEnvironmentProviderCredential(providerKey: string, environment: NodeJS.ProcessEnv = process.env): boolean {
  const environmentKey = PROVIDER_CREDENTIAL_ENVIRONMENT_KEYS[providerKey as TextProviderKey]
  return Boolean(environmentKey && environment[environmentKey]?.trim())
}
