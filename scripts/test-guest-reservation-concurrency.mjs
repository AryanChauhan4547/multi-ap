import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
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
  runInNewContext(ts.transpileModule(await readFile(new URL(path, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, {
    exports, Date, require(name) { if (name === 'server-only') return {}; if (name in dependencies) return dependencies[name]; throw new Error(name) },
  })
  return exports
}
const sessions = await load('../src/lib/guest-sessions.ts', { '@/lib/guest-policy': policy, '@/lib/guest-session-token': tokens })
const reservations = await load('../src/lib/guest-reservations.ts', { '@/lib/guest-sessions': sessions, '@/lib/provider-cost': costs })
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url, max: 8 }) })
const fixture = randomUUID()
const secret = randomUUID()
const sessionIds = []
let provider
try {
  assert.equal(await db.guestRequest.count(), 0, 'Requires an integration database without existing guest requests; never clears existing data.')
  provider = await db.provider.create({ data: { key: fixture, name: 'Concurrency fixture', status: 'OPERATIONAL' } })
  const model = await db.aIModel.create({ data: { providerId: provider.id, providerModelId: 'fixture', displayName: 'Fixture', contextWindow: 8192, maxOutputTokens: 2048, inputPricePerMTok: '1', outputPricePerMTok: '1', status: 'OPERATIONAL' } })
  const settings = { ...policy.DEFAULT_GUEST_POLICY, enabled: true, modelIds: [model.id], dailySpendLimitUsd: '0.002512' }
  const policyDelegate = { findUnique: async () => ({ settings }) }
  // Inject only policy. All model/session reads, budget sums, writes and locks are real.
  const wrapper = { $transaction: (callback) => db.$transaction((tx) => callback({
    $queryRaw: tx.$queryRaw.bind(tx), guestPolicy: policyDelegate,
    guestSession: tx.guestSession, guestRequest: tx.guestRequest, aIModel: tx.aIModel,
  }), { maxWait: 15000, timeout: 15000 }) }
  const inputs = []
  for (let i = 0; i < 8; i++) {
    const identity = `192.0.2.${i + 1}`
    const session = await sessions.createGuestSession({ guestPolicy: policyDelegate, guestSession: db.guestSession }, identity, secret)
    sessionIds.push(session.sessionId)
    inputs.push({ identity, secret, token: session.token, modelId: model.id, requestId: `${fixture}-${i}`, inputTokens: 10 })
  }
  const results = await Promise.allSettled(inputs.map((input) => reservations.reserveGuestRequest(wrapper, input)))
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 2)
  for (const result of results.filter((result) => result.status === 'rejected')) assert.match(result.reason.message, /GUEST_SPEND_LIMIT/)
  const sum = await db.guestRequest.aggregate({ where: { sessionId: { in: sessionIds } }, _sum: { reservedUsd: true } })
  assert.equal(sum._sum.reservedUsd.toString(), '0.002512')
  const counters = await db.guestSession.aggregate({ where: { id: { in: sessionIds } }, _sum: { requestCount: true } })
  assert.equal(counters._sum.requestCount, 2)
  console.log('PASS: eight concurrent reservations across eight networks admit exactly two, enforce exact global cap, and increment only successful counters')
} finally {
  await db.guestRequest.deleteMany({ where: { sessionId: { in: sessionIds } } })
  await db.guestSession.deleteMany({ where: { id: { in: sessionIds } } })
  if (provider) await db.provider.delete({ where: { id: provider.id } })
  await db.$disconnect()
}
