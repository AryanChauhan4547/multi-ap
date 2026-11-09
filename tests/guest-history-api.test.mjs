import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

async function api(options = {}) {
  let reads = 0
  const exports = {}, dependencies = {
    'next/headers': { cookies: async () => ({ get: () => options.noCookie ? undefined : { value: 'private-token' } }) },
    '@/lib/prisma': { getPrisma: () => ({}) },
    '@/lib/http-security': { isTrustedSameOriginRead: () => !options.foreign },
    '@/lib/rate-limit': { getClientAddress: () => options.noNetwork ? null : '192.0.2.1', consumeRateLimit: async () => !options.throttle },
    '@/lib/guest-history': { readGuestHistory: async (_db, identity) => { reads++; assert.equal(identity.token, 'private-token'); if (options.error) throw new Error(options.error); return { messages: [], remainingRequests: 2 } } },
  }
  runInNewContext(ts.transpileModule(await readFile(new URL('../src/app/api/guest/history/route.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, {
    exports, Error, Response, process: { env: { NODE_ENV: 'production', AUTH_SECRET: 's'.repeat(32) } }, require: (name) => dependencies[name],
  })
  return { ...exports, reads: () => reads }
}
const request = () => new Request('https://studio.example/api/guest/history')
test('guest history transport requires origin, network, session and rate checks before reading data', async () => {
  for (const [options, status] of [[{ foreign: true }, 403], [{ noNetwork: true }, 503], [{ noCookie: true }, 401], [{ throttle: true }, 429]]) {
    const route = await api(options); assert.equal((await route.GET(request())).status, status); assert.equal(route.reads(), 0)
  }
})
test('guest history is no-store, contains no cookie, and sanitizes expired/database failures', async () => {
  const route = await api(), response = await route.GET(request())
  assert.equal(response.status, 200); assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await response.json(), { messages: [], remainingRequests: 2 })
  for (const [error, status] of [['GUEST_SESSION_INVALID', 401], ['internal-secret-failure', 503]]) {
    const failed = await api({ error }), result = await failed.GET(request())
    assert.equal(result.status, status); assert.doesNotMatch(await result.text(), /private-token|internal-secret-failure/)
  }
})
