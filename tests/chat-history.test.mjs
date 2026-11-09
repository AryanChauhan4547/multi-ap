import test from 'node:test'
import assert from 'node:assert/strict'
import { fitChatContext, selectConversationHistory, selectRecentMessages } from '../src/lib/chat-history.ts'

test('explicit continuations preserve their partial source in later history without marking it complete', () => {
  const at = new Date()
  const partial = { id: 'partial', role: 'ASSISTANT', content: 'first half', createdAt: at, isComplete: false }
  const continued = { id: 'continue', role: 'USER', content: 'Continue', continuationOfId: 'partial', createdAt: new Date(at.getTime() + 1), isComplete: true }
  assert.equal(selectConversationHistory([partial]).length, 0)
  assert.deepEqual(selectConversationHistory([partial, continued]).map((item) => item.content), ['first half', 'Continue'])
  assert.equal(partial.isComplete, false)
})

test('conversation history omits incomplete and system messages', () => {
  const at = new Date('2026-11-06T12:00:00Z')
  const history = selectConversationHistory([
    { id: 'c', role: 'ASSISTANT', content: 'truncated', createdAt: at, isComplete: false },
    { id: 'd', role: 'SYSTEM', content: 'internal instruction', createdAt: at, isComplete: true },
    { id: 'a', role: 'USER', content: 'question', createdAt: at, isComplete: true },
    { id: 'b', role: 'ASSISTANT', content: 'answer', createdAt: at, isComplete: true },
  ])

  assert.deepEqual(history, [
    { role: 'user', content: 'question' },
    { role: 'assistant', content: 'answer' },
  ])
})

test('conversation history sorts by timestamp then stable message ID', () => {
  const at = new Date('2026-11-06T12:00:00Z')
  const history = selectConversationHistory([
    { id: 'z', role: 'USER', content: 'second', createdAt: at, isComplete: true },
    { id: 'a', role: 'USER', content: 'first', createdAt: at, isComplete: true },
    { id: 'older', role: 'ASSISTANT', content: 'oldest', createdAt: new Date(at.getTime() - 1), isComplete: true },
  ])

  assert.deepEqual(history.map((message) => message.content), ['oldest', 'first', 'second'])
})

test('conversation loading keeps the newest bounded window in chronological order', () => {
  const newestFirst = Array.from({ length: 4 }, (_, index) => ({ id: String(4 - index), content: String(4 - index) }))
  const recent = selectRecentMessages(newestFirst, 2)
  assert.deepEqual(recent.messages.map(({ id }) => id), ['3', '4'])
  assert.equal(recent.hasMore, true)
  assert.equal(selectRecentMessages(newestFirst.slice(0, 2), 2).hasMore, false)
})

test('context fitting removes only the oldest history while preserving the current prompt', () => {
  const history = Array.from({ length: 10 }, (_, index) => ({ role: index % 2 ? 'assistant' : 'user', content: `message-${index} ${'x'.repeat(390)}` }))
  const fitted = fitChatContext(history, 'current question', 1000, 200)
  assert.ok(fitted)
  assert.equal(fitted.droppedMessages, 4)
  assert.deepEqual(fitted.history, history.slice(4))
  assert.ok(fitted.estimatedInputTokens <= 750)
})

test('context fitting rejects a prompt that cannot fit with output and safety margin', () => {
  assert.equal(fitChatContext([], 'x'.repeat(1000), 300, 200), null)
  assert.equal(fitChatContext([], 'small', 1000, 0), null)
})

test('context fitting accounts for UTF-8 bytes and leaves room for requested output', () => {
  const ascii = fitChatContext([], 'a'.repeat(100), 220, 100)
  const unicode = fitChatContext([], '🙂'.repeat(100), 220, 100)
  assert.ok(ascii)
  assert.equal(unicode, null)
})

test('context fitting avoids starting retained provider history with an orphan assistant turn', () => {
  const history = [
    { role: 'user', content: 'u'.repeat(200) },
    { role: 'assistant', content: 'a'.repeat(200) },
  ]
  const fitted = fitChatContext(history, 'current', 222, 100)
  assert.ok(fitted)
  assert.deepEqual(fitted.history, [])
  assert.equal(fitted.droppedMessages, 2)
})
