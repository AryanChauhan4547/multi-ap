// Real PostgreSQL + production preparation, reservation, parser and settlement.
// The provider stream is explicitly controlled fixture data, not live AI inference.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'
import { createRequire } from 'node:module'
import ts from 'typescript'
import * as zod from 'zod'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/prisma/client.ts'
const url = new URL(process.env.TEST_DATABASE_URL || process.env.DATABASE_URL || 'http://invalid')
if (url.pathname !== '/omniai_integration' || !url.searchParams.get('host')?.startsWith('/private/tmp/omniai-pg-test.')) throw new Error('Isolated TEST_DATABASE_URL required')
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.toString() }) })
const root = fileURLToPath(new URL('../', import.meta.url)), cache = new Map(), nativeRequire = createRequire(import.meta.url)
let providerCalls = 0, mode = 'complete'
function load(path) {
  if (cache.has(path)) return cache.get(path)
  const exports = {}; cache.set(path, exports)
  runInNewContext(ts.transpileModule(readFileSync(path, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, {
    exports, process, Buffer, Error, TextEncoder, TextDecoder, Response, ReadableStream, AbortController, AbortSignal, Date,
    require(name) {
      if (name === 'server-only') return {}
      if (name === 'zod') return zod
      if (name.startsWith('node:')) return nativeRequire(name)
      if (name === '@/lib/providers') return { getTextProvider: async () => ({ streamText: async (modelId, messages, _signal, cap) => {
        providerCalls++; assert.equal(modelId, 'qwen3.5-397b'); assert.equal(messages.length, 1); assert.equal(cap, 256)
        return new Response(`data: ${JSON.stringify({ model: 'Qwen3.5-397B-A17B', choices: [{ delta: { content: 'Controlled PostgreSQL fixture; not a real model response.' }, finish_reason: mode === 'complete' ? 'stop' : 'length' }], usage: { prompt_tokens: 5, completion_tokens: 10 } })}\n\ndata: [DONE]\n\n`)
      } }) }
      const target = name.startsWith('@/') ? resolve(root, 'src', name.slice(2)) : resolve(dirname(path), name)
      return load(target.endsWith('.ts') ? target : target + '.ts')
    },
  })
  return exports
}
const { createGuestSession } = load(resolve(root, 'src/lib/guest-sessions.ts'))
const { streamGuestTurn } = load(resolve(root, 'src/lib/guest-stream.ts'))
const { readGuestHistory } = load(resolve(root, 'src/lib/guest-history.ts'))
const { expireGuestHistory } = load(resolve(root, 'src/lib/guest-retention.ts'))
const rollback = new Error('ROLLBACK_GUEST_STREAM_FIXTURE')
try {
  await assert.rejects(db.$transaction(async (tx) => {
    const provider = await tx.provider.upsert({ where: { key: 'freellmapi' }, create: { key: 'freellmapi', name: 'Controlled guest fixture', status: 'OPERATIONAL' }, update: { status: 'OPERATIONAL' } })
    const model = await tx.aIModel.upsert({ where: { providerId_providerModelId: { providerId: provider.id, providerModelId: 'qwen3.5-397b' } }, create: { providerId: provider.id, providerModelId: 'qwen3.5-397b', displayName: 'Controlled guest fixture', status: 'OPERATIONAL', contextWindow: 8192, maxOutputTokens: 8192, inputPricePerMTok: '1', outputPricePerMTok: '2', capabilities: { text: true, streaming: true } }, update: { status: 'OPERATIONAL', contextWindow: 8192, maxOutputTokens: 8192, inputPricePerMTok: '1', outputPricePerMTok: '2' } })
    await tx.guestPolicy.upsert({ where: { id: 'global' }, create: { settings: {} }, update: {} })
    await tx.guestPolicy.update({ where: { id: 'global' }, data: { settings: { enabled: true, modelIds: [model.id], requestsPerSession: 2, dailyRequestsPerIp: 5, maxInputTokens: 1000, maxOutputTokens: 256, concurrentRequests: 1, sessionHours: 2, dailySpendLimitUsd: '1' } } })
    const secret = 'guest-stream-integration-secret-32-chars', identity = '192.0.2.80'
    const session = await createGuestSession(tx, identity, secret)
    const wrapper = { $transaction: (callback) => callback(tx), $executeRaw: tx.$executeRaw.bind(tx) }, credentials = { token: session.token, identity, secret }
    const firstBody = { modelId: model.id, requestId: 'guest-stream-integration-01', prompt: 'Fixture prompt' }
    const response = await streamGuestTurn(wrapper, credentials, firstBody), text = await response.text()
    assert.match(text, /"type":"done"/); assert.doesNotMatch(text, /"type":"error"/)
    const first = await tx.guestRequest.findUniqueOrThrow({ where: { requestId: firstBody.requestId } })
    assert.equal(first.status, 'finished'); assert.equal(first.actualUsd.toString(), '0.000025'); assert.equal(first.reservedUsd.toString(), '0.001512')
    assert.equal(first.prompt, firstBody.prompt); assert.match(first.responseText, /Controlled PostgreSQL fixture/); assert.equal(first.success, true)
    const ownHistory = await readGuestHistory(wrapper, credentials)
    assert.equal(ownHistory.messages.length, 1); assert.equal(ownHistory.remainingRequests, 1)
    await assert.rejects(readGuestHistory(wrapper, { ...credentials, identity: '192.0.2.81' }), /GUEST_SESSION_INVALID/)
    const other = await createGuestSession(tx, '192.0.2.81', secret)
    assert.equal((await readGuestHistory(wrapper, { token: other.token, identity: '192.0.2.81', secret })).messages.length, 0)
    await assert.rejects(streamGuestTurn(wrapper, { ...credentials, identity: '192.0.2.81' }, { ...firstBody, requestId: 'guest-stream-integration-02' }), /GUEST_SESSION_INVALID/)
    assert.equal(providerCalls, 1)
    mode = 'incomplete'
    const partial = await streamGuestTurn(wrapper, credentials, { ...firstBody, requestId: 'guest-stream-integration-02' })
    assert.match(await partial.text(), /GUEST_RESPONSE_INCOMPLETE/)
    assert.equal((await tx.guestRequest.findUniqueOrThrow({ where: { requestId: 'guest-stream-integration-02' } })).status, 'finished')
    const partialRow = await tx.guestRequest.findUniqueOrThrow({ where: { requestId: 'guest-stream-integration-02' } })
    assert.equal(partialRow.success, false); assert.match(partialRow.responseText, /Controlled PostgreSQL fixture/)
    await assert.rejects(streamGuestTurn(wrapper, credentials, { ...firstBody, requestId: 'guest-stream-integration-03' }), /GUEST_REQUEST_LIMIT/)
    assert.equal(providerCalls, 2)
    assert.equal((await tx.guestSession.findUniqueOrThrow({ where: { id: session.sessionId } })).requestCount, 2)
    // Content on active sessions must survive even if PostgreSQL's timezone is not UTC.
    await tx.$executeRawUnsafe("SET LOCAL TIME ZONE 'Asia/Kolkata'")
    await expireGuestHistory(wrapper)
    assert.equal((await tx.guestRequest.findUniqueOrThrow({ where: { id: first.id } })).prompt, firstBody.prompt)
    await tx.guestSession.update({ where: { id: session.sessionId }, data: { expiresAt: new Date(Date.now() - 1000) } })
    await assert.rejects(readGuestHistory(wrapper, credentials), /GUEST_SESSION_INVALID/)
    assert.equal(await expireGuestHistory(wrapper), 2)
    const expired = await tx.guestRequest.findUniqueOrThrow({ where: { id: first.id } })
    assert.equal(expired.prompt, null); assert.equal(expired.responseText, null); assert.equal(expired.actualUsd.toString(), '0.000025'); assert.equal(expired.outputTokens, 10)
    throw rollback
  }, { timeout: 20000 }), (error) => error === rollback)
  console.log('PASS: real PostgreSQL guest streaming/accounting, temporary success/partial history, network/session isolation, quotas, expiry denial and timezone-safe content erasure with retained ledger; controlled inference fixtures rolled back')
} finally { await db.$disconnect() }
