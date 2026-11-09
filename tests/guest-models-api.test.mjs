import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { isAllowedChatModel, requiresTrainingConsent } from '../src/lib/flagship-models.ts'
import { supportsTextStreaming } from '../src/lib/model-capabilities.ts'
async function setup(options = {}) {
  let queries = 0
  const exports = {}, dependencies = {
    'next/headers': { cookies: async () => ({ get: () => options.noCookie ? undefined : { value: 'private-cookie' } }) },
    '@/lib/http-security': { isTrustedSameOriginRead: () => !options.foreign },
    '@/lib/rate-limit': { getClientAddress: () => options.noNetwork ? null : '192.0.2.1', consumeRateLimit: async () => !options.throttle },
    '@/lib/guest-sessions': { findGuestSession: async () => options.expired ? null : { id: 'own-session' }, readGuestPolicy: async () => ({ modelIds: ['allowed'], maxInputTokens: 1000, maxOutputTokens: 256 }) },
    '@/lib/providers': { isTextProviderConfigured: async () => options.configured !== false },
    '@/lib/flagship-models': { isAllowedChatModel, requiresTrainingConsent }, '@/lib/model-capabilities': { supportsTextStreaming },
    '@/lib/prisma': { getPrisma: () => ({ aIModel: { findMany: async (query) => { queries++; assert.equal(query.where.id.in[0], 'allowed'); assert.equal(query.where.provider.costCurrency, 'USD'); return [{ id: 'allowed', displayName: 'Qwen fixture', providerModelId: 'qwen3.5-397b', provider: { key: 'freellmapi', name: 'Gateway fixture' }, capabilities: {} }, { id: 'unapproved', displayName: 'Fake Claude alias', providerModelId: 'claude-opus-4-5', provider: { key: 'freellmapi', name: 'Gateway fixture' } }] } } }) },
  }
  runInNewContext(ts.transpileModule(await readFile(new URL('../src/app/api/guest/models/route.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, { exports, Response, Error, process: { env: { NODE_ENV: 'production', AUTH_SECRET: 's'.repeat(32) } }, require: (name) => dependencies[name] })
  return { ...exports, queries: () => queries }
}
const request = () => new Request('https://studio.example/api/guest/models')
test('guest model discovery requires origin, trusted network, original session and rate checks', async () => {
  for (const [options, status] of [[{ foreign: true }, 403], [{ noNetwork: true }, 503], [{ noCookie: true }, 401], [{ throttle: true }, 429], [{ expired: true }, 401]]) { const api = await setup(options); assert.equal((await api.GET(request())).status, status); assert.equal(api.queries(), 0) }
})
test('guest selector exposes only configured curated models and public labels, without caching', async () => {
  const api = await setup(), response = await api.GET(request())
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await response.json(), { models: [{ id: 'allowed', name: 'Qwen fixture', provider: 'Gateway fixture' }] })
  const off = await setup({ configured: false }); assert.deepEqual(await (await off.GET(request())).json(), { models: [] })
})
