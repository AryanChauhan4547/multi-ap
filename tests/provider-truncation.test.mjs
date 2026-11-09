import assert from 'node:assert/strict'
import test from 'node:test'
import { consumeProviderEventStream } from '../src/lib/providers/sse.ts'

test('SSE CRLF separators split across network chunks preserve complete frames', async () => {
  const encoder = new TextEncoder()
  const wire = 'data: {"type":"response.output_text.delta","delta":"answer"}\r\n\r\ndata: {"type":"response.completed","response":{}}\r\n\r\n'
  const response = new Response(new ReadableStream({
    start(controller) {
      for (const character of wire) controller.enqueue(encoder.encode(character))
      controller.close()
    },
  }))
  assert.equal((await consumeProviderEventStream('openai', response, () => {})).text, 'answer')
})

test('provider SSE rejects invalid UTF-8 instead of persisting replacement characters', async () => {
  const encoder = new TextEncoder()
  const prefix = encoder.encode('data: {"type":"response.output_text.delta","delta":"')
  const suffix = encoder.encode('"}\n\ndata: {"type":"response.completed","response":{}}\n\n')
  const bytes = new Uint8Array(prefix.length + 1 + suffix.length)
  bytes.set(prefix)
  bytes[prefix.length] = 0xff
  bytes.set(suffix, prefix.length + 1)
  const events = []
  await assert.rejects(consumeProviderEventStream('openai', new Response(bytes), (event) => events.push(event)))
  assert.equal(events.length, 0)
})

test('valid UTF-8 split across transport chunks preserves the exact answer', async () => {
  const bytes = new TextEncoder().encode('data: {"type":"response.output_text.delta","delta":"🙂你好"}\n\ndata: {"type":"response.completed","response":{}}\n\n')
  const response = new Response(new ReadableStream({
    start(controller) {
      for (const byte of bytes) controller.enqueue(Uint8Array.of(byte))
      controller.close()
    },
  }))
  assert.equal((await consumeProviderEventStream('openai', response, () => {})).text, '🙂你好')
})

test('malformed provider data cannot be skipped before a successful terminal frame', async () => {
  const events = []
  const response = new Response([
    'data: {"type":"response.output_text.delta","delta":"partial"}\n\n',
    'data: {broken-json}\n\n',
    'data: {"type":"response.completed","response":{}}\n\n',
  ].join(''))
  await assert.rejects(consumeProviderEventStream('openai', response, (event) => events.push(event)), /PROVIDER_STREAM_INVALID_JSON/)
  assert.equal(events[0].text, 'partial')
  assert.equal(events.some((event) => event.type === 'completed'), false)
})

test('SSE comments and DONE markers remain valid non-JSON protocol frames', async () => {
  const response = new Response(': heartbeat\n\ndata: {"choices":[{"delta":{"content":"answer"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n')
  assert.equal((await consumeProviderEventStream('openrouter', response, () => {})).text, 'answer')
})

for (const reason of ['MAX_TOKENS', 'ERROR', 'TIMEOUT', 'COMPLETE']) {
  test(`Cohere ${reason} retains partial text and usage with correct success status`, async () => {
    const events = []
    const pending = consumeProviderEventStream('cohere', stream([
      { type: 'content-delta', delta: { message: { content: { text: 'answer' } } } },
      { type: 'message-end', delta: { finish_reason: reason, usage: { tokens: { input_tokens: 9, output_tokens: 3 } } } },
    ]), (event) => events.push(event))
    if (reason === 'COMPLETE') assert.equal((await pending).text, 'answer')
    else await assert.rejects(pending, /COHERE_RESPONSE_/)
    assert.equal(events[0].text, 'answer')
    assert.deepEqual(events.find((event) => event.type === 'completed').usage, { inputTokens: 9, outputTokens: 3 })
  })
}

for (const provider of ['openrouter', 'mistral', 'moonshot', 'groq', 'bedrock']) {
  test(`${provider} token-limit termination retains partial text and usage without succeeding`, async () => {
    const events = []
    await assert.rejects(consumeProviderEventStream(provider, stream([
      { choices: [{ delta: { content: 'partial' } }] },
      { choices: [{ delta: {}, finish_reason: provider === 'bedrock' ? 'max_tokens' : 'length' }], usage: { prompt_tokens: 10, completion_tokens: 4 } },
    ]), (event) => events.push(event)), /RESPONSE_INCOMPLETE_MAX_TOKENS/)
    assert.equal(events[0].text, 'partial')
    assert.deepEqual(events.find((event) => event.type === 'completed').usage, { inputTokens: 10, outputTokens: 4 })
  })
}

function stream(frames) {
  return new Response(frames.map((frame) => `data: ${JSON.stringify(frame)}\n\n`).join(''))
}

for (const stopReason of ['max_tokens', 'end_turn']) {
  test(`Anthropic ${stopReason} preserves streamed output and final usage with the correct completion status`, async () => {
    const events = []
    const pending = consumeProviderEventStream('anthropic', stream([
      { type: 'message_start', message: { usage: { input_tokens: 12, output_tokens: 0 } } },
      { type: 'content_block_delta', delta: { type: 'text_delta', text: 'partial text' } },
      { type: 'message_delta', delta: { stop_reason: stopReason }, usage: { output_tokens: 7 } },
      { type: 'message_stop' },
    ]), (event) => events.push(event))
    if (stopReason === 'max_tokens') await assert.rejects(pending, /ANTHROPIC_RESPONSE_INCOMPLETE_MAX_TOKENS/)
    else assert.equal((await pending).text, 'partial text')
    assert.equal(events.filter((event) => event.type === 'delta').map((event) => event.text).join(''), 'partial text')
    assert.deepEqual(events.find((event) => event.type === 'completed').usage, { inputTokens: 12, outputTokens: 7 })
  })
}

for (const finishReason of ['MAX_TOKENS', 'STOP']) {
  test(`Gemini ${finishReason} preserves final usage even when text is incomplete`, async () => {
    const events = []
    const pending = consumeProviderEventStream('gemini', stream([
      { candidates: [{ content: { parts: [{ text: 'partial text' }] } }] },
      { candidates: [{ finishReason }], usageMetadata: { promptTokenCount: 12, candidatesTokenCount: 7, thoughtsTokenCount: 3 } },
    ]), (event) => events.push(event))
    if (finishReason === 'MAX_TOKENS') await assert.rejects(pending, /GEMINI_RESPONSE_INCOMPLETE_MAX_TOKENS/)
    else assert.equal((await pending).text, 'partial text')
    assert.equal(events[0].text, 'partial text')
    assert.deepEqual(events.find((event) => event.type === 'completed').usage, { inputTokens: 12, outputTokens: 7, reasoningTokens: 3 })
  })
}

test('Anthropic token-limit stop reason is recognized without a usage object', async () => {
  await assert.rejects(consumeProviderEventStream('anthropic', stream([
    { type: 'message_delta', delta: { stop_reason: 'max_tokens' } },
    { type: 'message_stop' },
  ]), () => {}), /ANTHROPIC_RESPONSE_INCOMPLETE_MAX_TOKENS/)
})
