import assert from 'node:assert/strict'
import test from 'node:test'
import { shouldInvalidateAuthToken } from '../src/lib/auth-session-policy.ts'

const verifiedActive = { isActive: true, emailVerified: new Date('2026-11-07T00:00:00Z'), sessionVersion: 4 }

test('auth tokens require a persisted active and verified account', () => {
  assert.equal(shouldInvalidateAuthToken(verifiedActive, 4, false), false)
  assert.equal(shouldInvalidateAuthToken(null, 4, false), true)
  assert.equal(shouldInvalidateAuthToken({ ...verifiedActive, isActive: false }, 4, false), true)
  assert.equal(shouldInvalidateAuthToken({ ...verifiedActive, emailVerified: null }, 4, false), true)
})

test('auth tokens are revoked when their persisted session version changes', () => {
  assert.equal(shouldInvalidateAuthToken(verifiedActive, 3, false), true)
  assert.equal(shouldInvalidateAuthToken(verifiedActive, 4, false), false)
  assert.equal(shouldInvalidateAuthToken(verifiedActive, undefined, true), false)
})
