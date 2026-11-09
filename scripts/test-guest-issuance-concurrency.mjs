import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/prisma/client.ts'
import * as policy from '../src/lib/guest-policy.ts'
import * as tokens from '../src/lib/guest-session-token.ts'

const url = process.env.TEST_DATABASE_URL
if (!url || new URL(url).pathname !== '/omniai_integration' || !new URL(url).searchParams.get('host')?.startsWith('/private/tmp/omniai-pg-test.')) throw new Error('Isolated TEST_DATABASE_URL required.')
const exports = {}
const source = await readFile(new URL('../src/lib/guest-sessions.ts', import.meta.url), 'utf8')
runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, {
  exports, require(name) {
    if (name === 'server-only') return {}
    if (name === '@/lib/guest-policy') return policy
    if (name === '@/lib/guest-session-token') return tokens
    throw new Error(name)
  },
})
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url, max: 8 }) })
const secret = randomBytes(32).toString('hex')
const identity = '192.0.2.23'
const ipHash = tokens.guestIpDigest(identity, secret)
const settings = { ...policy.DEFAULT_GUEST_POLICY, enabled: true, modelIds: ['fixture-model'], dailySpendLimitUsd: '1', dailyRequestsPerIp: 2 }
// Inject policy only: real global configuration is untouched. Locks, counts, session
// creation, transactions, and concurrent connections use actual Prisma/PostgreSQL.
const fixtureDb = { $transaction: (callback) => db.$transaction((tx) => callback({
  $queryRaw: tx.$queryRaw.bind(tx),
  guestSession: tx.guestSession,
  guestPolicy: { findUnique: async () => ({ settings }) },
}), { maxWait: 10_000, timeout: 10_000 }) }
try {
  const results = await Promise.allSettled(Array.from({ length: 8 }, () => exports.createLimitedGuestSession(fixtureDb, identity, secret)))
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 2)
  for (const result of results.filter((result) => result.status === 'rejected')) assert.match(result.reason.message, /GUEST_SESSION_LIMIT/)
  assert.equal(await db.guestSession.count({ where: { ipHash } }), 2)
  console.log('PASS: eight concurrent PostgreSQL transactions issue exactly two sessions for a network limit of two')
} finally {
  // Only this run's random-secret digest can match; existing sessions are preserved.
  await db.guestSession.deleteMany({ where: { ipHash } })
  await db.$disconnect()
}
