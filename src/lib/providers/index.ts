import 'server-only'
import { OllamaChatAdapter } from './ollama.ts'
import type { TextProviderAdapter, TextProviderKey } from './types.ts'
import { AnthropicMessagesAdapter } from './anthropic.ts'
import { GeminiGenerateContentAdapter } from './gemini.ts'
import { OpenAIResponsesAdapter } from './openai.ts'
import { DeepSeekResponsesAdapter } from './deepseek.ts'
import { GroqChatAdapter } from './groq.ts'
import { CohereChatAdapter } from './cohere.ts'
import { OpenAICompatibleChatAdapter } from './openai-compatible-chat.ts'
import { getProviderApiKey, hasProviderApiKey } from './credentials.ts'
import { PROVIDER_CREDENTIAL_ENVIRONMENT_KEYS } from './provider-config.ts'

export async function isTextProviderConfigured(providerKey: string): Promise<boolean> {
  if (providerKey === 'ollama') return process.env.OLLAMA_ENABLED === 'true'
  if (providerKey === 'ovhcloud') return process.env.OVHCLOUD_ENABLED === 'true'
  if (providerKey === 'cloudflare') {
    const hasKey = await hasProviderApiKey('cloudflare')
    return hasKey && Boolean(process.env.CLOUDFLARE_ACCOUNT_ID?.trim() || process.env.CLOUDFLARE_EMAIL?.trim())
  }
  if (!Object.prototype.hasOwnProperty.call(PROVIDER_CREDENTIAL_ENVIRONMENT_KEYS, providerKey)) return false
  return hasProviderApiKey(providerKey as TextProviderKey)
}

export async function getTextProvider(providerKey: string, credentialOverride?: string): Promise<TextProviderAdapter> {
  if (providerKey === 'ollama' && process.env.OLLAMA_ENABLED === 'true') return new OllamaChatAdapter()
  if (providerKey === 'ovhcloud') {
    const key = credentialOverride ?? (await getProviderApiKey('ovhcloud').catch(() => null))
    if (key && key !== 'true') return new OpenAICompatibleChatAdapter('ovhcloud', key)
    if (process.env.OVHCLOUD_ENABLED === 'true') return new OpenAICompatibleChatAdapter('ovhcloud', 'anonymous')
    throw new Error('PROVIDER_NOT_CONFIGURED')
  }
  if (!Object.prototype.hasOwnProperty.call(PROVIDER_CREDENTIAL_ENVIRONMENT_KEYS, providerKey)) throw new Error('PROVIDER_NOT_CONFIGURED')
  const apiKey = credentialOverride ?? await getProviderApiKey(providerKey as TextProviderKey)
  if (!apiKey) throw new Error('PROVIDER_NOT_CONFIGURED')
  switch (providerKey) {
    case 'openai':
      return new OpenAIResponsesAdapter(apiKey)
    case 'anthropic':
      return new AnthropicMessagesAdapter(apiKey)
    case 'gemini':
      return new GeminiGenerateContentAdapter(apiKey)
    case 'deepseek':
      return new DeepSeekResponsesAdapter(apiKey)
    case 'groq':
      return new GroqChatAdapter(apiKey)
    case 'cohere':
      return new CohereChatAdapter(apiKey)
    case 'openrouter':
    case 'nvidia':
    case 'sambanova':
    case 'mistral':
    case 'ollama-cloud':
    case 'pollinations':
    case 'cloudflare':
      return new OpenAICompatibleChatAdapter(providerKey, apiKey)
    default:
      throw new Error('PROVIDER_NOT_SUPPORTED')
  }
}

export function getProviderCredentialEnvironmentKey(providerKey: string): string | null {
  return Object.prototype.hasOwnProperty.call(PROVIDER_CREDENTIAL_ENVIRONMENT_KEYS, providerKey)
    ? PROVIDER_CREDENTIAL_ENVIRONMENT_KEYS[providerKey as TextProviderKey]
    : null
}
