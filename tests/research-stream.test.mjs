import assert from 'node:assert/strict'
import test from 'node:test'
import { consumeMediaStream } from '../src/lib/media-stream.ts'

function stream(...chunks) {
  const encoder = new TextEncoder()
  return new Response(new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk))
      controller.close()
    },
  }), { headers: { 'content-type': 'text/event-stream' } })
}

test('Research stream delivers split source frames and terminal completion', async () => {
  const events = []
  await consumeMediaStream(stream(
    'data: {"type":"sources","sources":[{"tit',
    'le":"TypeScript"}]}\n\ndata: {"type":"complete"}\n\n',
  ), event => events.push(event))
  assert.deepEqual(events, [
    { type: 'sources', sources: [{ title: 'TypeScript' }] },
    { type: 'complete' },
  ])
})

test('Research stream rejects provider errors and incomplete responses', async () => {
  await assert.rejects(
    consumeMediaStream(stream('data: {"type":"error","message":"Provider timed out"}\n\n'), () => {}),
    /Provider timed out/,
  )
  await assert.rejects(
    consumeMediaStream(stream('data: {"type":"phase"}\n\n'), () => {}),
    /ended before a result/,
  )
})
