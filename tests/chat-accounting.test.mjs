import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import test from 'node:test'
import { estimateFailedRequestUsage, estimateTokenUnits, resolveChatUsage, upperBoundTokenUnits } from '../src/lib/chat-accounting.ts'

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')

test('chat accounting preserves provider-reported token details', () => {
  assert.deepEqual(resolveChatUsage('prompt', 'answer', {
    inputTokens: 17,
    outputTokens: 8,
    cachedInputTokens: 4,
    reasoningTokens: 2,
  }), {
    inputTokens: 17n,
    outputTokens: 8n,
    cachedInputTokens: 4n,
    reasoningTokens: 2n,
    estimated: false,
  })
})

test('chat accounting estimates UTF-8 token counts only when provider usage is unavailable', () => {
  const result = resolveChatUsage('🙂', 'text')
  assert.deepEqual(result, {
    inputTokens: 1n,
    outputTokens: 1n,
    cachedInputTokens: null,
    reasoningTokens: null,
    estimated: true,
  })
})

test('quota reservation upper bound counts UTF-8 bytes and message framing', () => {
  assert.equal(upperBoundTokenUnits(['🙂', '你好']), 4n + 8n + 6n + 8n)
})

test('estimated usage stays separate from conservative quota reservation', () => {
  assert.equal(estimateTokenUnits('🙂'.repeat(10)), 10n)
  assert.ok(upperBoundTokenUnits(['🙂'.repeat(10)]) > estimateTokenUnits('🙂'.repeat(10)))
})

test('failed provider startup records estimated prompt input and zero output', () => {
  assert.deepEqual(estimateFailedRequestUsage('🙂'.repeat(8)), {
    inputTokens: 8n,
    outputTokens: 0n,
    cachedInputTokens: null,
    reasoningTokens: null,
    estimated: true,
  })
})

test('chat accounting fallbacks never release quota outside the settlement transaction', async () => {
  const route = await readFile(resolve(repositoryRoot, 'src/app/api/chat/route.ts'), 'utf8')
  assert.doesNotMatch(route, /\.catch\(async\s*\(\)\s*=>\s*\{\s*await db\.usageReservation\.deleteMany/)
})

test('chat prevents overlapping generation in one conversation with a transactional reservation', async () => {
  const [quota, route, schema, migration] = await Promise.all([
    readFile(resolve(repositoryRoot, 'src/lib/usage-quota.ts'), 'utf8'),
    readFile(resolve(repositoryRoot, 'src/app/api/chat/route.ts'), 'utf8'),
    readFile(resolve(repositoryRoot, 'prisma/schema.prisma'), 'utf8'),
    readFile(resolve(repositoryRoot, 'prisma/migrations/20261116_chat_conversation_reservations/migration.sql'), 'utf8'),
  ])
  const lock = quota.indexOf('await lockGenerationAccount(tx, input.user.id)')
  const activeCheck = quota.indexOf('tx.usageReservation.findFirst', lock)
  const reservation = quota.indexOf('tx.usageReservation.create', activeCheck)
  assert.ok(lock >= 0 && activeCheck > lock && reservation > activeCheck)
  assert.match(quota, /conversationId: conversation\.id/)
  assert.match(route, /ConversationBusyError\) return jsonError\(error\.message, 409\)/)
  assert.match(schema, /conversationId\s+String\?\s+@map\("conversation_id"\)/)
  assert.match(migration, /ON DELETE CASCADE ON UPDATE CASCADE/)
})

test('account deletion shares chat reservation locks and refuses while generation is active', async () => {
  const route = await readFile(resolve(repositoryRoot, 'src/app/api/auth/confirm-account-deletion/route.ts'), 'utf8')
  const rowLock = route.indexOf('SELECT id FROM users WHERE id = ${user.id} FOR UPDATE')
  const advisoryLock = route.indexOf('pg_advisory_xact_lock', rowLock)
  const activeReservation = route.indexOf('tx.usageReservation.findFirst', advisoryLock)
  const destructiveDelete = route.indexOf('tx.conversation.deleteMany', activeReservation)
  assert.ok(rowLock >= 0 && advisoryLock > rowLock && activeReservation > advisoryLock && destructiveDelete > activeReservation)
  assert.match(route, /error\.message === 'CHAT_REQUEST_ACTIVE'\) return jsonError\('[^']*', 409\)/)
})

test('stale chat recovery estimates usage and settles the abandoned turn once', async () => {
  const [recovery, quota, conversations, deletion, migration] = await Promise.all([
    readFile(resolve(repositoryRoot, 'src/lib/chat-recovery.ts'), 'utf8'),
    readFile(resolve(repositoryRoot, 'src/lib/usage-quota.ts'), 'utf8'),
    readFile(resolve(repositoryRoot, 'src/app/api/conversations/route.ts'), 'utf8'),
    readFile(resolve(repositoryRoot, 'src/app/api/auth/confirm-account-deletion/route.ts'), 'utf8'),
    readFile(resolve(repositoryRoot, 'prisma/migrations/20261116_chat_conversation_reservations/migration.sql'), 'utf8'),
  ])
  const lock = recovery.indexOf('pg_advisory_xact_lock')
  const staleRead = recovery.indexOf('tx.usageReservation.findFirst', lock)
  const usage = recovery.indexOf('tx.usageRecord.create', staleRead)
  const reservationDelete = recovery.indexOf('tx.usageReservation.delete', usage)
  assert.ok(lock >= 0 && staleRead > lock && usage > staleRead && reservationDelete > usage)
  assert.match(recovery, /tokenCountsEstimated: true/)
  assert.match(recovery, /isComplete: false/)
  assert.match(recovery, /estimateProviderTokenCost\(Number\(inputTokens\), 0/)
  assert.match(recovery, /providerCostCurrency:/)
  assert.match(recovery, /while \(true\)/)
  assert.doesNotMatch(quota, /usageReservation\.deleteMany\(\{ where: \{ userId: input\.user\.id, expiresAt/)
  assert.match(quota, /await recoverInterruptedGenerations\(db, input\.user\.id\)/)
  assert.match(quota, /userMessageId: userMessage\.id/)
  assert.match(conversations, /await recoverStaleChatRequests\(db, user\.id\)/)
  assert.match(deletion, /await recoverStaleChatRequests\(db, user\.id\)/)
  assert.match(migration, /"user_message_id"/)
})

test('comparison and consensus failures retain estimated prompt input in usage accounting', async () => {
  const [comparisonRoute, consensusRoute] = await Promise.all([
    readFile(resolve(repositoryRoot, 'src/app/api/compare/route.ts'), 'utf8'),
    readFile(resolve(repositoryRoot, 'src/app/api/compare/[comparisonId]/consensus/route.ts'), 'utf8'),
  ])
  assert.doesNotMatch(comparisonRoute, /inputTokens:\s*failure\s*&&\s*!responseText\s*&&\s*!usage\s*\?\s*BigInt\(0\)/)
  assert.doesNotMatch(consensusRoute, /failure\s*&&\s*!text\s*\?\s*BigInt\(0\)\s*:\s*inputTokensEstimated/)
  assert.match(comparisonRoute, /billableUnits:\s*inputTokens\s*\+\s*outputTokens/)
  assert.match(consensusRoute, /billableUnits:\s*inputTokens\s*\+\s*outputTokens/)
})
