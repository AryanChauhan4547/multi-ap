import 'server-only'
import { BedrockClient, ListFoundationModelsCommand, type FoundationModelSummary } from '@aws-sdk/client-bedrock'
import { BedrockRuntimeClient, ConverseStreamCommand, type ConverseStreamOutput } from '@aws-sdk/client-bedrock-runtime'
import type { ListedModel } from './list-models.ts'
import type { ChatInputMessage, TextProviderAdapter } from './types.ts'
import { consumeProviderEventStream } from './sse.ts'

const encoder = new TextEncoder()
const TIMEOUT_MS = 90_000
const DISCOVERY_TIMEOUT_MS = 12_000

export function getBedrockRegion() {
  return process.env.AWS_REGION?.trim() || process.env.AWS_DEFAULT_REGION?.trim() || ''
}

export function mapBedrockModels(summaries: FoundationModelSummary[]): ListedModel[] {
  return summaries.flatMap((model): ListedModel[] => {
    if (!model.modelId || !/^[A-Za-z0-9._:/-]{1,128}$/.test(model.modelId) || model.responseStreamingSupported !== true) return []
    if (!model.inputModalities?.includes('TEXT') || !model.outputModalities?.includes('TEXT')) return []
    const lifecycle = model.modelLifecycle?.status as string | undefined
    if (lifecycle && lifecycle !== 'ACTIVE') return []
    return [{
      id: model.modelId,
      displayName: model.modelName?.trim().slice(0, 128) || model.modelId,
      capabilities: {
        streaming: true,
        modalities: {
          input: model.inputModalities,
          output: model.outputModalities,
        },
        providerName: model.providerName,
        inferenceTypes: model.inferenceTypesSupported,
        lifecycle,
      },
    }]
  })
}

export async function listBedrockModels(signal?: AbortSignal, clientOverride?: BedrockClient): Promise<{ models: ListedModel[]; truncated: false }> {
  const region = getBedrockRegion()
  if (!region) throw new Error('BEDROCK_REGION_NOT_CONFIGURED')
  const client = clientOverride ?? new BedrockClient({ region, maxAttempts: 1 })
  const timeout = AbortSignal.timeout(DISCOVERY_TIMEOUT_MS)
  const combinedSignal = signal ? AbortSignal.any([signal, timeout]) : timeout
  try {
    const response = await client.send(new ListFoundationModelsCommand({ byOutputModality: 'TEXT' }), { abortSignal: combinedSignal })
    return { models: mapBedrockModels(response.modelSummaries ?? []), truncated: false }
  } finally {
    if (!clientOverride) client.destroy()
  }
}

export class BedrockConverseAdapter implements TextProviderAdapter {
  readonly providerKey = 'bedrock'
  private readonly client: BedrockRuntimeClient

  constructor(region = getBedrockRegion(), client?: BedrockRuntimeClient) {
    if (!region) throw new Error('BEDROCK_REGION_NOT_CONFIGURED')
    this.client = client ?? new BedrockRuntimeClient({ region, maxAttempts: 1 })
  }

  async streamText(modelId: string, messages: ChatInputMessage[], signal?: AbortSignal, maxOutputTokens = 1024): Promise<Response> {
    const system = messages.filter((message) => message.role === 'system').map((message) => ({ text: message.content }))
    const conversation = messages
      .filter((message): message is ChatInputMessage & { role: 'user' | 'assistant' } => message.role !== 'system')
      .map((message) => ({ role: message.role, content: [{ text: message.content }] }))
    if (!conversation.length) throw new Error('BEDROCK_MESSAGES_REQUIRED')

    const timeout = AbortSignal.timeout(TIMEOUT_MS)
    const requestController = new AbortController()
    const combined = AbortSignal.any([...(signal ? [signal] : []), timeout, requestController.signal])
    let output: AsyncIterable<ConverseStreamOutput> | undefined
    try {
      const response = await this.client.send(new ConverseStreamCommand({
        modelId,
        ...(system.length ? { system } : {}),
        messages: conversation,
        inferenceConfig: { maxTokens: maxOutputTokens },
      }), { abortSignal: combined })
      output = response.stream
      if (!output) throw new Error('BEDROCK_STREAM_EMPTY')
    } catch (error) {
      this.client.destroy()
      throw error
    }

    const stream = output
    const iterator = stream[Symbol.asyncIterator]()
    const client = this.client
    let finished = false
    const encode = (value: unknown) => encoder.encode(`data: ${JSON.stringify(value)}\n\n`)
    const body = new ReadableStream<Uint8Array>({
      async pull(controller) {
        if (finished) return
        try {
          const next = await iterator.next()
          if (next.done) {
            finished = true
            controller.enqueue(encoder.encode('data: [DONE]\n\n'))
            controller.close()
            client.destroy()
            return
          }
          const event = next.value
          const text = event.contentBlockDelta?.delta?.text
          if (typeof text === 'string' && text) controller.enqueue(encode({ choices: [{ delta: { content: text } }] }))

          const usage = event.metadata?.usage
          if (usage && Number.isSafeInteger(usage.inputTokens) && Number.isSafeInteger(usage.outputTokens)) {
            controller.enqueue(encode({ usage: {
              prompt_tokens: usage.inputTokens,
              completion_tokens: usage.outputTokens,
              ...(typeof usage.cacheReadInputTokens === 'number' ? { prompt_tokens_details: { cached_tokens: usage.cacheReadInputTokens } } : {}),
            } }))
          }

          if (event.messageStop) controller.enqueue(encode({ choices: [{ delta: {}, finish_reason: event.messageStop.stopReason ?? 'stop' }] }))
          const errorCode = event.throttlingException ? 'THROTTLING_EXCEPTION'
            : event.serviceUnavailableException ? 'SERVICE_UNAVAILABLE'
              : event.internalServerException ? 'INTERNAL_SERVER_EXCEPTION'
                : event.validationException ? 'VALIDATION_EXCEPTION'
                  : event.modelStreamErrorException ? 'MODEL_STREAM_ERROR' : null
          if (errorCode) controller.enqueue(encode({ error: { code: errorCode } }))
        } catch (error) {
          finished = true
          controller.error(error)
          client.destroy()
        }
      },
      async cancel(reason) {
        if (finished) return
        finished = true
        requestController.abort(reason)
        try { await iterator.return?.() } finally { client.destroy() }
      },
    })
    return new Response(body, { headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache, no-transform' } })
  }

  async generateText(modelId: string, prompt: string, signal?: AbortSignal): Promise<string> {
    const response = await this.streamText(modelId, [{ role: 'user', content: prompt }], signal, 32)
    const result = await consumeProviderEventStream('bedrock', response, () => {})
    if (!result.text.trim()) throw new Error('BEDROCK_EMPTY_GENERATION')
    return result.text
  }
}
