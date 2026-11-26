import 'server-only'
import type { TextProviderKey } from './types.ts'
import { getDashScopeBaseUrl } from './alibaba.ts'
import { readProviderJson } from './bounded-json.ts'
import { listBedrockModels } from './bedrock.ts'
import { MeshAPI } from 'meshapi-node-sdk'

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
  freellmapi: 'http://127.0.0.1:3001/v1/models',
  openai: 'https://api.openai.com/v1/models',
  anthropic: 'https://api.anthropic.com/v1/models',
  gemini: 'https://generativelanguage.googleapis.com/v1beta/models',
  xai: 'https://api.x.ai/v1/language-models',
  deepseek: 'https://api.deepseek.com/models',
  alibaba: '',
  openrouter: 'https://openrouter.ai/api/v1/models',
  mistral: 'https://api.mistral.ai/v1/models',
  cohere: 'https://api.cohere.com/v1/models',
  perplexity: '',
  moonshot: 'https://api.moonshot.ai/v1/models',
  groq: 'https://api.groq.com/openai/v1/models',
  bedrock: '',
  ollama: '',
  replicate: 'https://api.replicate.com/v1/models',
  llama: '',
  meshapi: '',
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? value as Record<string, unknown> : null
}

function positiveInteger(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= MAX_DATABASE_INT ? value : undefined
}

function pricePerTokenToPerMillion(value: unknown): string | undefined {
  const price = typeof value === 'number' && Number.isFinite(value) ? value : typeof value === 'string' ? Number(value) : NaN
  const perMillion = price * 1_000_000
  if (!Number.isFinite(perMillion) || perMillion < 0 || perMillion > MAX_MODEL_PRICE) return undefined
  return perMillion.toFixed(6).replace(/0+$/, '').replace(/\.$/, '') || '0'
}

function directPricePerMTok(value: unknown): string | undefined {
  if (typeof value !== 'string' || !/^(?:0|[1-9]\d{0,7})(?:\.\d{1,6})?$/.test(value)) return undefined
  return Number(value) <= MAX_MODEL_PRICE ? value : undefined
}

function catalogueText(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.trim()) return undefined
  return value.slice(0, MAX_CATALOGUE_TEXT_LENGTH)
}

function metadata(value: Record<string, unknown>, provider: TextProviderKey): Partial<ListedModel> {
  if (provider === 'freellmapi') return { contextWindow: positiveInteger(value.context_window), maxOutputTokens: 8192, capabilities: { text: true, streaming: true } }
  if (provider === 'groq') {
    return {
      ...(positiveInteger(value.context_window) ? { contextWindow: positiveInteger(value.context_window) } : {}),
      ...(positiveInteger(value.max_completion_tokens) ? { maxOutputTokens: positiveInteger(value.max_completion_tokens) } : {}),
      capabilities: { streaming: true, ...(typeof value.owned_by === 'string' ? { providerOwnedBy: value.owned_by } : {}) },
    }
  }
  if (provider === 'moonshot') {
    return {
      ...(positiveInteger(value.context_length) ? { contextWindow: positiveInteger(value.context_length) } : {}),
      capabilities: {
        streaming: true,
        imageInput: value.supports_image_in === true,
        videoInput: value.supports_video_in === true,
        reasoning: value.supports_reasoning === true,
      },
    }
  }
  if (provider === 'cohere') {
    const endpoints = Array.isArray(value.endpoints) ? value.endpoints : []
    const features = Array.isArray(value.features) ? value.features.filter((item): item is string => typeof item === 'string') : []
    return {
      ...(positiveInteger(value.context_length) ? { contextWindow: positiveInteger(value.context_length) } : {}),
      capabilities: {
        streaming: true,
        toolCalling: features.includes('tools'),
        imageInput: features.includes('vision'),
        chatCompletion: endpoints.includes('chat'),
        features,
      },
    }
  }
  if (provider === 'mistral') {
    const capabilities = asRecord(value.capabilities)
    if (!capabilities) return {}
    return {
      ...(positiveInteger(value.max_context_length) ? { contextWindow: positiveInteger(value.max_context_length) } : {}),
      capabilities: {
        streaming: true,
        toolCalling: capabilities.function_calling === true,
        imageInput: capabilities.vision === true,
        chatCompletion: capabilities.completion_chat === true,
      },
    }
  }
  if (provider === 'openrouter') {
    if (!('architecture' in value || 'context_length' in value || 'top_provider' in value || 'pricing' in value || 'supported_parameters' in value || 'description' in value)) return {}
    const pricing = asRecord(value.pricing)
    const architecture = asRecord(value.architecture)
    const topProvider = asRecord(value.top_provider)
    const supported = Array.isArray(value.supported_parameters)
      ? value.supported_parameters.filter((item): item is string => typeof item === 'string')
      : []
    const inputModalities = Array.isArray(architecture?.input_modalities)
      ? architecture.input_modalities.filter((item): item is string => typeof item === 'string')
      : []
    const outputModalities = Array.isArray(architecture?.output_modalities)
      ? architecture.output_modalities.filter((item): item is string => typeof item === 'string')
      : []
    return {
      ...(catalogueText(value.description) ? { description: catalogueText(value.description) } : {}),
      ...(positiveInteger(value.context_length) ? { contextWindow: positiveInteger(value.context_length) } : {}),
      ...(positiveInteger(topProvider?.max_completion_tokens) ? { maxOutputTokens: positiveInteger(topProvider?.max_completion_tokens) } : {}),
      ...(pricing?.prompt !== undefined ? { inputPricePerMTok: pricePerTokenToPerMillion(pricing.prompt) } : {}),
      ...(pricing?.completion !== undefined ? { outputPricePerMTok: pricePerTokenToPerMillion(pricing.completion) } : {}),
      capabilities: {
        streaming: true,
        toolCalling: supported.some((item) => item === 'tools' || item === 'tool_choice'),
        modalities: { input: inputModalities, output: outputModalities },
        supportedParameters: supported,
      },
    }
  }
  if (provider === 'meshapi') {
    // MeshAPI models have a different structure
    if (!('id' in value || 'name' in value || 'context_length' in value || 'pricing' in value || 'is_free' in value)) return {}
    const pricing = asRecord(value.pricing)
    const inputModalities = Array.isArray(value.input_modalities)
      ? value.input_modalities.filter((item): item is string => typeof item === 'string')
      : []
    const outputModalities = Array.isArray(value.output_modalities)
      ? value.output_modalities.filter((item): item is string => typeof item === 'string')
      : []
    const capabilities: Record<string, unknown> = {
      streaming: value.supports_completions_api === true,
      toolCalling: value.supports_tools === true,
      structuredOutput: value.supports_structured_output === true,
      reasoning: value.supports_thinking === true,
      modalities: { input: inputModalities, output: outputModalities },
    }
    // Add image/audio/video capabilities based on modalities
    if (inputModalities.includes('image') || outputModalities.includes('image')) {
      capabilities.imageInput = true
      capabilities.imageOutput = true
    }
    if (inputModalities.includes('audio') || outputModalities.includes('audio')) {
      capabilities.audioInput = true
      capabilities.audioOutput = true
    }
    if (outputModalities.includes('video')) {
      capabilities.videoGeneration = true
    }
    if (value.supports_embeddings === true) {
      capabilities.embeddings = true
    }
    if (value.supports_realtime === true) {
      capabilities.realtime = true
    }
    if (value.supports_batching === true) {
      capabilities.batching = true
    }
    return {
      ...(catalogueText(value.description) ? { description: catalogueText(value.description) } : {}),
      ...(positiveInteger(value.context_length) ? { contextWindow: positiveInteger(value.context_length) } : {}),
      ...(positiveInteger(value.standard_context_threshold) ? { maxOutputTokens: positiveInteger(value.standard_context_threshold) } : {}),
      ...(pricing?.prompt_usd_per_1m !== undefined ? { inputPricePerMTok: directPricePerMTok(pricing.prompt_usd_per_1m) } : {}),
      ...(pricing?.completion_usd_per_1m !== undefined ? { outputPricePerMTok: directPricePerMTok(pricing.completion_usd_per_1m) } : {}),
      capabilities,
    }
  }
  if (provider === 'alibaba') {
    if (!('model_info' in value || 'inference_metadata' in value || 'features' in value || 'capabilities' in value || 'prices' in value || 'description' in value)) return {}
    const modelInfo = asRecord(value.model_info)
    const inference = asRecord(value.inference_metadata)
    const requestModalities = Array.isArray(inference?.request_modality)
      ? inference.request_modality.filter((item): item is string => typeof item === 'string')
      : []
    const responseModalities = Array.isArray(inference?.response_modality)
      ? inference.response_modality.filter((item): item is string => typeof item === 'string')
      : []
    const features = Array.isArray(value.features)
      ? value.features.filter((item): item is string => typeof item === 'string')
      : []
    const prices = Array.isArray(value.prices) ? value.prices : []
    let inputPricePerMTok: string | undefined
    let outputPricePerMTok: string | undefined
    for (const tier of prices) {
      const tierRecord = asRecord(tier)
      if (!Array.isArray(tierRecord?.prices)) continue
      for (const item of tierRecord.prices) {
        const price = asRecord(item)
        if (price?.price_unit !== 'per million tokens') continue
        const safePrice = directPricePerMTok(price.price)
        if (safePrice === undefined) continue
        if (price.type === 'input_token') inputPricePerMTok = safePrice
        if (price.type === 'output_token') outputPricePerMTok = safePrice
      }
    }
    return {
      ...(catalogueText(value.description) ? { description: catalogueText(value.description) } : {}),
      ...(positiveInteger(modelInfo?.context_window) ? { contextWindow: positiveInteger(modelInfo?.context_window) } : {}),
      ...(positiveInteger(modelInfo?.max_output_tokens) ? { maxOutputTokens: positiveInteger(modelInfo?.max_output_tokens) } : {}),
      ...(inputPricePerMTok !== undefined ? { inputPricePerMTok } : {}),
      ...(outputPricePerMTok !== undefined ? { outputPricePerMTok } : {}),
      capabilities: {
        streaming: true,
        toolCalling: features.includes('function-calling'),
        structuredOutput: features.includes('structured-outputs'),
        reasoning: Array.isArray(value.capabilities) && value.capabilities.includes('Reasoning'),
        modalities: { input: requestModalities, output: responseModalities },
        providerFeatures: features,
      },
    }
  }
  return {}
}

function modelList(payload: unknown, provider: TextProviderKey): ListedModel[] {
  const data = asRecord(payload)
  const output = provider === 'alibaba' && asRecord(data?.output) ? asRecord(data?.output) : null
  const rows = provider === 'mistral' && Array.isArray(payload)
    ? payload
    : provider === 'cohere' ? data?.models
    : provider === 'alibaba' ? output?.models : provider === 'meshapi' ? data?.data : provider === 'gemini' || provider === 'xai' ? data?.models : data?.data
  if (!Array.isArray(rows)) return []
  return rows.flatMap((row): ListedModel[] => {
    const value = asRecord(row)
    if (!value) return []
    if (provider === 'freellmapi' && (!['qwen3.5-397b', 'qwen3.5-9b', 'qwen3.5-4b'].includes(value.id as string) || value.available !== true)) return []
    if (provider === 'groq' && value.active === false) return []
    if (provider === 'cohere' && (value.is_deprecated === true || !Array.isArray(value.endpoints) || !value.endpoints.includes('chat'))) return []
    if (provider === 'mistral' && (asRecord(value.capabilities)?.completion_chat === false || value.archived === true)) return []
    const rawId = provider === 'cohere' ? value.name : provider === 'gemini' ? value?.name : provider === 'alibaba' ? value?.model : value?.id
    if (typeof rawId !== 'string' || !/^[A-Za-z0-9._:/-]{1,128}$/.test(rawId.trim())) return []
    const normalizedId = rawId.trim()
    const id = provider === 'gemini' ? normalizedId.replace(/^models\//, '') : normalizedId
    const rawName = provider === 'gemini' ? value?.displayName : value?.name
    const description = catalogueText(value.description)
    return [{
      id,
      displayName: catalogueText(rawName)?.slice(0, 128) ?? id,
      ...(description ? { description } : {}),
      ...metadata(value, provider),
    }]
  })
}

function pageRequestUrl(provider: TextProviderKey, cursor?: string): string {
  if (provider === 'alibaba') {
    const base = new URL(getDashScopeBaseUrl())
    base.pathname = '/api/v1/models'
    base.searchParams.set('capabilities', 'TG')
    base.searchParams.set('page_size', String(PAGE_SIZE))
    base.searchParams.set('page_no', String(cursor ?? '1'))
    base.searchParams.set('language', 'en-US')
    return base.toString()
  }
  const url = new URL(endpoints[provider])
  if (provider === 'cohere') {
    url.searchParams.set('endpoint', 'chat')
    url.searchParams.set('page_size', String(PAGE_SIZE))
  }
  if (provider === 'openai') url.searchParams.set('limit', String(PAGE_SIZE))
  if (provider === 'anthropic') url.searchParams.set('limit', String(PAGE_SIZE))
  if (provider === 'gemini') url.searchParams.set('pageSize', String(PAGE_SIZE))
  if (cursor) {
    if (provider === 'gemini') url.searchParams.set('pageToken', cursor)
    else if (provider === 'cohere') url.searchParams.set('page_token', cursor)
    else if (provider === 'anthropic') url.searchParams.set('after_id', cursor)
    else url.searchParams.set('after', cursor)
  }
  return url.toString()
}

function nextCursor(payload: unknown, provider: TextProviderKey): string | undefined {
  const data = asRecord(payload)
  if (provider === 'alibaba') {
    const output = asRecord(data?.output)
    if (!output) return undefined
    const page = typeof output.page_no === 'number' ? output.page_no : 1
    const pageSize = typeof output.page_size === 'number' ? output.page_size : PAGE_SIZE
    const total = typeof output.total === 'number' ? output.total : 0
    return page * pageSize < total ? String(page + 1) : undefined
  }
  if (!data) return undefined
  if (provider === 'gemini') return typeof data.nextPageToken === 'string' && data.nextPageToken ? data.nextPageToken : undefined
  if (provider === 'cohere') return typeof data.next_page_token === 'string' && data.next_page_token ? data.next_page_token : undefined
  if (data.has_more !== true || typeof data.last_id !== 'string' || !data.last_id) return undefined
  return data.last_id
}

export async function listProviderModels(provider: TextProviderKey, signal?: AbortSignal, credential?: string | null) {
  if (provider === 'ollama') throw new Error('PROVIDER_MODEL_DISCOVERY_UNSUPPORTED')
  if (provider === 'bedrock') return listBedrockModels(signal)
  if (provider === 'perplexity') throw new Error('PROVIDER_MODEL_DISCOVERY_UNSUPPORTED')
  if (provider === 'replicate') {
    // Replicate doesn't have a simple models list endpoint that works the same way
    // We'll return a static list of known video models
    return {
      models: [
        {
          id: 'lightricks/ltx-2.5-fast',
          displayName: 'LTX-2.5 Fast',
          description: 'Fast video generation model from Lightricks',
          capabilities: { videoGeneration: true, streaming: false }
        }
      ],
      truncated: false
    }
  }
  if (provider === 'meshapi') {
    const apiKey = credential ?? process.env.MESHAPI_API_KEY?.trim()
    if (!apiKey) throw new Error('PROVIDER_NOT_CONFIGURED')
    const client = new MeshAPI({ baseUrl: 'https://api.meshapi.ai', token: apiKey, timeoutMs: 30_000 })
    try {
      // Fetch all models using the SDK
      const allModels = await client.models.list({}, { signal })
      const freeModels = await client.models.free({ signal })
      const paidModels = await client.models.paid({ signal })
      
      // Create sets for quick lookup
      const freeIds = new Set(freeModels.map(m => m.id))
      const paidIds = new Set(paidModels.map(m => m.id))
      
      const models: ListedModel[] = allModels.map(model => {
        const isFree = freeIds.has(model.id)
        const isPaid = paidIds.has(model.id) || !isFree

        return {
          id: model.id,
          displayName: model.name,
          description: model.description ?? undefined,
          contextWindow: model.context_length ?? model.context_window ?? undefined,
          maxOutputTokens: model.standard_context_threshold ?? undefined,
          inputPricePerMTok: model.pricing?.prompt_usd_per_1m ?? undefined,
          outputPricePerMTok: model.pricing?.completion_usd_per_1m ?? undefined,
          capabilities: {
            streaming: model.supports_completions_api === true,
            toolCalling: model.supports_tools === true,
            structuredOutput: model.supports_structured_output === true,
            reasoning: model.supports_thinking === true,
            embeddings: model.supports_embeddings === true,
            realtime: model.supports_realtime === true,
            batching: model.supports_batching === true,
            videoGeneration: model.supports_video_generation === true,
            imageGeneration: model.supports_image_edit || model.supports_image_inpaint || model.supports_image_outpaint || model.supports_image_mix || model.supports_image_reframe || model.supports_image_upscale || model.supports_image_remove_background || model.supports_image_reference,
            isFree,
            isPaid,
            brand: model.brand ?? model.provider ?? undefined,
            inputModalities: model.input_modalities,
            outputModalities: model.output_modalities,
            modelType: model.model_type,
          },
        }
      })
      return { models, truncated: false }
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`MESHAPI_MODEL_LIST_FAILED: ${error.message}`)
      }
      throw new Error('MESHAPI_MODEL_LIST_FAILED')
    }
  }
  const keyName = { freellmapi: 'FREELLMAPI_API_KEY', openai: 'OPENAI_API_KEY', anthropic: 'ANTHROPIC_API_KEY', gemini: 'GEMINI_API_KEY', xai: 'XAI_API_KEY', deepseek: 'DEEPSEEK_API_KEY', alibaba: 'DASHSCOPE_API_KEY', openrouter: 'OPENROUTER_API_KEY', mistral: 'MISTRAL_API_KEY', cohere: 'COHERE_API_KEY', moonshot: 'MOONSHOT_API_KEY', groq: 'GROQ_API_KEY', bedrock: 'AWS_REGION', replicate: 'REPLICATE_API_KEY', llama: 'LLAMA_ENABLED' }[provider]
  const apiKey = credential ?? process.env[keyName]?.trim()
  if (!apiKey) throw new Error('PROVIDER_NOT_CONFIGURED')
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 12_000)
  const abort = () => controller.abort()
  signal?.addEventListener('abort', abort, { once: true })
  try {
    const headers: Record<string, string> = { accept: 'application/json' }
    if (provider === 'openai' || provider === 'freellmapi') headers.authorization = `Bearer ${apiKey}`
    if (provider === 'xai') headers.authorization = `Bearer ${apiKey}`
    if (provider === 'deepseek') headers.authorization = `Bearer ${apiKey}`
    if (provider === 'alibaba') headers.authorization = `Bearer ${apiKey}`
    if (provider === 'openrouter') headers.authorization = `Bearer ${apiKey}`
    if (provider === 'mistral') headers.authorization = `Bearer ${apiKey}`
    if (provider === 'cohere') headers.authorization = `Bearer ${apiKey}`
    if (provider === 'moonshot' || provider === 'groq') headers.authorization = `Bearer ${apiKey}`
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
