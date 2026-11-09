// Isolated real PostgreSQL conversion/race tests. No external AI or browser cookies.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'
import { createRequire } from 'node:module'
import ts from 'typescript'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/prisma/client.ts'
import { newGuestToken, hashGuestToken, guestIpDigest } from '../src/lib/guest-session-token.ts'
const url = new URL(process.env.TEST_DATABASE_URL || process.env.DATABASE_URL || 'http://invalid')
if (url.pathname !== '/omniai_integration' || !url.searchParams.get('host')?.startsWith('/private/tmp/omniai-pg-test.')) throw new Error('Isolated TEST_DATABASE_URL required')
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.toString() }) })
const root = fileURLToPath(new URL('../', import.meta.url)), cache = new Map(), nativeRequire = createRequire(import.meta.url)
function load(path) {
  if (cache.has(path)) return cache.get(path)
  const exports = {}; cache.set(path, exports)
  runInNewContext(ts.transpileModule(readFileSync(path, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, {
    exports, Buffer, Error, Date, Set,
    require(name) { if (name === 'server-only') return {}; if (name.startsWith('node:')) return nativeRequire(name); const target = name.startsWith('@/') ? resolve(root, 'src', name.slice(2)) : resolve(dirname(path), name); return load(target.endsWith('.ts') ? target : target + '.ts') },
  })
  return exports
}
const { convertGuestHistory } = load(resolve(root, 'src/lib/guest-conversion.ts'))
const secret = 'guest-conversion-fixture-secret-32-chars', identity = '192.0.2.91'
const userIds = [], sessionIds = [], fixturePrefix = randomUUID()
async function newSession() {
  const token = newGuestToken(), row = await db.guestSession.create({ data: { tokenHash: hashGuestToken(token), ipHash: guestIpDigest(identity, secret), expiresAt: new Date(Date.now() + 3600000) } })
  sessionIds.push(row.id)
  return { id: row.id, token }
}
async function turn(session, complete = true) {
  return db.guestRequest.create({ data: { requestId: `${fixturePrefix}-${randomUUID()}`, sessionId: session.id, modelId: 'deleted-controlled-model-fixture', reservedUsd: '0.001', actualUsd: '0.0005', status: 'finished', prompt: 'Controlled guest import prompt; not user data.', responseText: 'Controlled reply fixture; not live AI.', success: complete, errorCode: complete ? null : 'GUEST_RESPONSE_INCOMPLETE', completedAt: new Date() } })
}
try {
  for (let index = 0; index < 2; index++) {
    const user = await db.user.create({ data: { email: `${fixturePrefix}-${index}@example.invalid`, emailVerified: new Date() } }); userIds.push(user.id)
  }
  const session = await newSession(), credentials = { token: session.token, identity, secret, userId: userIds[0] }
  await turn(session); await turn(session, false)
  await db.user.update({ where: { id: userIds[0] }, data: { emailVerified: null } })
  await assert.rejects(convertGuestHistory(db, credentials), /GUEST_ACCOUNT_UNAVAILABLE/)
  assert.equal(await db.conversation.count({ where: { userId: { in: userIds } } }), 0)
  await db.user.update({ where: { id: userIds[0] }, data: { emailVerified: new Date() } })
  await assert.rejects(convertGuestHistory(db, { ...credentials, identity: '192.0.2.92' }), /GUEST_SESSION_INVALID/)
  await db.guestSession.update({ where: { id: session.id }, data: { expiresAt: new Date(Date.now() - 1000) } })
  await assert.rejects(convertGuestHistory(db, credentials), /GUEST_SESSION_INVALID/)
  await db.guestSession.update({ where: { id: session.id }, data: { expiresAt: new Date(Date.now() + 3600000) } })
  const pending = await db.guestRequest.create({ data: { requestId: `${fixturePrefix}-pending`, sessionId: session.id, modelId: 'fixture', reservedUsd: '0.001' } })
  await assert.rejects(convertGuestHistory(db, credentials), /GUEST_GENERATION_ACTIVE/)
  await db.guestRequest.update({ where: { id: pending.id }, data: { status: 'finished' } })
  const contenders = await Promise.allSettled(userIds.map((userId) => convertGuestHistory(db, { ...credentials, userId })))
  assert.equal(contenders.filter((result) => result.status === 'fulfilled').length, 1)
  const winner = contenders.findIndex((result) => result.status === 'fulfilled'), loser = 1 - winner
  const imported = contenders[winner].value
  assert.equal(imported.conversationIds.length, 2)
  assert.equal(await db.conversation.count({ where: { userId: userIds[loser] } }), 0)
  const conversations = await db.conversation.findMany({ where: { id: { in: imported.conversationIds }, userId: userIds[winner] }, include: { messages: { orderBy: { createdAt: 'asc' } } } })
  assert.equal(conversations.length, 2)
  for (const conversation of conversations) { assert.equal(conversation.messages.length, 2); assert.equal(conversation.messages[0].role, 'USER'); assert.equal(conversation.messages[1].role, 'ASSISTANT'); assert.equal(conversation.messages[0].modelId, null) }
  assert.equal(conversations.filter((row) => row.messages[1].isComplete).length, 1)
  const replay = await convertGuestHistory(db, { ...credentials, userId: userIds[winner] })
  assert.equal(replay.alreadyImported, true); assert.equal(replay.conversationIds.length, 2)
  await assert.rejects(convertGuestHistory(db, { ...credentials, userId: userIds[loser] }), /GUEST_SESSION_INVALID/)
  assert.equal((await db.guestSession.findUniqueOrThrow({ where: { id: session.id } })).blocked, true)
  assert.equal((await db.guestRequest.aggregate({ where: { sessionId: session.id }, _sum: { reservedUsd: true } }))._sum.reservedUsd.toString(), '0.003')
  await db.conversation.delete({ where: { id: imported.conversationIds[0] } })
  assert.equal((await convertGuestHistory(db, { ...credentials, userId: userIds[winner] })).conversationIds.length, 1)
  assert.equal(await db.auditLog.count({ where: { actorId: userIds[winner], action: 'GUEST_HISTORY_IMPORTED', targetId: session.id } }), 1)
  const atomicSession = await newSession(); await turn(atomicSession)
  const failingDb = { $transaction: (callback) => db.$transaction((tx) => callback(new Proxy(tx, { get(target, key) { return key === 'auditLog' ? { create: async () => { throw new Error('CONTROLLED_AUDIT_FAILURE') } } : Reflect.get(target, key) } }))) }
  const atomicInput = { ...credentials, token: atomicSession.token, userId: userIds[loser] }
  await assert.rejects(convertGuestHistory(failingDb, atomicInput), /CONTROLLED_AUDIT_FAILURE/)
  assert.equal(await db.conversation.count({ where: { userId: userIds[loser] } }), 0)
  const unchanged = await db.guestSession.findUniqueOrThrow({ where: { id: atomicSession.id } })
  assert.equal(unchanged.blocked, false); assert.equal(unchanged.convertedAt, null)
  assert.equal((await convertGuestHistory(db, atomicInput)).conversationIds.length, 1)
  console.log('PASS: PostgreSQL guest conversion identity/expiry, one-winner race, replay, partial/deleted history and retained ledger; forced audit failure rolls back the entire import and permits safe retry')
} finally {
  // Only uniquely created integration fixtures are removed.
  await db.auditLog.deleteMany({ where: { actorId: { in: userIds }, action: 'GUEST_HISTORY_IMPORTED' } })
  await db.guestRequest.deleteMany({ where: { sessionId: { in: sessionIds } } })
  await db.guestSession.deleteMany({ where: { id: { in: sessionIds } } })
  await db.user.deleteMany({ where: { id: { in: userIds } } })
  await db.$disconnect()
}
