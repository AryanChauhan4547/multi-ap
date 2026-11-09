import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import ts from 'typescript'
import * as policy from '../src/lib/guest-policy.ts'
import * as tokens from '../src/lib/guest-session-token.ts'

async function harness() {
  const source = await readFile(new URL('../src/lib/guest-sessions.ts', import.meta.url), 'utf8')
  const exports = {}
  runInNewContext(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText, { exports, require(name) {
    if (name === 'server-only') return {}
    if (name === '@/lib/guest-policy') return policy
    if (name === '@/lib/guest-session-token') return tokens
    throw new Error(name)
  } })
  let settings = { ...policy.DEFAULT_GUEST_POLICY, enabled: true, modelIds: ['model'], dailySpendLimitUsd: '0.25' }
  const rows = []
  const db = {
    $transaction: async (callback) => callback(db),
    $queryRaw: async () => [],
    guestPolicy: { findUnique: async () => settings === null ? null : { settings } },
    guestSession: {
      count: async ({ where }) => rows.filter((row) => row.ipHash === where.ipHash && row.createdAt >= where.createdAt.gte).length,
      create: async ({ data }) => { const row = { id: `session-${rows.length}`, requestCount: 0, blocked: false, createdAt: new Date(), ...data }; rows.push(row); return row },
      findFirst: async ({ where }) => rows.find((row) => row.tokenHash === where.tokenHash && row.ipHash === where.ipHash && row.blocked === where.blocked && row.expiresAt > where.expiresAt.gt) ?? null,
    },
  }
  return { ...exports, db, rows, setPolicy: (value) => { settings = value } }
}

test('guest sessions store only hashes and isolate tokens and network identities', async () => {
  const app = await harness()
  const now = new Date('2026-11-08T12:00:00Z')
  const secret = 's'.repeat(32)
  const first = await app.createGuestSession(app.db, '127.0.0.1', secret, now)
  const second = await app.createGuestSession(app.db, '127.0.0.1', secret, now)
  assert.equal((await app.findGuestSession(app.db, first.token, '127.0.0.1', secret, now)).id, first.sessionId)
  assert.equal((await app.findGuestSession(app.db, second.token, '127.0.0.1', secret, now)).id, second.sessionId)
  assert.equal(await app.findGuestSession(app.db, first.token, '127.0.0.2', secret, now), null)
  assert.equal(await app.findGuestSession(app.db, 'invalid', '127.0.0.1', secret, now), null)
  assert.equal(JSON.stringify(app.rows).includes(first.token), false)
  assert.equal(JSON.stringify(app.rows).includes('127.0.0.1'), false)
  assert.equal(await app.findGuestSession(app.db, first.token, '127.0.0.1', secret, first.expiresAt), null)
  app.rows[0].blocked = true
  assert.equal(await app.findGuestSession(app.db, first.token, '127.0.0.1', secret, now), null)
})

test('limited issuance counts blocked and expired sessions and isolates network budgets', async () => {
  const app = await harness()
  app.setPolicy({ ...policy.DEFAULT_GUEST_POLICY, enabled: true, modelIds: ['model'], dailySpendLimitUsd: '1', dailyRequestsPerIp: 1 })
  const secret = 's'.repeat(32)
  await app.createLimitedGuestSession(app.db, '127.0.0.1', secret)
  app.rows[0].blocked = true
  app.rows[0].expiresAt = new Date(0)
  await assert.rejects(app.createLimitedGuestSession(app.db, '127.0.0.1', secret), /GUEST_SESSION_LIMIT/)
  await app.createLimitedGuestSession(app.db, '127.0.0.2', secret)
  app.rows[0].createdAt = new Date(Date.now() - 86_400_001)
  await app.createLimitedGuestSession(app.db, '127.0.0.1', secret)
  assert.equal(app.rows.length, 3)
})

test('disabled, missing, and malformed guest policies never permit session creation', async () => {
  const app = await harness()
  for (const settings of [null, policy.DEFAULT_GUEST_POLICY, { enabled: true }]) {
    app.setPolicy(settings)
    await assert.rejects(app.createGuestSession(app.db, '127.0.0.1', 's'.repeat(32)))
  }
  assert.equal(app.rows.length, 0)
})
