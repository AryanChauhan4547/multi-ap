import test from 'node:test'
import assert from 'node:assert/strict'
import { readProviderJson } from '../src/lib/providers/bounded-json.ts'

test('bounded provider JSON rejects invalid UTF-8 inside otherwise valid JSON', async () => {
  const bytes = Uint8Array.from([123, 34, 105, 100, 34, 58, 34, 255, 34, 125])
  await assert.rejects(readProviderJson(new Response(bytes), 64), TypeError)
})

test('bounded provider JSON preserves valid multibyte values across byte-sized chunks', async () => {
  const bytes = new TextEncoder().encode(JSON.stringify({ id: '模型🙂' }))
  const response = new Response(new ReadableStream({
    start(controller) {
      for (const byte of bytes) controller.enqueue(Uint8Array.of(byte))
      controller.close()
    },
  }))
  assert.deepEqual(await readProviderJson(response, 64), { id: '模型🙂' })
})

test('bounded provider JSON parses valid responses across streamed chunks', async () => {
  const response = new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('{"id":'))
      controller.enqueue(new TextEncoder().encode('"model"}'))
      controller.close()
    },
  }))
  assert.deepEqual(await readProviderJson(response, 64), { id: 'model' })
})

test('bounded provider JSON rejects oversized declared bodies before reading', async () => {
  let cancelled = false
  const response = new Response(new ReadableStream({
    cancel() { cancelled = true },
  }), { headers: { 'content-length': '100' } })
  await assert.rejects(readProviderJson(response, 10), /PROVIDER_RESPONSE_TOO_LARGE/)
  assert.equal(cancelled, true)
})

test('bounded provider JSON cancels bodies that exceed the limit while streaming', async () => {
  let cancelled = false
  const response = new Response(new ReadableStream({
    start(controller) { controller.enqueue(new Uint8Array(11)) },
    cancel() { cancelled = true },
  }))
  await assert.rejects(readProviderJson(response, 10), /PROVIDER_RESPONSE_TOO_LARGE/)
  assert.equal(cancelled, true)
})
