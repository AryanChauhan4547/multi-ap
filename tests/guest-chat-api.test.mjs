import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { readBoundedJsonRequest } from '../src/lib/bounded-json-request.ts'
import { guestGenerationInputSchema } from '../src/lib/guest-generation-input.ts'

async function api(options = {}) {
  const exports = {}, calls = []
  const dependencies = {
    'next/headers': { cookies: async () => ({ get: () => options.noCookie ? undefined : { value: 'private-fixture-token' } }) },
    '@/lib/prisma': { getPrisma: () => ({}) },
    '@/lib/http-security': { isTrustedSameOrigin: () => !options.foreign },
    '@/lib/rate-limit': { getClientAddress: () => options.noIdentity ? null : '192.0.2.1', consumeRateLimit: async () => !options.throttled },
    '@/lib/bounded-json-request': { readBoundedJsonRequest },
    '@/lib/guest-generation-input': { guestGenerationInputSchema },
    '@/lib/guest-stream': { streamGuestTurn: async (...args) => { calls.push(args); if (options.error) throw new Error(options.error); return new Response('fixture stream') } },
  }
  runInNewContext(ts.transpileModule(await readFile(new URL('../src/app/api/guest/chat/route.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, {
    exports, Response, Error, process: { env: { NODE_ENV: 'production', AUTH_SECRET: 's'.repeat(32) } }, require: (name) => dependencies[name],
  })
  return { ...exports, calls }
}
const request = (body = { modelId: 'fixture', requestId: 'guest-chat-fixture-01', prompt: 'hello' }) => new Request('https://studio.example/api/guest/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
test('guest transport rejects origin, unidentified networks, missing sessions, throttle, injected parameters, and oversized input before inference', async () => {
  for (const [options, status] of [[{ foreign: true }, 403], [{ noIdentity: true }, 503], [{ noCookie: true }, 401], [{ throttled: true }, 429]]) {
    const route = await api(options); assert.equal((await route.POST(request())).status, status); assert.equal(route.calls.length, 0)
  }
  const route = await api()
  assert.equal((await route.POST(request({ modelId: 'fixture', requestId: 'guest-chat-fixture-01', prompt: 'hello', maxOutputTokens: 99999 }))).status, 400)
  assert.equal((await route.POST(request({ prompt: 'x'.repeat(50000) }))).status, 413)
  assert.equal(route.calls.length, 0)
})
test('guest transport supplies only server identity, cookie, and validated body; quota and failure states are sanitized', async () => {
  const route = await api()
  assert.equal(await (await route.POST(request())).text(), 'fixture stream')
  assert.equal(route.calls[0][1].token, 'private-fixture-token')
  for (const [error, status] of [['GUEST_INPUT_LIMIT', 400], ['GUEST_SESSION_INVALID', 401], ['GUEST_MODEL_DENIED', 403], ['GUEST_SPEND_LIMIT', 429], ['GUEST_NETWORK_LIMIT', 429], ['GUEST_PROVIDER_UNAVAILABLE', 502], ['private-internal-error', 503]]) {
    const failed = await api({ error }), response = await failed.POST(request())
    assert.equal(response.status, status); assert.doesNotMatch(await response.text(), /private-internal-error|private-fixture-token/)
  }
})
