import assert from 'node:assert/strict'
import test from 'node:test'
import { consumeOpenAIEventStream } from '../src/lib/providers/sse.ts'

function responseFromChunks(chunks) {
  const encoder = new TextEncoder()
  return new Response(new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk))
      controller.close()
    },
  }))
}

test('parses split Responses API deltas and completed usage', async () => {
  const frame = [
    'event: response.output_text.delta\r\ndata: {"type":"response.output_text.delta","delta":"Hello"}\r\n\r\n',
    'event: response.output_text.delta\r\ndata: {"type":"response.output_text.delta","delta":" world"}\r\n\r\n',
    'event: response.completed\r\ndata: {"type":"response.completed","response":{"usage":{"input_tokens":12,"output_tokens":4,"input_tokens_details":{"cached_tokens":2},"output_tokens_details":{"reasoning_tokens":1}}}}\r\n\r\n',
  ].join('')
  const events = []
  const result = await consumeOpenAIEventStream(responseFromChunks([frame.slice(0, 17), frame.slice(17, 103), frame.slice(103)]), event => events.push(event))
  assert.equal(result.text, 'Hello world')
  assert.deepEqual(result.usage, { inputTokens: 12, outputTokens: 4, cachedInputTokens: 2, reasoningTokens: 1 })
  assert.deepEqual(events.filter(event => event.type === 'delta').map(event => event.text), ['Hello', ' world'])
  assert.equal(events.at(-1).type, 'completed')
})

test('rejects a stream that ends without a completed response', async () => {
  const incomplete = 'event: response.output_text.delta\ndata: {"type":"response.output_text.delta","delta":"partial"}\n\n'
  await assert.rejects(consumeOpenAIEventStream(responseFromChunks([incomplete]), () => {}), /OPENAI_STREAM_INCOMPLETE/)
})

test('rejects a response without a stream body', async () => {
  await assert.rejects(consumeOpenAIEventStream(new Response(null), () => {}), /OPENAI_STREAM_EMPTY/)
})

test('rejects an oversized provider event frame to bound streaming parser memory', async () => {
  const oversized = `data: ${'x'.repeat(1_000_001)}\n\n`
  await assert.rejects(consumeOpenAIEventStream(responseFromChunks([oversized]), () => {}), /PROVIDER_STREAM_FRAME_TOO_LARGE/)
})
