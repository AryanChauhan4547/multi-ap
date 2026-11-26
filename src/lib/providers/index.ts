import 'server-only'
import { FreeLLMAPIAdapter } from './freellmapi.ts'
import { OllamaChatAdapter } from './ollama.ts'
import { MeshAPIAdapter } from './meshapi.ts'
import type { TextProviderAdapter, TextProviderKey } from './types.ts'
import { AnthropicMessagesAdapter } from './anthropic.ts'
import { GeminiGenerateContentAdapter } from './gemini.ts'
import { OpenAIResponsesAdapter } from './openai.ts'
import { XAIResponsesAdapter } from './xai.ts'
import { DeepSeekResponsesAdapter } from './deepseek.ts'
import { AlibabaResponsesAdapter } from './alibaba.ts'
import { OpenRouterChatCompletionsAdapter } from './openrouter.ts'
import { MistralChatCompletionsAdapter } from './mistral.ts'
import { CohereChatAdapter } from './cohere.ts'
import { PerplexityAgentAdapter } from './perplexity.ts'
import { MoonshotChatCompletionsAdapter } from './moonshot.ts'
import { GroqChatCompletionsAdapter } from './groq.ts'
import { BedrockConverseAdapter } from './bedrock.ts'
import { getProviderApiKey, hasProviderApiKey } from './credentials.ts'
import { PROVIDER_CREDENTIAL_ENVIRONMENT_KEYS } from './provider-config.ts'

export async function isTextProviderConfigured(providerKey: string): Promise<boolean> {
  if (providerKey === 'ollama') return process.env.OLLAMA_ENABLED === 'true'
  if (!Object.prototype.hasOwnProperty.call(PROVIDER_CREDENTIAL_ENVIRONMENT_KEYS, providerKey)) return false
  if (providerKey === 'bedrock') return Boolean(process.env.AWS_REGION?.trim() || process.env.AWS_DEFAULT_REGION?.trim())
  return hasProviderApiKey(providerKey as TextProviderKey)
}

export async function getTextProvider(providerKey: string, credentialOverride?: string): Promise<TextProviderAdapter> {
  if (providerKey === 'ollama' && process.env.OLLAMA_ENABLED === 'true') return new OllamaChatAdapter()
  if (!Object.prototype.hasOwnProperty.call(PROVIDER_CREDENTIAL_ENVIRONMENT_KEYS, providerKey)) throw new Error('PROVIDER_NOT_CONFIGURED')
  if (providerKey === 'bedrock') return new BedrockConverseAdapter()
  const apiKey = credentialOverride ?? await getProviderApiKey(providerKey as TextProviderKey)
  if (!apiKey) throw new Error('PROVIDER_NOT_CONFIGURED')
  switch (providerKey) {
    case 'freellmapi': return new FreeLLMAPIAdapter(apiKey)
    case 'openai':
      return new OpenAIResponsesAdapter(apiKey)
    case 'anthropic':
      return new AnthropicMessagesAdapter(apiKey)
    case 'gemini':
      return new GeminiGenerateContentAdapter(apiKey)
    case 'xai':
      return new XAIResponsesAdapter(apiKey)
    case 'deepseek':
      return new DeepSeekResponsesAdapter(apiKey)
    case 'alibaba':
      return new AlibabaResponsesAdapter(apiKey)
    case 'openrouter':
      return new OpenRouterChatCompletionsAdapter(apiKey)
    case 'mistral':
      return new MistralChatCompletionsAdapter(apiKey)
    case 'cohere':
      return new CohereChatAdapter(apiKey)
    case 'perplexity':
      return new PerplexityAgentAdapter(apiKey)
    case 'moonshot':
      return new MoonshotChatCompletionsAdapter(apiKey)
    case 'groq':
      return new GroqChatCompletionsAdapter(apiKey)
    case 'meshapi':
      return new MeshAPIAdapter(apiKey)
    default:
      throw new Error('PROVIDER_NOT_SUPPORTED')
  }
}

export function getProviderCredentialEnvironmentKey(providerKey: string): string | null {
  return Object.prototype.hasOwnProperty.call(PROVIDER_CREDENTIAL_ENVIRONMENT_KEYS, providerKey)
    ? PROVIDER_CREDENTIAL_ENVIRONMENT_KEYS[providerKey as TextProviderKey]
    : null
}
