import 'server-only'
import type { ChatInputMessage, TextProviderAdapter } from './types.ts'
import { getProviderErrorCode } from './errors.ts'

export type OpenAICompatibleProviderKey =
  | 'openrouter'
  | 'nvidia'
  | 'sambanova'
  | 'mistral'
  | 'ollama-cloud'
  | 'pollinations'
  | 'cloudflare'
  | 'ovhcloud'

interface ProviderEndpointConfig {
  url: string
  maxTokensCap: number
  includeStreamUsage: boolean
  extraHeaders?: Record<string, string>
}

const PROVIDER_CONFIGS: Record<Exclude<OpenAICompatibleProviderKey, 'cloudflare'>, ProviderEndpointConfig> = {
  openrouter: {
    url: 'https://openrouter.ai/api/v1/chat/completions',
    maxTokensCap: 16384,
    includeStreamUsage: true,
    extraHeaders: {
      'HTTP-Referer': 'https://omniai.studio',
      'X-Title': 'OmniAI Studio',
    },
  },
  nvidia: {
    url: 'https://integrate.api.nvidia.com/v1/chat/completions',
    maxTokensCap: 16384,
    includeStreamUsage: true,
  },
  sambanova: {
    url: 'https://api.sambanova.ai/v1/chat/completions',
    maxTokensCap: 8192,
    includeStreamUsage: true,
  },
  mistral: {
    url: 'https://api.mistral.ai/v1/chat/completions',
    maxTokensCap: 16384,
    includeStreamUsage: false,
  },
  'ollama-cloud': {
    url: 'https://ollama.com/v1/chat/completions',
    maxTokensCap: 16384,
    includeStreamUsage: false,
  },
  pollinations: {
    url: 'https://gen.pollinations.ai/v1/chat/completions',
    maxTokensCap: 16384,
    includeStreamUsage: true,
  },
  ovhcloud: {
    url: 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/chat/completions',
    maxTokensCap: 8192,
    includeStreamUsage: true,
  },
}

const TIMEOUT_MS = 90_000

export class OpenAICompatibleChatAdapter implements TextProviderAdapter {
  readonly providerKey: OpenAICompatibleProviderKey
  private readonly apiKey: string
  private cachedCloudflareAccountId: string | null = null

  constructor(providerKey: OpenAICompatibleProviderKey, apiKey: string) {
    if (!apiKey) throw new Error(`${providerKey.toUpperCase().replace(/-/g, '_')}_NOT_CONFIGURED`)
    this.providerKey = providerKey
    this.apiKey = apiKey
  }

  private async resolveEndpointAndHeaders(signal?: AbortSignal): Promise<{
    url: string
    headers: Record<string, string>
    maxTokensCap: number
    includeStreamUsage: boolean
  }> {
    if (this.providerKey !== 'cloudflare') {
      const cfg = PROVIDER_CONFIGS[this.providerKey]
      const headers: Record<string, string> = {
        'content-type': 'application/json',
        ...(cfg.extraHeaders ?? {}),
      }
      if (!(this.providerKey === 'ovhcloud' && this.apiKey === 'anonymous')) {
        headers.authorization = `Bearer ${this.apiKey}`
      }
      return {
        url: cfg.url,
        headers,
        maxTokensCap: cfg.maxTokensCap,
        includeStreamUsage: cfg.includeStreamUsage,
      }
    }

    const email = process.env.CLOUDFLARE_EMAIL?.trim()
    const authHeaders: Record<string, string> =
      this.apiKey.startsWith('cfk_') && email
        ? { 'X-Auth-Email': email, 'X-Auth-Key': this.apiKey }
        : { authorization: `Bearer ${this.apiKey}` }

    let accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim() || this.cachedCloudflareAccountId
    if (!accountId) {
      if (this.apiKey.startsWith('cfk_') && !email) {
        throw new Error('CLOUDFLARE_ACCOUNT_ID_REQUIRED')
      }
      const accRes = await fetch('https://api.cloudflare.com/client/v4/accounts', {
        headers: { ...authHeaders, accept: 'application/json' },
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(10_000)]) : AbortSignal.timeout(10_000),
      })
      if (!accRes.ok) throw new Error('CLOUDFLARE_ACCOUNT_ID_REQUIRED')
      const accJson = (await accRes.json().catch(() => ({}))) as { result?: Array<{ id?: string }> }
      accountId = accJson.result?.[0]?.id?.trim() ?? null
      if (!accountId) throw new Error('CLOUDFLARE_ACCOUNT_ID_REQUIRED')
      this.cachedCloudflareAccountId = accountId
    }

    return {
      url: `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/v1/chat/completions`,
      headers: {
        ...authHeaders,
        'content-type': 'application/json',
      },
      maxTokensCap: 4096,
      includeStreamUsage: false,
    }
  }

  private async request(body: Record<string, unknown>, signal?: AbortSignal): Promise<Response> {
    const timeout = AbortSignal.timeout(TIMEOUT_MS)
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout
    const { url, headers } = await this.resolveEndpointAndHeaders(combined)
    return fetch(url, {
      method: 'POST',
      cache: 'no-store',
      redirect: 'error',
      signal: combined,
      headers,
      body: JSON.stringify(body),
    })
  }

  async generateText(modelId: string, prompt: string, signal?: AbortSignal): Promise<string> {
    const response = await this.request(
      {
        model: modelId,
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 64,
        stream: false,
      },
      signal,
    )
    if (!response.ok) throw new Error(await getProviderErrorCode(response, this.providerKey))
    const body = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> }
    const text = body.choices?.[0]?.message?.content
    if (!text?.trim()) throw new Error(`${this.providerKey.toUpperCase().replace(/-/g, '_')}_EMPTY_GENERATION`)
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
    const { maxTokensCap, includeStreamUsage } = await this.resolveEndpointAndHeaders(signal)
    const boundedMaxTokens = Math.max(1, Math.min(maxOutputTokens, maxTokensCap))
    const temperature =
      options?.speedPreference === 'fast' ? 0.25 : options?.speedPreference === 'quality' ? 0.7 : 0.5
    return this.request(
      {
        model: modelId,
        messages: messages.map(({ role, content }) => ({ role, content })),
        max_tokens: boundedMaxTokens,
        temperature,
        stream: true,
        ...(includeStreamUsage ? { stream_options: { include_usage: true } } : {}),
      },
      signal,
    )
  }
}
