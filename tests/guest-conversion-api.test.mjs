import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { readBoundedJsonRequest } from '../src/lib/bounded-json-request.ts'
async function api(options = {}) {
  const exports = {}, calls = []
  const dependencies = {
    'next/headers': { cookies: async () => ({ get: () => options.noCookie ? undefined : { value: 'original-guest-cookie' } }) },
    '@/lib/current-user': { getCurrentUser: async () => options.noUser ? null : { id: 'authenticated-account' } },
    '@/lib/prisma': { getPrisma: () => ({}) },
    '@/lib/http-security': { isTrustedSameOrigin: () => !options.foreign },
    '@/lib/rate-limit': { getClientAddress: () => options.noNetwork ? null : '192.0.2.1', consumeRateLimit: async () => !options.throttle },
    '@/lib/bounded-json-request': { readBoundedJsonRequest },
    '@/lib/guest-conversion': { convertGuestHistory: async (_db, input) => { calls.push(input); if (options.error) throw new Error(options.error); return { conversationIds: ['owned-conversation'], alreadyImported: false } } },
  }
  runInNewContext(ts.transpileModule(await readFile(new URL('../src/app/api/guest/convert/route.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, {
    exports, Error, Response, Object, Array, process: { env: { NODE_ENV: 'production', AUTH_SECRET: 's'.repeat(32) } }, require: (name) => dependencies[name],
  })
  return { ...exports, calls }
}
const request = (body = {}) => new Request('https://studio.example/api/guest/convert', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
test('guest conversion transport requires account, same origin, trusted network, original cookie, rate limit and an empty bounded body', async () => {
  for (const [options, status] of [[{ noUser: true }, 401], [{ foreign: true }, 403], [{ noNetwork: true }, 503], [{ noCookie: true }, 401], [{ throttle: true }, 429]]) {
    const route = await api(options); assert.equal((await route.POST(request())).status, status); assert.equal(route.calls.length, 0)
  }
  const route = await api()
  assert.equal((await route.POST(request({ userId: 'victim', token: 'other-guest' }))).status, 400)
  assert.equal((await route.POST(request({ payload: 'x'.repeat(200) }))).status, 413)
  assert.equal(route.calls.length, 0)
})
test('guest conversion uses server account/cookie and sanitizes replay/expiry/active-request failures', async () => {
  const route = await api(), response = await route.POST(request())
  assert.equal(response.status, 200); assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.equal(route.calls[0].userId, 'authenticated-account'); assert.equal(route.calls[0].token, 'original-guest-cookie')
  for (const [error, status] of [['GUEST_SESSION_INVALID', 401], ['GUEST_ACCOUNT_UNAVAILABLE', 401], ['GUEST_GENERATION_ACTIVE', 409], ['GUEST_NOTHING_TO_IMPORT', 409], ['private-database-error', 503]]) {
    const failed = await api({ error }), result = await failed.POST(request())
    assert.equal(result.status, status); assert.doesNotMatch(await result.text(), /original-guest-cookie|private-database-error/)
  }
})
