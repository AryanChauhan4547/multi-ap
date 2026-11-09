import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/prisma/client.ts'
import * as policy from '../src/lib/guest-policy.ts'
import * as tokens from '../src/lib/guest-session-token.ts'

const url = process.env.TEST_DATABASE_URL
if (!url || new URL(url).pathname !== '/omniai_integration' || !new URL(url).searchParams.get('host')?.startsWith('/private/tmp/omniai-pg-test.')) throw new Error('Isolated TEST_DATABASE_URL required.')
const source = await readFile(new URL('../src/lib/guest-sessions.ts', import.meta.url), 'utf8')
const exports = {}
runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, {
  exports, require(name) {
    if (name === 'server-only') return {}
    if (name === '@/lib/guest-policy') return policy
    if (name === '@/lib/guest-session-token') return tokens
    throw new Error(name)
  },
})
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) })
const rollback = new Error('ROLLBACK_TEST_FIXTURES')
try {
  await assert.rejects(db.$transaction(async (tx) => {
    const settings = { ...policy.DEFAULT_GUEST_POLICY, enabled: true, modelIds: ['fixture-model'], dailySpendLimitUsd: '0.25' }
    await tx.guestPolicy.upsert({ where: { id: 'global' }, create: { settings }, update: { settings } })
    const now = new Date()
    const secret = 'integration-only-secret-material-32-characters'
    const issued = await exports.createGuestSession(tx, '127.0.0.1', secret, now)
    assert.equal((await exports.findGuestSession(tx, issued.token, '127.0.0.1', secret, now)).id, issued.sessionId)
    assert.equal(await exports.findGuestSession(tx, issued.token, '127.0.0.2', secret, now), null)
    assert.equal(await exports.findGuestSession(tx, issued.token, '127.0.0.1', secret, issued.expiresAt), null)
    const stored = await tx.guestSession.findUnique({ where: { id: issued.sessionId } })
    assert.equal(stored.tokenHash, tokens.hashGuestToken(issued.token))
    assert.equal(stored.ipHash, tokens.guestIpDigest('127.0.0.1', secret))
    await tx.guestSession.update({ where: { id: issued.sessionId }, data: { blocked: true } })
    assert.equal(await exports.findGuestSession(tx, issued.token, '127.0.0.1', secret, now), null)
    await tx.guestPolicy.update({ where: { id: 'global' }, data: { settings: { ...settings, dailyRequestsPerIp: 1 } } })
    // Reuse the rollback-only outer transaction while executing production SQL and persistence.
    const isolated = { $transaction: (callback) => callback(tx) }
    await exports.createLimitedGuestSession(isolated, '127.0.0.3', secret)
    await assert.rejects(exports.createLimitedGuestSession(isolated, '127.0.0.3', secret), /GUEST_SESSION_LIMIT/)
    await exports.createLimitedGuestSession(isolated, '127.0.0.4', secret)
    await tx.guestPolicy.update({ where: { id: 'global' }, data: { settings: { ...settings, enabled: false } } })
    await assert.rejects(exports.createGuestSession(tx, '127.0.0.1', secret, now), /GUEST_MODE_DISABLED/)
    assert.equal(await exports.findGuestSession(tx, issued.token, '127.0.0.1', secret, now), null)
    throw rollback
  }, { timeout: 15_000 }), (error) => error === rollback)
  console.log('PASS: PostgreSQL guest creation, lookup, isolation, expiry, blocking, issuance locking/limits, disablement; fixtures rolled back')
} finally { await db.$disconnect() }
