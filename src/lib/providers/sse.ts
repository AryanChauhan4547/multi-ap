import type { ProviderStreamEvent, ProviderUsage, TextProviderKey } from '@/lib/providers/types'
import { normalizeProviderUsdCost } from '../provider-cost.ts'
import { appendBoundedOutput, MAX_PROVIDER_OUTPUT_BYTES } from './output-limit.ts'

const MAX_SSE_FRAME_CHARS = 1_000_000

function appendProviderOutput(current: string, currentBytes: number, chunk: string) {
  const next = appendBoundedOutput(current, currentBytes, chunk, MAX_PROVIDER_OUTPUT_BYTES)
  if (!next) throw new Error('PROVIDER_OUTPUT_LIMIT_EXCEEDED')
  return next
}

export async function consumeProviderEventStream(
  providerKey: TextProviderKey,
  response: Response,
  onEvent: (event: ProviderStreamEvent) => void,
  expectedModelId?: string,
): Promise<{ text: string; usage?: ProviderUsage }> {
  if (providerKey === 'openai') return consumeOpenAIEventStream(response, onEvent)
  if (providerKey === 'anthropic') return consumeAnthropicEventStream(response, onEvent)
  if (providerKey === 'gemini') return consumeGeminiEventStream(response, onEvent)
  if (providerKey === 'xai' || providerKey === 'deepseek' || providerKey === 'alibaba') return consumeOpenAIEventStream(response, onEvent, providerKey)
  if (providerKey === 'meshapi') return consumeMeshAPIEventStream(response, onEvent)
  if (providerKey === 'freellmapi' || providerKey === 'openrouter' || providerKey === 'mistral' || providerKey === 'moonshot' || providerKey === 'groq' || providerKey === 'bedrock' || providerKey === 'ollama') return consumeChatCompletionEventStream(providerKey, response, onEvent, expectedModelId)
  if (providerKey === 'cohere') return consumeCohereEventStream(response, onEvent)
  if (providerKey === 'perplexity') return consumePerplexityAgentEventStream(response, onEvent)
  throw new Error('PROVIDER_NOT_IMPLEMENTED')
}

async function consumePerplexityAgentEventStream(
  response: Response,
  onEvent: (event: ProviderStreamEvent) => void,
): Promise<{ text: string; usage?: ProviderUsage }> {
  if (!response.body) throw new Error('PERPLEXITY_STREAM_EMPTY')
  let output = ''
  let outputBytes = 0
  let usage: ProviderUsage | undefined
  let completed = false
  let failureCode = ''

  await readSseFrames(response, (eventName, payload) => {
    if (!isRecord(payload)) return
    const event = typeof payload.type === 'string' ? payload.type : eventName
    if (event === 'response.output_text.delta' && typeof payload.delta === 'string') {
      const next = appendProviderOutput(output, outputBytes, payload.delta)
      output = next.text
      outputBytes = next.bytes
      onEvent({ type: 'delta', text: payload.delta })
      return
    }
    if (event === 'response.completed') {
      completed = true
      const responseObject = isRecord(payload.response) ? payload.response : payload
      const rawUsage = isRecord(responseObject.usage) ? responseObject.usage : null
      if (rawUsage) {
        const rawCost = isRecord(rawUsage.cost) ? rawUsage.cost.total_cost : undefined
        usage = makeUsage(
          safeCount(rawUsage.input_tokens),
          safeCount(rawUsage.output_tokens),
          safeCount(isRecord(rawUsage.input_tokens_details) ? rawUsage.input_tokens_details.cached_tokens : undefined),
          safeCount(isRecord(rawUsage.output_tokens_details) ? rawUsage.output_tokens_details.reasoning_tokens : undefined),
        )
        const cost = normalizeProviderUsdCost(rawCost)
        if (usage && cost !== null) usage.providerCostUsd = cost
      }
      onEvent({ type: 'completed', usage })
      return
    }
    if (event === 'response.failed' || event === 'error') {
      const error = isRecord(payload.error) ? payload.error : payload
      failureCode = providerErrorCode('perplexity', error)
      onEvent({ type: 'error', code: failureCode })
    } else if (event === 'response.incomplete') {
      failureCode = 'PERPLEXITY_RESPONSE_INCOMPLETE'
      onEvent({ type: 'error', code: failureCode })
    }
  })

  if (failureCode) throw new Error(failureCode)
  if (!completed) throw new Error('PERPLEXITY_STREAM_INCOMPLETE')
  return { text: output, usage }
}

async function consumeCohereEventStream(
  response: Response,
  onEvent: (event: ProviderStreamEvent) => void,
): Promise<{ text: string; usage?: ProviderUsage }> {
  if (!response.body) throw new Error('COHERE_STREAM_EMPTY')
  let output = ''
  let outputBytes = 0
  let usage: ProviderUsage | undefined
  let completed = false
  let failureCode = ''

  await readSseFrames(response, (eventName, payload) => {
    if (!isRecord(payload)) return
    const kind = typeof payload.type === 'string' ? payload.type : eventName
    if (kind === 'content-delta') {
      const delta = isRecord(payload.delta) ? payload.delta : null
      const message = delta && isRecord(delta.message) ? delta.message : null
      const content = message && isRecord(message.content) ? message.content : null
      if (typeof content?.text === 'string') {
        const next = appendProviderOutput(output, outputBytes, content.text)
        output = next.text
        outputBytes = next.bytes
        onEvent({ type: 'delta', text: content.text })
      }
      return
    }
    if (kind === 'message-end') {
      completed = true
      const delta = isRecord(payload.delta) ? payload.delta : null
      const finishReason = typeof delta?.finish_reason === 'string' ? delta.finish_reason.toUpperCase() : ''
      if (finishReason === 'MAX_TOKENS') failureCode = 'COHERE_RESPONSE_INCOMPLETE_MAX_TOKENS'
      else if (finishReason === 'ERROR' || finishReason === 'TIMEOUT') failureCode = `COHERE_RESPONSE_${finishReason}`
      const rawUsage = delta && isRecord(delta.usage) ? delta.usage : isRecord(payload.usage) ? payload.usage : null
      const tokens = rawUsage && isRecord(rawUsage.tokens) ? rawUsage.tokens : null
      const billed = rawUsage && isRecord(rawUsage.billed_units) ? rawUsage.billed_units : null
      usage = makeUsage(
        safeCount(tokens?.input_tokens) ?? safeCount(billed?.input_tokens),
        safeCount(tokens?.output_tokens) ?? safeCount(billed?.output_tokens),
      )
      onEvent({ type: 'completed', usage })
      return
    }
    if (kind === 'error') {
      const error = isRecord(payload.error) ? payload.error : payload
      failureCode = providerErrorCode('cohere', error)
      onEvent({ type: 'error', code: failureCode })
    }
  })

  if (failureCode) throw new Error(failureCode)
  if (!completed) throw new Error('COHERE_STREAM_INCOMPLETE')
  return { text: output, usage }
}

export async function consumeChatCompletionEventStream(
  providerKey: 'freellmapi' | 'openrouter' | 'mistral' | 'moonshot' | 'groq' | 'bedrock' | 'ollama',
  response: Response,
  onEvent: (event: ProviderStreamEvent) => void,
  expectedModelId = 'qwen3.5-397b',
): Promise<{ text: string; usage?: ProviderUsage }> {
  if (!response.body) throw new Error(`${providerKey.toUpperCase()}_STREAM_EMPTY`)
  let output = ''
  let outputBytes = 0
  let usage: ProviderUsage | undefined
  let completed = false
  let failureCode = ''

  await readSseFrames(response, (_eventName, payload) => {
    if (!isRecord(payload)) return
    const allowedNames = ['qwen3.5-397b', 'Qwen3.5-397B-A17B']
    if (providerKey === 'freellmapi' && typeof payload.model === 'string' && !allowedNames.includes(payload.model)) throw new Error('FREELLMAPI_UNEXPECTED_MODEL')
    if (isRecord(payload.error)) {
      failureCode = providerErrorCode(providerKey, payload.error)
      return
    }
    if (isRecord(payload.usage) && !(providerKey === 'freellmapi' && payload.usage.estimated === true)) usage = usageFromOpenRouter(payload.usage)
    if (Array.isArray(payload.choices)) {
      for (const choice of payload.choices) {
        if (!isRecord(choice)) continue
        const delta = isRecord(choice.delta) ? choice.delta : null
        // Handle both content and reasoning (for models like Gemma that output reasoning first)
        const contentText = typeof delta?.content === 'string' ? delta.content : ''
        const reasoningText = typeof delta?.reasoning === 'string' ? delta.reasoning : ''
        const textToEmit = contentText || reasoningText
        if (textToEmit) {
          const next = appendProviderOutput(output, outputBytes, textToEmit)
          output = next.text
          outputBytes = next.bytes
          onEvent({ type: 'delta', text: textToEmit })
        }
        if (typeof choice.finish_reason === 'string' && choice.finish_reason.length > 0) {
          completed = true
          if (choice.finish_reason === 'length' || choice.finish_reason === 'max_tokens') failureCode = `${providerKey.toUpperCase()}_RESPONSE_INCOMPLETE_MAX_TOKENS`
        }
      }
    }
  })

  onEvent({ type: 'completed', usage })
  if (failureCode) {
    onEvent({ type: 'error', code: failureCode })
    throw new Error(failureCode)
  }
  if (!completed) throw new Error(`${providerKey.toUpperCase()}_STREAM_INCOMPLETE`)
  return { text: output, usage }
}

export async function consumeOpenAIEventStream(
  response: Response,
  onEvent: (event: ProviderStreamEvent) => void,
  providerKey: 'openai' | 'xai' | 'deepseek' | 'alibaba' = 'openai',
): Promise<{ text: string; usage?: ProviderUsage }> {
  if (!response.body) throw new Error('OPENAI_STREAM_EMPTY')
  let output = ''
  let outputBytes = 0
  let usage: ProviderUsage | undefined
  let completed = false
  let failureCode = ''

  await readSseFrames(response, (eventName, payload) => {
    if (!isRecord(payload)) return
    const kind = typeof payload.type === 'string' ? payload.type : eventName
    if (kind === 'response.output_text.delta' && typeof payload.delta === 'string') {
      const next = appendProviderOutput(output, outputBytes, payload.delta)
      output = next.text
      outputBytes = next.bytes
      onEvent({ type: 'delta', text: payload.delta })
      return
    }
    if (kind === 'response.completed' || kind === 'response.incomplete' || kind === 'response.failed') {
      completed = true
      const responsePayload = isRecord(payload.response) ? payload.response : null
      const rawUsage = responsePayload && isRecord(responsePayload.usage) ? responsePayload.usage : null
      usage = rawUsage ? usageFromOpenAI(rawUsage) : undefined
      onEvent({ type: 'completed', usage })
      if (kind === 'response.incomplete') {
        const details = responsePayload && isRecord(responsePayload.incomplete_details) ? responsePayload.incomplete_details : null
        const reason = details && typeof details.reason === 'string' ? `_${details.reason.toUpperCase().replace(/[^A-Z0-9_]/g, '_').slice(0, 40)}` : ''
        failureCode = `${providerKey.toUpperCase()}_RESPONSE_INCOMPLETE${reason}`
      } else if (kind === 'response.failed') {
        const error = isRecord(payload.error)
          ? payload.error
          : responsePayload && isRecord(responsePayload.error) ? responsePayload.error : payload
        failureCode = providerErrorCode(providerKey, error)
        onEvent({ type: 'error', code: failureCode })
      }
      return
    }
    if (kind === 'error') {
      const error = isRecord(payload.error) ? payload.error : payload
      failureCode = providerErrorCode(providerKey, error)
      onEvent({ type: 'error', code: failureCode })
    }
  })

  if (failureCode) throw new Error(failureCode)
  if (!completed) throw new Error('OPENAI_STREAM_INCOMPLETE')
  return { text: output, usage }
}

async function consumeAnthropicEventStream(
  response: Response,
  onEvent: (event: ProviderStreamEvent) => void,
): Promise<{ text: string; usage?: ProviderUsage }> {
  if (!response.body) throw new Error('ANTHROPIC_STREAM_EMPTY')
  let output = ''
  let outputBytes = 0
  let inputTokens: number | undefined
  let outputTokens: number | undefined
  let cachedInputTokens: number | undefined
  let completed = false
  let failureCode = ''

  await readSseFrames(response, (eventName, payload) => {
    if (!isRecord(payload)) return
    const kind = typeof payload.type === 'string' ? payload.type : eventName
    if (kind === 'message_start' && isRecord(payload.message) && isRecord(payload.message.usage)) {
      const rawUsage = payload.message.usage
      inputTokens = safeCount(rawUsage.input_tokens)
      outputTokens = safeCount(rawUsage.output_tokens)
      cachedInputTokens = safeCount(rawUsage.cache_read_input_tokens)
      return
    }
    if (kind === 'content_block_delta' && isRecord(payload.delta)) {
      const delta = payload.delta
      if (delta.type === 'text_delta' && typeof delta.text === 'string') {
        const next = appendProviderOutput(output, outputBytes, delta.text)
        output = next.text
        outputBytes = next.bytes
        onEvent({ type: 'delta', text: delta.text })
      }
      return
    }
    if (kind === 'message_delta') {
      if (isRecord(payload.delta) && payload.delta.stop_reason === 'max_tokens') failureCode = 'ANTHROPIC_RESPONSE_INCOMPLETE_MAX_TOKENS'
      if (isRecord(payload.usage)) {
        const rawUsage = payload.usage
        outputTokens = safeCount(rawUsage.output_tokens) ?? outputTokens
        inputTokens = safeCount(rawUsage.input_tokens) ?? inputTokens
        cachedInputTokens = safeCount(rawUsage.cache_read_input_tokens) ?? cachedInputTokens
      }
      return
    }
    if (kind === 'message_stop') {
      completed = true
      onEvent({ type: 'completed', usage: makeUsage(inputTokens, outputTokens, cachedInputTokens) })
      return
    }
    if (kind === 'error') {
      const error = isRecord(payload.error) ? payload.error : payload
      failureCode = providerErrorCode('anthropic', error)
      onEvent({ type: 'error', code: failureCode })
    }
  })

  if (failureCode) throw new Error(failureCode)
  if (!completed) throw new Error('ANTHROPIC_STREAM_INCOMPLETE')
  return { text: output, usage: makeUsage(inputTokens, outputTokens, cachedInputTokens) }
}

async function consumeGeminiEventStream(
  response: Response,
  onEvent: (event: ProviderStreamEvent) => void,
): Promise<{ text: string; usage?: ProviderUsage }> {
  if (!response.body) throw new Error('GEMINI_STREAM_EMPTY')
  let output = ''
  let outputBytes = 0
  let usage: ProviderUsage | undefined
  let completed = false
  let failureCode = ''

  await readSseFrames(response, (_eventName, payload) => {
    if (!isRecord(payload)) return
    if (isRecord(payload.error)) {
      failureCode = providerErrorCode('gemini', payload.error)
      onEvent({ type: 'error', code: failureCode })
      return
    }
    const candidates = Array.isArray(payload.candidates) ? payload.candidates : []
    for (const candidate of candidates) {
      if (!isRecord(candidate)) continue
      const content = isRecord(candidate.content) ? candidate.content : null
      const parts = content && Array.isArray(content.parts) ? content.parts : []
      for (const part of parts) {
        if (!isRecord(part) || typeof part.text !== 'string' || part.thought === true) continue
        const next = appendProviderOutput(output, outputBytes, part.text)
        output = next.text
        outputBytes = next.bytes
        onEvent({ type: 'delta', text: part.text })
      }
      if (typeof candidate.finishReason === 'string' && candidate.finishReason.length > 0) {
        completed = true
        if (candidate.finishReason === 'MAX_TOKENS') failureCode = 'GEMINI_RESPONSE_INCOMPLETE_MAX_TOKENS'
      }
    }
    if (isRecord(payload.usageMetadata)) {
      const raw = payload.usageMetadata
      usage = makeUsage(
        safeCount(raw.promptTokenCount),
        safeCount(raw.candidatesTokenCount),
        safeCount(raw.cachedContentTokenCount),
        safeCount(raw.thoughtsTokenCount),
      )
    }
  })

  // Deliver final usage even for a truncated response so callers can settle the actual charge.
  if (completed) onEvent({ type: 'completed', usage })
  if (failureCode) throw new Error(failureCode)
  if (!completed) throw new Error('GEMINI_STREAM_INCOMPLETE')
  return { text: output, usage }
}

async function readSseFrames(
  response: Response,
  processFrame: (eventName: string, payload: unknown) => void,
): Promise<void> {
  if (!response.body) throw new Error('PROVIDER_STREAM_EMPTY')
  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let buffer = ''

  const consumeFrame = (frame: string) => {
    if (frame.length > MAX_SSE_FRAME_CHARS) throw new Error('PROVIDER_STREAM_FRAME_TOO_LARGE')
    let eventName = ''
    const dataLines: string[] = []
    for (const line of frame.split('\n')) {
      if (line.startsWith('event:')) eventName = line.slice(6).trim()
      else if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart())
    }
    if (!dataLines.length) return
    const data = dataLines.join('\n')
    if (data === '[DONE]') return
    let payload: unknown
    try {
      payload = JSON.parse(data)
    } catch {
      throw new Error('PROVIDER_STREAM_INVALID_JSON')
    }
    processFrame(eventName, payload)
  }

  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      buffer = buffer.replace(/\r\n/g, '\n')
      let boundary = buffer.indexOf('\n\n')
      while (boundary >= 0) {
        consumeFrame(buffer.slice(0, boundary))
        buffer = buffer.slice(boundary + 2)
        boundary = buffer.indexOf('\n\n')
      }
      if (buffer.length > MAX_SSE_FRAME_CHARS) throw new Error('PROVIDER_STREAM_FRAME_TOO_LARGE')
    }
    buffer += decoder.decode()
    if (buffer.trim()) consumeFrame(buffer)
  } catch (error) {
    await reader.cancel(error).catch(() => undefined)
    throw error
  } finally {
    reader.releaseLock()
  }
}

function usageFromOpenAI(raw: Record<string, unknown>): ProviderUsage | undefined {
  const input = safeCount(raw.input_tokens)
  const output = safeCount(raw.output_tokens)
  const usage = makeUsage(
    input,
    output,
    isRecord(raw.input_tokens_details) ? safeCount(raw.input_tokens_details.cached_tokens) : undefined,
    isRecord(raw.output_tokens_details) ? safeCount(raw.output_tokens_details.reasoning_tokens) : undefined,
  )
  const ticks = safeCount(raw.cost_in_usd_ticks)
  if (usage && ticks !== undefined) usage.providerCostUsd = usdFromTicks(ticks)
  return usage
}

function usageFromOpenRouter(raw: Record<string, unknown>): ProviderUsage | undefined {
  const input = safeCount(raw.prompt_tokens)
  const output = safeCount(raw.completion_tokens)
  const usage = makeUsage(
    input,
    output,
    isRecord(raw.prompt_tokens_details) ? safeCount(raw.prompt_tokens_details.cached_tokens) : undefined,
    isRecord(raw.completion_tokens_details) ? safeCount(raw.completion_tokens_details.reasoning_tokens) : undefined,
  )
  const cost = normalizeProviderUsdCost(raw.cost)
  if (usage && cost !== null) usage.providerCostUsd = cost
  return usage
}

function usdFromTicks(ticks: number): string {
  const whole = Math.floor(ticks / 10_000_000_000)
  const fraction = String(ticks % 10_000_000_000).padStart(10, '0').replace(/0+$/, '')
  return fraction ? `${whole}.${fraction}` : String(whole)
}

function makeUsage(
  inputTokens: number | undefined,
  outputTokens: number | undefined,
  cachedInputTokens?: number,
  reasoningTokens?: number,
): ProviderUsage | undefined {
  if (inputTokens === undefined || outputTokens === undefined) return undefined
  return {
    inputTokens,
    outputTokens,
    ...(cachedInputTokens === undefined || cachedInputTokens > inputTokens ? {} : { cachedInputTokens }),
    ...(reasoningTokens === undefined || reasoningTokens > outputTokens ? {} : { reasoningTokens }),
  }
}

function safeCount(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined
}

async function consumeMeshAPIEventStream(
  response: Response,
  onEvent: (event: ProviderStreamEvent) => void,
): Promise<{ text: string; usage?: ProviderUsage }> {
  if (!response.body) throw new Error('MESHAPI_STREAM_EMPTY')
  let output = ''
  let outputBytes = 0
  let usage: ProviderUsage | undefined
  let completed = false
  let failureCode = ''

  await readSseFrames(response, (_eventName, payload) => {
    if (!isRecord(payload)) return
    // Handle error events
    if (isRecord(payload.error)) {
      failureCode = providerErrorCode('meshapi', payload.error)
      onEvent({ type: 'error', code: failureCode })
      return
    }
    // Handle standard chat completion chunks
    if (Array.isArray(payload.choices)) {
      for (const choice of payload.choices) {
        if (!isRecord(choice)) continue
        const delta = isRecord(choice.delta) ? choice.delta : null
        if (typeof delta?.content === 'string') {
          const next = appendProviderOutput(output, outputBytes, delta.content)
          output = next.text
          outputBytes = next.bytes
          onEvent({ type: 'delta', text: delta.content })
        }
        if (typeof choice.finish_reason === 'string' && choice.finish_reason.length > 0) {
          completed = true
          if (choice.finish_reason === 'length' || choice.finish_reason === 'max_tokens') {
            failureCode = 'MESHAPI_RESPONSE_INCOMPLETE_MAX_TOKENS'
          }
        }
      }
    }
    // Handle usage info
    if (isRecord(payload.usage)) {
      usage = makeUsage(
        safeCount(payload.usage.prompt_tokens),
        safeCount(payload.usage.completion_tokens),
        isRecord(payload.usage.prompt_tokens_details) ? safeCount(payload.usage.prompt_tokens_details.cached_tokens) : undefined,
        isRecord(payload.usage.completion_tokens_details) ? safeCount(payload.usage.completion_tokens_details.reasoning_tokens) : undefined,
      )
      const cost = normalizeProviderUsdCost(payload.cost)
      if (usage && cost !== null) usage.providerCostUsd = cost
    }
  })

  if (completed) onEvent({ type: 'completed', usage })
  if (failureCode) {
    onEvent({ type: 'error', code: failureCode })
    throw new Error(failureCode)
  }
  if (!completed) throw new Error('MESHAPI_STREAM_INCOMPLETE')
  return { text: output, usage }
}

function providerErrorCode(provider: TextProviderKey, error: Record<string, unknown>): string {
  const raw = typeof error.code === 'string' ? error.code : typeof error.type === 'string' ? error.type : 'UPSTREAM_ERROR'
  return `${provider.toUpperCase()}_${raw.toUpperCase().replace(/[^A-Z0-9_]/g, '_').slice(0, 64)}`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
