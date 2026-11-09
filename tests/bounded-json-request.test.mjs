import test from 'node:test'
import assert from 'node:assert/strict'
import { readBoundedJsonRequest } from '../src/lib/bounded-json-request.ts'

function requestFromStream(stream, headers) {
  return new Request('https://omniai.test/api', { method: 'POST', headers, body: stream, duplex: 'half' })
}

test('bounded request JSON accepts valid JSON delivered in chunks', async () => {
  const request = requestFromStream(new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('{"email":'))
      controller.enqueue(new TextEncoder().encode('"a@example.com"}'))
      controller.close()
    },
  }))
  assert.deepEqual(await readBoundedJsonRequest(request, 64), { ok: true, value: { email: 'a@example.com' } })
})

test('bounded request JSON cancels oversized streams without buffering the remainder', async () => {
  let cancelled = false
  const request = requestFromStream(new ReadableStream({
    start(controller) { controller.enqueue(new Uint8Array(11)) },
    cancel() { cancelled = true },
  }))
  assert.deepEqual(await readBoundedJsonRequest(request, 10), { ok: false, reason: 'too_large' })
  assert.equal(cancelled, true)
})

test('bounded request JSON rejects malformed JSON and empty bodies', async () => {
  assert.deepEqual(await readBoundedJsonRequest(new Request('https://omniai.test', { method: 'POST', body: '{' }), 8), { ok: false, reason: 'invalid' })
  assert.deepEqual(await readBoundedJsonRequest(new Request('https://omniai.test', { method: 'POST' }), 8), { ok: false, reason: 'invalid' })
})
