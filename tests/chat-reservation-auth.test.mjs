import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import ts from 'typescript'
import * as access from '../src/lib/access-control.ts'
import * as accounting from '../src/lib/chat-accounting.ts'
import * as history from '../src/lib/chat-history.ts'
import * as capabilities from '../src/lib/model-capabilities.ts'
import * as attachments from '../src/lib/chat-attachments.ts'
import * as settings from '../src/lib/chat-settings.ts'
import * as lineup from '../src/lib/flagship-models.ts'

const verified = { email: 'owner@example.com', emailVerified: new Date(), role: 'SUPER_ADMIN', isActive: true, billingExempt: true }

async function loadReservation() {
  const accountSource = await readFile(new URL('../src/lib/generation-account.ts', import.meta.url), 'utf8')
  const accountExports = {}
  runInNewContext(ts.transpileModule(accountSource, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText, {
    exports: accountExports,
    require(name) {
      if (name === 'server-only') return {}
      if (name === '@/lib/access-control') return { isOwnerAccount: (user) => access.isOwnerAccount(user, 'owner@example.com') }
      throw new Error(`Unexpected dependency: ${name}`)
    },
  })
  const source = await readFile(new URL('../src/lib/usage-quota.ts', import.meta.url), 'utf8')
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText
  const exports = {}
  runInNewContext(compiled, {
    exports,
    require(name) {
      if (name === 'server-only') return {}
      if (name === '@/lib/access-control') return { ...access, isOwnerAccount: (user) => access.isOwnerAccount(user, 'owner@example.com') }
      if (name === '@/lib/generation-account') return accountExports
      if (name === '@/lib/chat-accounting') return accounting
      if (name === '@/lib/chat-history') return history
      if (name === './chat-attachments.ts') return attachments
      if (name === './chat-settings.ts') return settings
      if (name === './flagship-models.ts') return lineup
      if (name === '@/lib/model-capabilities') return capabilities
      if (name === '@/lib/providers/types') return { TEXT_PROVIDER_KEYS: ['openai'] }
      if (name === '@/lib/generation-recovery') return { recoverInterruptedGenerations: async () => 0 }
      throw new Error(`Unexpected dependency: ${name}`)
    },
  })
  return { ...exports, ...accountExports }
}

for (const [label, persisted] of [
  ['missing', null],
  ['disabled', { ...verified, isActive: false }],
  ['unverified', { ...verified, emailVerified: null }],
  ['owner role removed', { ...verified, role: 'USER' }],
]) {
  test(`chat rejects stale authenticated state when persisted account is ${label}`, async () => {
    const { reserveChatRequest, EntitlementError, GenerationAccountError } = await loadReservation()
    const calls = []
    const tx = {
      $queryRaw: async (query) => { calls.push(query.join('?')); return [] },
      user: { findUnique: async () => { calls.push('read-account'); return persisted } },
      usageRecord: { findUnique: async () => null },
      usageReservation: { findUnique: async () => null },
      conversation: { create: async () => { calls.push('conversation'); return { id: 'conversation' } } },
      message: { findMany: async () => [], create: async () => { throw new Error('Must not persist a prompt') } },
      subscription: { findFirst: async () => null },
    }
    const db = {
      aIModel: { findFirst: async () => ({ id: 'model', providerModelId: 'gpt-6.2-astra', provider: { key: 'openai' }, capabilities: {}, contextWindow: null, maxOutputTokens: 100 }) },
      $transaction: async (callback) => callback(tx),
    }
    await assert.rejects(reserveChatRequest(db, {
      user: { ...verified, id: 'user', subscriptions: [] },
      requestId: 'request', modelId: 'model', modelKey: 'openai:gpt-6.2-astra', prompt: 'question', maxOutputTokens: 100,
    }), (error) => error instanceof (label === 'owner role removed' ? EntitlementError : GenerationAccountError))
    assert.match(calls[0], /FOR UPDATE/)
    assert.equal(calls[2], 'read-account')
    if (label !== 'owner role removed') assert.equal(calls.includes('conversation'), false)
  })
}

test('shared generation account check derives owner exemption only from the locked persisted identity', async () => {
  const { lockGenerationAccount } = await loadReservation()
  for (const [account, expectedOwner] of [
    [verified, true],
    [{ ...verified, role: 'USER' }, false],
    [{ ...verified, email: 'other@example.com' }, false],
  ]) {
    const calls = []
    const tx = {
      $queryRaw: async (query) => calls.push(query.join('?')),
      user: { findUnique: async () => { calls.push('read-account'); return account } },
    }
    assert.equal((await lockGenerationAccount(tx, 'user')).owner, expectedOwner)
    assert.match(calls[0], /FOR UPDATE/)
    assert.match(calls[1], /pg_advisory_xact_lock/)
    assert.equal(calls[2], 'read-account')
  }
})

test('image chat reserves image units and persists attachments without putting base64 into the text prompt', async () => {
  const { reserveChatRequest, QuotaExceededError } = await loadReservation()
  const image = { kind: 'image', name: 'photo.jpg', mimeType: 'image/jpeg', data: 'YWJj' }
  let allowance = 9000n
  let saved, reservation
  const tx = {
    $queryRaw: async () => [],
    user: { findUnique: async () => ({ ...verified, role: 'USER' }) },
    usageRecord: { findUnique: async () => null, aggregate: async () => ({ _sum: { billableUnits: 0n } }) },
    usageReservation: { findUnique: async () => null, aggregate: async () => ({ _sum: { reservedUnits: 0n } }), create: async ({ data }) => { reservation = data } },
    conversation: { create: async () => ({ id: 'conversation' }) },
    message: { findMany: async () => [], create: async ({ data }) => { saved = data; return { id: 'message' } } },
    subscription: { findFirst: async () => ({ plan: { monthlyTokenAllowance: allowance, featureEntitlements: { features: ['chat'], modelIds: ['gemini:gemini-4-argon'] } } }) },
  }
  const db = {
    aIModel: { findFirst: async () => ({ id: 'model', providerModelId: 'gemini-4-argon', provider: { key: 'gemini' }, capabilities: {}, contextWindow: 8192, maxOutputTokens: 1024 }) },
    $transaction: async (callback) => callback(tx),
  }
  const input = { user: { ...verified, id: 'user', role: 'USER', subscriptions: [] }, requestId: 'request', modelId: 'model', modelKey: 'gemini:gemini-4-argon', prompt: '', attachments: [image], maxOutputTokens: 1024 }
  const result = await reserveChatRequest(db, input)
  assert.equal(result.mediaTokens, 4096)
  assert.equal(reservation.estimatedInputTokens, 4096n)
  assert.ok(reservation.reservedUnits >= 4096n + 1024n)
  assert.equal(saved.content, '')
  assert.deepEqual(saved.attachments, [image])
  allowance = 3000n
  saved = null
  await assert.rejects(reserveChatRequest(db, input), QuotaExceededError)
  assert.equal(saved, null, 'Over-quota request must not persist its prompt or attachments')
})

test('continuation uses the owned latest partial, retains quota checks, and rejects stale or wrong-model sources', async () => {
  const { reserveChatRequest, EntitlementError, ConversationNotFoundError } = await loadReservation()
  let latest = { id: 'partial', role: 'ASSISTANT', modelId: 'model', content: 'First half of the answer', isComplete: false }
  const originalPartial = { ...latest }
  let owned = true, saved
  const tx = {
    $queryRaw: async () => [], user: { findUnique: async () => verified },
    usageRecord: { findUnique: async () => null },
    usageReservation: { findUnique: async () => null, findFirst: async () => null, create: async () => {} },
    conversation: { findFirst: async ({ where }) => { assert.equal(where.userId, 'user'); return owned ? { id: 'conversation' } : null } },
    message: {
      findMany: async () => [{ id: 'question', role: 'USER', content: 'Explain databases', createdAt: new Date(), isComplete: true }],
      findFirst: async ({ where }) => where.id ? originalPartial : latest,
      create: async ({ data }) => { saved = data; return { id: 'continuation-user' } },
    },
  }
  const db = { aIModel: { findFirst: async () => ({ id: 'model', providerModelId: 'gpt-6.2-astra', provider: { key: 'openai' }, capabilities: {}, contextWindow: 32000, maxOutputTokens: 16384 }) }, $transaction: async (callback) => callback(tx) }
  const input = { user: { ...verified, id: 'user', subscriptions: [] }, requestId: 'request', modelId: 'model', modelKey: 'openai:gpt-6.2-astra', prompt: 'arbitrary text must not replace continuation instruction', conversationId: 'conversation', continuationMessageId: 'partial', maxOutputTokens: 8192 }
  const result = await reserveChatRequest(db, input)
  assert.ok(result.history.some((message) => message.role === 'assistant' && message.content === latest.content))
  assert.equal(result.maxOutputTokens, 8192)
  assert.equal(result.prompt, settings.CONTINUATION_PROMPT)
  assert.equal(saved.continuationOfId, 'partial')
  for (const change of [{ id: 'newer' }, { modelId: 'other-model' }, { isComplete: true }, { role: 'USER' }]) {
    const previous = latest; latest = { ...latest, ...change }; saved = null
    await assert.rejects(reserveChatRequest(db, input), EntitlementError)
    assert.equal(saved, null)
    latest = previous
  }
  latest = { id: 'retry-user', role: 'USER', content: settings.CONTINUATION_PROMPT, continuationOfId: 'partial', isComplete: true }
  const retried = await reserveChatRequest(db, input)
  assert.equal(retried.history.filter((item) => item.content === originalPartial.content).length, 1)
  owned = false
  await assert.rejects(reserveChatRequest(db, input), ConversationNotFoundError)
})
