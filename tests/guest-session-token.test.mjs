import assert from 'node:assert/strict'
import test from 'node:test'
import { newGuestToken, hashGuestToken, guestIpDigest } from '../src/lib/guest-session-token.ts'

test('guest session tokens are independent random secrets stored only as fixed hashes', () => {
  const first = newGuestToken()
  const second = newGuestToken()
  assert.notEqual(first, second)
  assert.match(first, /^[A-Za-z0-9_-]{43}$/)
  assert.match(hashGuestToken(first), /^[a-f0-9]{64}$/)
  assert.notEqual(hashGuestToken(first), first)
  assert.equal(hashGuestToken(first), hashGuestToken(first))
  assert.equal(hashGuestToken('invalid'), null)
  assert.equal(hashGuestToken('a'.repeat(1000)), null)
})

test('guest network identity uses a secret-keyed scoped digest', () => {
  const secret = 's'.repeat(32)
  const digest = guestIpDigest('127.0.0.1', secret)
  assert.match(digest, /^[a-f0-9]{64}$/)
  assert.notEqual(digest, guestIpDigest('127.0.0.2', secret))
  assert.notEqual(digest, guestIpDigest('127.0.0.1', 't'.repeat(32)))
  assert.throws(() => guestIpDigest('', secret))
  assert.throws(() => guestIpDigest('127.0.0.1', 'short'))
})
