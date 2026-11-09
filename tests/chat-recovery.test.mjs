import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import ts from 'typescript'
import { estimateTokenUnits } from '../src/lib/chat-accounting.ts'

async function loadRecovery() {
  const source = await readFile(new URL('../src/lib/chat-recovery.ts', import.meta.url), 'utf8')
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText
  const exports = {}
  runInNewContext(compiled, {
    exports,
    require(name) {
      if (name === 'server-only') return {}
      if (name === '@/generated/prisma/client') return { Prisma: {} }
      if (name === '@/lib/chat-accounting') return { estimateTokenUnits }
      if (name === '@/lib/access-control') return { isOwnerAccount: () => false }
      if (name === '@/lib/provider-cost') return { estimateProviderTokenCost: () => null }
      throw new Error(`Unexpected dependency: ${name}`)
    },
  })
  return exports.recoverStaleChatRequests
}

for (const estimatedInputTokens of [null, 123n, 0n]) {
test(`chat recovery preserves input estimate ${estimatedInputTokens} and leaves other request types untouched`, async () => {
  const recover = await loadRecovery()
  const now = new Date('2026-11-07T12:00:00Z')
  const rows = ['chat', 'comparison', 'consensus'].map((kind) => ({
    requestId: kind,
    userId: 'user',
    conversationId: kind === 'chat' ? 'conversation' : null,
    expiresAt: new Date(now.getTime() - 1000),
    createdAt: new Date(now.getTime() - 600_000),
    userMessageId: kind === 'chat' ? 'message' : null,
    userMessage: kind === 'chat' ? { content: 'question' } : null,
    estimatedInputTokens,
    providerKey: 'openai', providerModelId: 'model', modelId: 'model', model: null, user: {},
  }))
  const usage = []
  const changedMessages = []
  const matches = (row, where) => row.userId === where.userId && row.expiresAt <= where.expiresAt.lte &&
    (!where.requestId || row.requestId === where.requestId) &&
    (!where.conversationId || row.conversationId !== where.conversationId.not)
  const tx = {
    $queryRaw: async () => [],
    usageReservation: {
      findMany: async ({ where }) => rows.filter((row) => matches(row, where)),
      findFirst: async ({ where }) => rows.find((row) => matches(row, where)),
      delete: async ({ where }) => rows.splice(rows.findIndex((row) => row.requestId === where.requestId), 1),
    },
    usageRecord: {
      findUnique: async ({ where }) => usage.find((row) => row.requestId === where.requestId),
      create: async ({ data }) => usage.push(data),
    },
    message: { updateMany: async ({ where }) => changedMessages.push(where.id) },
  }
  const db = { ...tx, $transaction: async (callback) => callback(tx) }
  assert.equal(await recover(db, 'user', now), 1)
  assert.deepEqual(rows.map((row) => row.requestId), ['comparison', 'consensus'])
  assert.deepEqual(changedMessages, ['message'])
  assert.equal(usage.length, 1)
  assert.equal(usage[0].requestId, 'chat')
  const expectedInput = estimatedInputTokens ?? estimateTokenUnits('question')
  assert.equal(usage[0].inputTokens, expectedInput)
  assert.equal(usage[0].billableUnits, expectedInput)
  assert.equal(usage[0].tokenCountsEstimated, true)
  assert.equal(await recover(db, 'user', now), 0)
  assert.equal(usage.length, 1)
})
}
