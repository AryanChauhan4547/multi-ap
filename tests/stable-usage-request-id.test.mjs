import test from 'node:test'
import assert from 'node:assert/strict'
import { stableUsageRequestId } from '../src/lib/stable-usage-request-id.ts'

test('stable usage request IDs are UUIDs and scoped per user/comparison/model', () => {
  const first = stableUsageRequestId('user-a', '7cc29731-3e89-466c-bcc6-7abb71c5f4c1', 'model-a')
  assert.match(first, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  assert.equal(first, stableUsageRequestId('user-a', '7cc29731-3e89-466c-bcc6-7abb71c5f4c1', 'model-a'))
  assert.notEqual(first, stableUsageRequestId('user-a', '7cc29731-3e89-466c-bcc6-7abb71c5f4c1', 'model-b'))
  assert.notEqual(first, stableUsageRequestId('user-a', 'b07a2126-558d-4b95-95eb-cb97767568cb', 'model-a'))
  assert.notEqual(first, stableUsageRequestId('user-b', '7cc29731-3e89-466c-bcc6-7abb71c5f4c1', 'model-a'))
})
