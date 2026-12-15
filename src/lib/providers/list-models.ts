import 'server-only'
import type { TextProviderKey } from './types.ts'
import { readProviderJson } from './bounded-json.ts'

export type ListedModel = {
  id: string
  displayName: string
  description?: string
  contextWindow?: number
  maxOutputTokens?: number
  inputPricePerMTok?: string
  outputPricePerMTok?: string
  capabilities?: Record<string, unknown>
}
const PAGE_SIZE = 100
const MAX_PAGES = 5
const MAX_DATABASE_INT = 2_147_483_647
const MAX_MODEL_PRICE = 99_999_999.999999
const MAX_CATALOGUE_TEXT_LENGTH = 4_000

const endpoints: Record<TextProviderKey, string> = {
  openai: 'https://api.openai.com/v1/models',
  anthropic: 'https://api.anthropic.com/v1/models',
  gemini: 'https://generativelanguage.googleapis.com/v1beta/models',
  deepseek: 'https://api.deepseek.com/models',
  ollama: '',
  groq: 'https://api.groq.com/openai/v1/models',
  openrouter: 'https://openrouter.ai/api/v1/models',
  nvidia: 'https://integrate.api.nvidia.com/v1/models',
  cohere: 'https://api.cohere.com/v2/models',
  sambanova: 'https://api.sambanova.ai/v1/models',
  mistral: 'https://api.mistral.ai/v1/models',
  'ollama-cloud': 'https://ollama.com/v1/models',
  pollinations: 'https://gen.pollinations.ai/v1/models',
  ovhcloud: 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/models',
  cloudflare: '',
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? value as Record<string, unknown> : null
}

function pricePerTokenToPerMillion(value: unknown): string | undefined {
  const price = typeof value === 'number' && Number.isFinite(value) ? value : typeof value === 'string' ? Number(value) : NaN
  const perMillion = price * 1_000_000
  if (!Number.isFinite(perMillion) || perMillion < 0 || perMillion > MAX_MODEL_PRICE) return undefined
  return perMillion.toFixed(6).replace(/0+$/, '').replace(/\.$/, '') || '0'
}

function catalogueText(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.trim()) return undefined
  return value.slice(0, MAX_CATALOGUE_TEXT_LENGTH)
}

function modelList(payload: unknown, provider: TextProviderKey): ListedModel[] {
  const data = asRecord(payload)
  const rows = provider === 'gemini' || provider === 'cohere' ? data?.models : data?.data
  if (!Array.isArray(rows)) return []
  return rows.flatMap((row): ListedModel[] => {
    const value = asRecord(row)
    if (!value) return []
    const rawId = provider === 'gemini' || provider === 'cohere' ? value?.name : value?.id
    if (typeof rawId !== 'string' || !/^[A-Za-z0-9._:/-]{1,128}$/.test(rawId.trim())) return []
    const normalizedId = rawId.trim()
    const id = provider === 'gemini' ? normalizedId.replace(/^models\//, '') : normalizedId
    const rawName = provider === 'gemini' ? value?.displayName : value?.name
    const description = catalogueText(value.description)
    return [{
      id,
      displayName: catalogueText(rawName)?.slice(0, 128) ?? id,
      ...(description ? { description } : {}),
    }]
  })
}

function pageRequestUrl(provider: TextProviderKey, cursor?: string): string {
  const url = new URL(endpoints[provider])
  if (provider === 'openai') url.searchParams.set('limit', String(PAGE_SIZE))
  if (provider === 'anthropic') url.searchParams.set('limit', String(PAGE_SIZE))
  if (provider === 'gemini') url.searchParams.set('pageSize', String(PAGE_SIZE))
  if (cursor) {
    if (provider === 'gemini') url.searchParams.set('pageToken', cursor)
    else if (provider === 'anthropic') url.searchParams.set('after_id', cursor)
    else url.searchParams.set('after', cursor)
  }
  return url.toString()
}

function nextCursor(payload: unknown, provider: TextProviderKey): string | undefined {
  const data = asRecord(payload)
  if (!data) return undefined
  if (provider === 'anthropic' && data.has_more === true && typeof data.last_id === 'string') return data.last_id
  if (provider === 'gemini' && typeof data.nextPageToken === 'string' && data.nextPageToken.trim()) return data.nextPageToken.trim()
  if (data.has_more === true && typeof data.last_id === 'string' && data.last_id.trim()) return data.last_id.trim()
  return undefined
}

export async function listProviderModels(provider: TextProviderKey, signal?: AbortSignal, credential?: string | null) {
  if (provider === 'ollama' || provider === 'cloudflare') throw new Error('PROVIDER_MODEL_DISCOVERY_UNSUPPORTED')
  if (provider === 'ovhcloud') {
    const res = await fetch(endpoints.ovhcloud, { signal: signal ?? AbortSignal.timeout(12_000) })
    if (!res.ok) throw new Error(`PROVIDER_MODEL_LIST_HTTP_${res.status}`)
    return modelList(await res.json(), 'ovhcloud')
  }
  const keyName = {
    openai: 'OPENAI_API_KEY',
    anthropic: 'ANTHROPIC_API_KEY',
    gemini: 'GEMINI_API_KEY',
    deepseek: 'DEEPSEEK_API_KEY',
    groq: 'GROQ_API_KEY',
    openrouter: 'OPENROUTER_API_KEY',
    nvidia: 'NVIDIA_API_KEY',
    cohere: 'COHERE_API_KEY',
    sambanova: 'SAMBANOVA_API_KEY',
    mistral: 'MISTRAL_API_KEY',
    'ollama-cloud': 'OLLAMA_CLOUD_API_KEY',
    pollinations: 'POLLINATIONS_API_KEY',
  }[provider as string]
  const apiKey = credential ?? (keyName ? process.env[keyName]?.trim() : undefined)
  if (!apiKey) throw new Error('PROVIDER_NOT_CONFIGURED')
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 12_000)
  const abort = () => controller.abort()
  signal?.addEventListener('abort', abort, { once: true })
  try {
    const headers: Record<string, string> = { accept: 'application/json' }
    if (
      provider === 'openai' ||
      provider === 'deepseek' ||
      provider === 'groq' ||
      provider === 'openrouter' ||
      provider === 'nvidia' ||
      provider === 'cohere' ||
      provider === 'sambanova' ||
      provider === 'mistral' ||
      provider === 'ollama-cloud' ||
      provider === 'pollinations'
    ) {
      headers.authorization = `Bearer ${apiKey}`
    }
    if (provider === 'anthropic') {
      headers['x-api-key'] = apiKey
      headers['anthropic-version'] = '2023-06-01'
    }
    if (provider === 'gemini') headers['x-goog-api-key'] = apiKey

    const models: ListedModel[] = []
    const seenCursors = new Set<string>()
    let cursor: string | undefined
    let more = false
    for (let page = 0; page < MAX_PAGES; page += 1) {
      const response = await fetch(pageRequestUrl(provider, cursor), {
        headers,
        signal: controller.signal,
        redirect: 'error',
        cache: 'no-store',
      })
      if (!response.ok) throw new Error('PROVIDER_MODEL_LIST_FAILED')
      const payload = await readProviderJson(response, 1_000_000)
      models.push(...modelList(payload, provider))
      const next = nextCursor(payload, provider)
      more = Boolean(next)
      if (!next || seenCursors.has(next)) break
      seenCursors.add(next)
      cursor = next
    }
    const uniqueModels = [...new Map(models.map((model) => [model.id, model])).values()]
    return { models: uniqueModels, truncated: more }
  } finally {
    clearTimeout(timeout)
    signal?.removeEventListener('abort', abort)
  }
}
