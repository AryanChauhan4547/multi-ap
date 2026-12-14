import assert from 'node:assert/strict'
import test from 'node:test'
import { AnthropicMessagesAdapter } from '../src/lib/providers/anthropic.ts'
import { GeminiGenerateContentAdapter } from '../src/lib/providers/gemini.ts'
import { DeepSeekResponsesAdapter } from '../src/lib/providers/deepseek.ts'
import { GroqChatAdapter } from '../src/lib/providers/groq.ts'
import { consumeProviderEventStream } from '../src/lib/providers/sse.ts'

function responseFromChunks(chunks) {
  const encoder = new TextEncoder()
  return new Response(new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk))
      controller.close()
    },
  }))
}

test('Anthropic adapter uses its fixed endpoint and provider request shape', async () => {
  const originalFetch = globalThis.fetch
  let captured
  globalThis.fetch = async (url, init) => {
    captured = { url: String(url), init }
    return new Response('ok', { status: 200 })
  }
  try {
    const adapter = new AnthropicMessagesAdapter('test-secret')
    await adapter.streamText('claude-test', [
      { role: 'system', content: 'Follow instructions.' },
      { role: 'user', content: 'Hello' },
      { role: 'assistant', content: 'Hi' },
    ], undefined, 100)
    assert.equal(captured.url, 'https://api.anthropic.com/v1/messages')
    assert.equal(captured.init.headers['x-api-key'], 'test-secret')
    assert.equal(captured.init.headers['anthropic-version'], '2023-06-01')
    assert.deepEqual(JSON.parse(captured.init.body), {
      model: 'claude-test',
      max_tokens: 100,
      stream: true,
      system: 'Follow instructions.',
      messages: [{ role: 'user', content: 'Hello' }, { role: 'assistant', content: 'Hi' }],
    })
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('Gemini adapter keeps its API key in a header and maps assistant turns', async () => {
  const originalFetch = globalThis.fetch
  let captured
  globalThis.fetch = async (url, init) => {
    captured = { url: new URL(String(url)), init }
    return new Response('ok', { status: 200 })
  }
  try {
    const adapter = new GeminiGenerateContentAdapter('test-secret')
    await adapter.streamText('gemini-test', [
      { role: 'system', content: 'Be concise.' },
      { role: 'user', content: 'Hello' },
      { role: 'assistant', content: 'Hi' },
    ], undefined, 50)
    assert.equal(captured.url.origin, 'https://generativelanguage.googleapis.com')
    assert.equal(captured.url.pathname, '/v1beta/models/gemini-test:streamGenerateContent')
    assert.equal(captured.url.searchParams.get('alt'), 'sse')
    assert.equal(captured.url.searchParams.has('key'), false)
    assert.equal(captured.init.headers['x-goog-api-key'], 'test-secret')
    assert.deepEqual(JSON.parse(captured.init.body), {
      systemInstruction: { parts: [{ text: 'Be concise.' }] },
      contents: [
        { role: 'user', parts: [{ text: 'Hello' }] },
        { role: 'model', parts: [{ text: 'Hi' }] },
      ],
      generationConfig: { maxOutputTokens: 50 },
    })
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('DeepSeek adapter opts out of storage and explicitly disables default thinking mode', async () => {
  const originalFetch = globalThis.fetch
  let captured
  globalThis.fetch = async (url, init) => {
    captured = { url: String(url), init }
    return new Response('ok', { status: 200 })
  }
  try {
    const adapter = new DeepSeekResponsesAdapter('test-secret')
    await adapter.streamText('deepseek-test', [
      { role: 'system', content: 'Follow instructions.' },
      { role: 'user', content: 'Hello' },
    ], undefined, 80)
    assert.equal(captured.url, 'https://api.deepseek.com/responses')
    assert.equal(captured.init.headers.authorization, 'Bearer test-secret')
    assert.deepEqual(JSON.parse(captured.init.body), {
      model: 'deepseek-test',
      input: [{ role: 'system', content: 'Follow instructions.' }, { role: 'user', content: 'Hello' }],
      max_output_tokens: 80,
      reasoning: { effort: 'none' },
      stream: true,
      store: false,
    })
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('Anthropic SSE retains provider usage and text deltas', async () => {
  const events = []
  const result = await consumeProviderEventStream('anthropic', responseFromChunks([
    'event: message_start\ndata: {"type":"message_start","message":{"usage":{"input_tokens":10,"output_tokens":0,"cache_read_input_tokens":2}}}\n\n',
    'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Hello"}}\n\n',
    'event: message_delta\ndata: {"type":"message_delta","usage":{"output_tokens":3}}\n\n',
    'event: message_stop\ndata: {"type":"message_stop"}\n\n',
  ]), event => events.push(event))
  assert.equal(result.text, 'Hello')
  assert.deepEqual(result.usage, { inputTokens: 10, outputTokens: 3, cachedInputTokens: 2 })
  assert.equal(events.at(-1).type, 'completed')
})

test('Gemini SSE omits thought parts and retains final usage', async () => {
  const events = []
  const result = await consumeProviderEventStream('gemini', responseFromChunks([
    'data: {"candidates":[{"content":{"parts":[{"text":"hidden","thought":true},{"text":"Hello"}]},"finishReason":null}],"usageMetadata":{"promptTokenCount":8,"candidatesTokenCount":0}}\n\n',
    'data: {"candidates":[{"content":{"parts":[{"text":" world"}]},"finishReason":"STOP"}],"usageMetadata":{"promptTokenCount":8,"candidatesTokenCount":2,"thoughtsTokenCount":1}}\n\n',
  ]), event => events.push(event))
  assert.equal(result.text, 'Hello world')
  assert.deepEqual(result.usage, { inputTokens: 8, outputTokens: 2, reasoningTokens: 1 })
  assert.deepEqual(events.filter(event => event.type === 'delta').map(event => event.text), ['Hello', ' world'])
})

test('DeepSeek Responses stream parses semantic SSE events and cache usage', async () => {
  const events = []
  const result = await consumeProviderEventStream('deepseek', responseFromChunks([
    'event: response.output_text.delta\ndata: {"type":"response.output_text.delta","delta":"Hello"}\n\n',
    'event: response.completed\ndata: {"type":"response.completed","response":{"usage":{"input_tokens":19,"input_tokens_details":{"cached_tokens":7},"output_tokens":6,"output_tokens_details":{"reasoning_tokens":0}}}}\n\n',
  ]), event => events.push(event))
  assert.equal(result.text, 'Hello')
  assert.deepEqual(result.usage, { inputTokens: 19, outputTokens: 6, cachedInputTokens: 7, reasoningTokens: 0 })
  assert.equal(events.at(-1).type, 'completed')
})

test('DeepSeek incomplete terminal event preserves final usage while reporting truncation', async () => {
  const events = []
  const response = responseFromChunks([
    'event: response.output_text.delta\ndata: {"type":"response.output_text.delta","delta":"partial"}\n\n',
    'event: response.incomplete\ndata: {"type":"response.incomplete","response":{"incomplete_details":{"reason":"max_output_tokens"},"usage":{"input_tokens":12,"input_tokens_details":{"cached_tokens":3},"output_tokens":8,"output_tokens_details":{"reasoning_tokens":0}}}}\n\n',
  ])
  await assert.rejects(consumeProviderEventStream('deepseek', response, event => events.push(event)), /DEEPSEEK_RESPONSE_INCOMPLETE_MAX_OUTPUT_TOKENS/)
  assert.deepEqual(events.filter((event) => event.type === 'completed').at(-1).usage, {
    inputTokens: 12,
    outputTokens: 8,
    cachedInputTokens: 3,
    reasoningTokens: 0,
  })
})

test('provider SSE parser caps cumulative output even when its caller ignores deltas', async () => {
  const delta = (text) => `data: ${JSON.stringify({ type: 'response.output_text.delta', delta: text })}\n\n`
  await assert.rejects(
    consumeProviderEventStream('openai', responseFromChunks([delta('x'.repeat(600_000)), delta('y'.repeat(600_000))]), () => {}),
    /PROVIDER_OUTPUT_LIMIT_EXCEEDED/,
  )
})

test('Groq adapter uses chat completions endpoint with usage streaming and clamps model max_tokens', async () => {
  const originalFetch = globalThis.fetch
  let captured
  globalThis.fetch = async (url, init) => {
    captured = { url: String(url), init }
    return new Response('ok', { status: 200 })
  }
  try {
    const adapter = new GroqChatAdapter('gsk-test-secret')
    await adapter.streamText('allam-2-7b', [{ role: 'user', content: 'Hi' }], undefined, 8192)
    assert.equal(captured.url, 'https://api.groq.com/openai/v1/chat/completions')
    assert.equal(captured.init.headers.authorization, 'Bearer gsk-test-secret')
    assert.deepEqual(JSON.parse(captured.init.body), {
      model: 'allam-2-7b',
      messages: [{ role: 'user', content: 'Hi' }],
      max_tokens: 2048,
      stream: true,
      stream_options: { include_usage: true },
    })
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('Groq Chat Completions SSE parses choices deltas and x_groq usage', async () => {
  const events = []
  const result = await consumeProviderEventStream('groq', responseFromChunks([
    'data: {"choices":[{"delta":{"content":"Hello "},"finish_reason":null}]}\n\n',
    'data: {"choices":[{"delta":{"content":"Groq"},"finish_reason":"stop"}],"x_groq":{"usage":{"prompt_tokens":14,"completion_tokens":5,"completion_tokens_details":{"reasoning_tokens":2}}}}\n\n',
    'data: [DONE]\n\n',
  ]), event => events.push(event))
  assert.equal(result.text, 'Hello Groq')
  assert.deepEqual(result.usage, { inputTokens: 14, outputTokens: 5, reasoningTokens: 2 })
  assert.equal(events.at(-1).type, 'completed')
})
