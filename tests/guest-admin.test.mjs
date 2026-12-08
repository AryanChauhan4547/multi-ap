import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import ts from 'typescript'
import * as policy from '../src/lib/guest-policy.ts'
import { readBoundedJsonRequest } from '../src/lib/bounded-json-request.ts'

async function api(user, trusted = true, activationReady = false) {
  const exports = {}
  let writes = 0
  const dependencies = {
    'next/server': { NextResponse: Response },
    '@/lib/current-user': { getCurrentUser: async () => user },
    '@/lib/access-control': { isOwnerAccount: (account) => account.owner === true },
    '@/lib/prisma': { getPrisma: () => ({ $transaction: async (callback) => callback({
      guestPolicy: { upsert: async () => { writes += 1 } }, auditLog: { create: async () => {} },
    }) }) },
    '@/lib/guest-sessions': { readGuestPolicy: async () => policy.DEFAULT_GUEST_POLICY },
    '@/lib/guest-policy': policy,
    '@/lib/guest-activation': { validateGuestActivation: async () => { if (!activationReady) throw new Error('GUEST_ACTIVATION_INGRESS') } },
    '@/lib/http-security': { isTrustedSameOrigin: () => trusted },
    '@/lib/bounded-json-request': { readBoundedJsonRequest },
    '@/lib/rate-limit': { consumeRateLimit: async () => true },
    '@/lib/admin-auth': { isRateLimitAllowed: (result) => typeof result === 'boolean' ? (result ? 'ok' : 'limited') : result.status },
  }
  const source = await readFile(new URL('../src/app/api/admin/guest-policy/route.ts', import.meta.url), 'utf8')
  runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, {
    exports, Error, require: (name) => { if (!(name in dependencies)) throw new Error(name); return dependencies[name] },
  })
  return { ...exports, writes: () => writes }
}
const request = (value) => new Request('https://omniai.test/api/admin/guest-policy', { method: 'PUT', body: JSON.stringify(value) })

test('guest administration denies missing identity, nonowners, and cross-origin writes', async () => {
  for (const [user, trusted, status] of [[null, true, 401], [{ id: 'user' }, true, 403], [{ id: 'owner', owner: true }, false, 403]]) {
    const route = await api(user, trusted)
    assert.equal((await route.PUT(request(policy.DEFAULT_GUEST_POLICY))).status, status)
    assert.equal(route.writes(), 0)
  }
})

test('owner can save disabled policy but activation requires validated models and signed ingress', async () => {
  const route = await api({ id: 'owner', owner: true })
  assert.equal((await route.PUT(request(policy.DEFAULT_GUEST_POLICY))).status, 200)
  assert.equal(route.writes(), 1)
  assert.equal((await route.PUT(request({ ...policy.DEFAULT_GUEST_POLICY, enabled: true, modelIds: ['model'], dailySpendLimitUsd: '0.25' }))).status, 409)
  assert.equal(route.writes(), 1)
})

test('owner can activate only after the readiness guard succeeds', async () => {
  const route = await api({ id: 'owner', owner: true }, true, true)
  const response = await route.PUT(request({ ...policy.DEFAULT_GUEST_POLICY, enabled: true, modelIds: ['model'], dailySpendLimitUsd: '0.25' }))
  assert.equal(response.status, 200); assert.equal((await response.json()).generationAvailable, true); assert.equal(route.writes(), 1)
})
