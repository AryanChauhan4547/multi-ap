import assert from 'node:assert/strict'
import test from 'node:test'
import { BedrockConverseAdapter, listBedrockModels, mapBedrockModels } from '../src/lib/providers/bedrock.ts'
import { consumeProviderEventStream } from '../src/lib/providers/sse.ts'

test('Bedrock discovery keeps only active text models that support streaming', () => {
  const models = mapBedrockModels([
    { modelId: 'anthropic.claude-test', modelName: 'Claude Test', providerName: 'Anthropic', inputModalities: ['TEXT'], outputModalities: ['TEXT'], responseStreamingSupported: true, modelLifecycle: { status: 'ACTIVE' }, inferenceTypesSupported: ['ON_DEMAND'] },
    { modelId: 'image-model', inputModalities: ['TEXT'], outputModalities: ['IMAGE'], responseStreamingSupported: true },
    { modelId: 'no-stream', inputModalities: ['TEXT'], outputModalities: ['TEXT'], responseStreamingSupported: false },
    { modelId: 'retired-model', inputModalities: ['TEXT'], outputModalities: ['TEXT'], responseStreamingSupported: true, modelLifecycle: { status: 'LEGACY' } },
    { modelId: 'invalid model id', inputModalities: ['TEXT'], outputModalities: ['TEXT'], responseStreamingSupported: true },
    { modelId: 'long-label', modelName: 'x'.repeat(200), inputModalities: ['TEXT'], outputModalities: ['TEXT'], responseStreamingSupported: true },
  ])
  assert.equal(models.length, 2)
  assert.deepEqual(models[0], {
    id: 'anthropic.claude-test',
    displayName: 'Claude Test',
    capabilities: { streaming: true, modalities: { input: ['TEXT'], output: ['TEXT'] }, providerName: 'Anthropic', inferenceTypes: ['ON_DEMAND'], lifecycle: 'ACTIVE' },
  })
  assert.equal(models[1].displayName.length, 128)
})

test('Bedrock discovery uses ListFoundationModels with the configured region', async () => {
  const previousRegion = process.env.AWS_REGION
  process.env.AWS_REGION = 'us-east-1'
  let captured
  const client = {
    async send(command, options) {
      captured = { input: command.input, options }
      return { modelSummaries: [{ modelId: 'amazon.nova-test', inputModalities: ['TEXT'], outputModalities: ['TEXT'], responseStreamingSupported: true }] }
    },
    destroy() {},
  }
  try {
    const result = await listBedrockModels(undefined, client)
    assert.deepEqual(captured.input, { byOutputModality: 'TEXT' })
    assert.equal(captured.options.abortSignal instanceof AbortSignal, true)
    assert.equal(result.models[0].id, 'amazon.nova-test')
    assert.equal(result.truncated, false)
  } finally {
    if (previousRegion === undefined) delete process.env.AWS_REGION
    else process.env.AWS_REGION = previousRegion
  }
})

test('Bedrock model discovery propagates caller cancellation to the SDK', async () => {
  const previousRegion = process.env.AWS_REGION
  process.env.AWS_REGION = 'us-east-1'
  const controller = new AbortController()
  controller.abort()
  let signal
  try {
    await listBedrockModels(controller.signal, {
      async send(_command, options) {
        signal = options.abortSignal
        return { modelSummaries: [] }
      },
      destroy() {},
    })
    assert.equal(signal.aborted, true)
  } finally {
    if (previousRegion === undefined) delete process.env.AWS_REGION
    else process.env.AWS_REGION = previousRegion
  }
})

test('Bedrock Converse adapter maps text chat, streams deltas, and retains provider token usage', async () => {
  let request
  let destroyed = false
  const client = {
    async send(command, options) {
      request = { input: command.input, options }
      return { stream: (async function* () {
        yield { contentBlockDelta: { delta: { text: 'Bedrock ' } } }
        yield { contentBlockDelta: { delta: { text: 'answer' } } }
        yield { metadata: { usage: { inputTokens: 17, outputTokens: 4, cacheReadInputTokens: 3 } } }
        yield { messageStop: { stopReason: 'end_turn' } }
      })() }
    },
    destroy() { destroyed = true },
  }
  const adapter = new BedrockConverseAdapter('us-east-1', client)
  const response = await adapter.streamText('anthropic.claude-test', [
    { role: 'system', content: 'Be concise.' },
    { role: 'user', content: 'Question' },
    { role: 'assistant', content: 'Prior answer' },
  ], undefined, 64)
  const events = []
  const result = await consumeProviderEventStream('bedrock', response, (event) => events.push(event))
  assert.equal(request.input.modelId, 'anthropic.claude-test')
  assert.deepEqual(request.input.system, [{ text: 'Be concise.' }])
  assert.deepEqual(request.input.messages, [
    { role: 'user', content: [{ text: 'Question' }] },
    { role: 'assistant', content: [{ text: 'Prior answer' }] },
  ])
  assert.deepEqual(request.input.inferenceConfig, { maxTokens: 64 })
  assert.equal(result.text, 'Bedrock answer')
  assert.deepEqual(result.usage, { inputTokens: 17, outputTokens: 4, cachedInputTokens: 3 })
  assert.deepEqual(events.map((event) => event.type), ['delta', 'delta', 'completed'])
  assert.equal(destroyed, true)
})
