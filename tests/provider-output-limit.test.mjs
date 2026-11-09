import test from 'node:test'
import assert from 'node:assert/strict'
import { appendBoundedOutput, MAX_PROVIDER_OUTPUT_BYTES } from '../src/lib/providers/output-limit.ts'

test('bounded output accepts text exactly up to the byte limit', () => {
  const result = appendBoundedOutput('a', 1, '🙂', 5)
  assert.deepEqual(result, { text: 'a🙂', bytes: 5 })
})

test('bounded output rejects the full chunk that would exceed the byte limit', () => {
  assert.equal(appendBoundedOutput('ab', 2, '🙂', 5), null)
  assert.equal(appendBoundedOutput('', 0, 'x'.repeat(MAX_PROVIDER_OUTPUT_BYTES + 1)), null)
})

test('bounded output rejects invalid counters and limits', () => {
  assert.equal(appendBoundedOutput('', -1, 'x'), null)
  assert.equal(appendBoundedOutput('', 0, 'x', -1), null)
})
