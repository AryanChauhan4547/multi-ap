import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/prisma/client.ts'
import * as policy from '../src/lib/guest-policy.ts'
import * as tokens from '../src/lib/guest-session-token.ts'
import * as costs from '../src/lib/provider-cost.ts'

const url = process.env.TEST_DATABASE_URL
if (!url || new URL(url).pathname !== '/omniai_integration' || !new URL(url).searchParams.get('host')?.startsWith('/private/tmp/omniai-pg-test.')) throw new Error('Isolated TEST_DATABASE_URL required.')
async function load(path, dependencies) {
  const exports = {}
  const source = await readFile(new URL(path, import.meta.url), 'utf8')
  runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, {
    exports, Date, require(name) { if (name === 'server-only') return {}; if (name in dependencies) return dependencies[name]; throw new Error(name) },
  })
  return exports
}
const sessions = await load('../src/lib/guest-sessions.ts', { '@/lib/guest-policy': policy, '@/lib/guest-session-token': tokens })
const reservations = await load('../src/lib/guest-reservations.ts', { '@/lib/guest-sessions': sessions, '@/lib/provider-cost': costs })
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) })
const rollback = new Error('ROLLBACK_FIXTURES')
try {
  await assert.rejects(db.$transaction(async (tx) => {
    const provider = await tx.provider.create({ data: { key: 'reservation-integration-fixture', name: 'Fixture', status: 'OPERATIONAL' } })
    const model = await tx.aIModel.create({ data: { providerId: provider.id, providerModelId: 'fixture', displayName: 'Fixture', contextWindow: 8192, maxOutputTokens: 2048, inputPricePerMTok: '1', outputPricePerMTok: '1', status: 'OPERATIONAL' } })
    const settings = { ...policy.DEFAULT_GUEST_POLICY, enabled: true, modelIds: [model.id], dailySpendLimitUsd: '0.001256' }
    await tx.guestPolicy.upsert({ where: { id: 'global' }, create: { settings }, update: { settings } })
    const secret = 'integration-guest-reservation-secret-32-chars'
    const session = await sessions.createGuestSession(tx, '192.0.2.1', secret)
    const [{ now }] = await tx.$queryRaw`SELECT clock_timestamp() AT TIME ZONE 'UTC' AS now`
    assert.ok(Math.abs(now.getTime() - Date.now()) < 5000, 'UTC raw clock must preserve the instant on non-UTC PostgreSQL servers.')
    const wrapper = { $transaction: (callback) => callback(tx), guestRequest: tx.guestRequest }
    const input = { token: session.token, identity: '192.0.2.1', secret, modelId: model.id, requestId: 'reservation-fixture-01', inputTokens: 10 }
    await assert.rejects(reservations.reserveGuestRequest(wrapper, { ...input, inputTokens: 1001 }), /GUEST_INPUT_LIMIT/)
    await assert.rejects(reservations.reserveGuestRequest(wrapper, { ...input, modelId: 'other' }), /GUEST_MODEL_DENIED/)
    const first = await reservations.reserveGuestRequest(wrapper, input)
    assert.equal(first.reservedUsd, '0.001256')
    await assert.rejects(reservations.reserveGuestRequest(wrapper, { ...input, requestId: 'reservation-fixture-02' }), /GUEST_CONCURRENCY_LIMIT/)
    assert.equal((await reservations.finishGuestRequest(wrapper, first.id, 'other-session')).count, 0)
    assert.equal((await reservations.finishGuestRequest(wrapper, first.id, session.sessionId)).count, 1)
    assert.equal((await reservations.finishGuestRequest(wrapper, first.id, session.sessionId)).count, 0)
    await assert.rejects(reservations.reserveGuestRequest(wrapper, { ...input, requestId: 'reservation-fixture-02' }), /GUEST_SPEND_LIMIT/)
    assert.equal((await tx.guestSession.findUnique({ where: { id: session.sessionId } })).requestCount, 1)
    assert.equal(await tx.guestRequest.count({ where: { sessionId: session.sessionId } }), 1)
    await tx.guestPolicy.update({ where: { id: 'global' }, data: { settings: { ...settings, dailySpendLimitUsd: '1', requestsPerSession: 1 } } })
    await assert.rejects(reservations.reserveGuestRequest(wrapper, { ...input, requestId: 'reservation-fixture-03' }), /GUEST_REQUEST_LIMIT/)
    await tx.guestPolicy.update({ where: { id: 'global' }, data: { settings: { ...settings, dailySpendLimitUsd: '1', dailyRequestsPerIp: 1 } } })
    const rotated = await sessions.createGuestSession(tx, input.identity, secret)
    await assert.rejects(reservations.reserveGuestRequest(wrapper, { ...input, token: rotated.token, requestId: 'reservation-rotated-01' }), /GUEST_NETWORK_LIMIT/)
    assert.equal((await tx.guestSession.findUnique({ where: { id: rotated.sessionId } })).requestCount, 0)
    const independent = await sessions.createGuestSession(tx, '192.0.2.2', secret)
    const independentInput = { ...input, token: independent.token, identity: '192.0.2.2', requestId: 'reservation-independent-01' }
    await tx.aIModel.update({ where: { id: model.id }, data: { inputPricePerMTok: null } })
    await assert.rejects(reservations.reserveGuestRequest(wrapper, independentInput), /GUEST_MODEL_UNAVAILABLE/)
    await tx.aIModel.update({ where: { id: model.id }, data: { inputPricePerMTok: '1' } })
    const second = await reservations.reserveGuestRequest(wrapper, independentInput)
    assert.equal(second.reservedUsd, first.reservedUsd)
    await assert.rejects(reservations.finishGuestRequest(wrapper, second.id, independent.sessionId, '-1'), /GUEST_INVALID_COST/)
    assert.equal((await reservations.finishGuestRequest(wrapper, second.id, independent.sessionId, '1')).count, 1)
    assert.equal((await tx.guestRequest.findUnique({ where: { id: second.id } })).actualUsd.toString(), '1')
    const overrunSession = await sessions.createGuestSession(tx, '192.0.2.3', secret)
    await assert.rejects(reservations.reserveGuestRequest(wrapper, { ...input, token: overrunSession.token, identity: '192.0.2.3', requestId: 'reservation-overrun-01' }), /GUEST_SPEND_LIMIT/)
    assert.equal((await tx.guestSession.findUnique({ where: { id: independent.sessionId } })).requestCount, 1)
    await tx.guestPolicy.update({ where: { id: 'global' }, data: { settings: { ...settings, enabled: false } } })
    await assert.rejects(reservations.reserveGuestRequest(wrapper, { ...independentInput, requestId: 'reservation-disabled-01' }), /GUEST_MODE_DISABLED/)
    throw rollback
  }, { timeout: 15_000 }), (error) => error === rollback)
  console.log('PASS: PostgreSQL guest reservation, exact spending boundary, input/model/session/concurrency limits, scoped idempotent finish; fixtures rolled back')
} finally { await db.$disconnect() }
