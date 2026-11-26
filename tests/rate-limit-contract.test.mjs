import assert from 'node:assert/strict'
import test from 'node:test'
import { getClientAddress } from '../src/lib/client-address.ts'

const headers = (init = {}) => new Headers(init)

// Inline getRateLimitIdentity logic (mirrors src/lib/rate-limit.ts) so the test
// doesn't depend on the path-aliased module which requires @/lib/prisma.
function getRateLimitIdentity(headers) {
  const address = getClientAddress(headers)
  if (address) return address
  if (process.env.NODE_ENV !== 'production') return 'dev-local'
  return null
}

test('getRateLimitIdentity returns validated IP when getClientAddress provides one', () => {
  const previous = process.env.TRUSTED_PROXY
  try {
    process.env.TRUSTED_PROXY = 'true'
    assert.equal(getRateLimitIdentity(headers({ 'x-real-ip': '203.0.113.7' })), '203.0.113.7')
  } finally {
    if (previous === undefined) delete process.env.TRUSTED_PROXY
    else process.env.TRUSTED_PROXY = previous
  }
})

test('getRateLimitIdentity returns dev-local fallback in non-production when no IP is available', () => {
  const previousEnv = process.env.NODE_ENV
  const previousProxy = process.env.TRUSTED_PROXY
  try {
    process.env.NODE_ENV = 'test'
    delete process.env.TRUSTED_PROXY
    assert.equal(getRateLimitIdentity(headers({ 'x-forwarded-for': 'attacker, 192.0.2.1' })), 'dev-local')
  } finally {
    process.env.NODE_ENV = previousEnv
    if (previousProxy === undefined) delete process.env.TRUSTED_PROXY
    else process.env.TRUSTED_PROXY = previousProxy
  }
})

test('getRateLimitIdentity returns null in production when no validated IP is available', () => {
  const previousEnv = process.env.NODE_ENV
  const previousProxy = process.env.TRUSTED_PROXY
  try {
    process.env.NODE_ENV = 'production'
    delete process.env.TRUSTED_PROXY
    assert.equal(getRateLimitIdentity(headers({ 'x-forwarded-for': 'attacker, 192.0.2.1' })), null)
  } finally {
    process.env.NODE_ENV = previousEnv
    if (previousProxy === undefined) delete process.env.TRUSTED_PROXY
    else process.env.TRUSTED_PROXY = previousProxy
  }
})

test('getClientAddress never returns a placeholder such as dev-local', () => {
  const previousProxy = process.env.TRUSTED_PROXY
  try {
    delete process.env.TRUSTED_PROXY
    assert.equal(getClientAddress(headers({ 'x-real-ip': '203.0.113.5' })), null)
    assert.notEqual(getClientAddress(headers({ 'x-real-ip': '203.0.113.5' })), 'dev-local')
  } finally {
    if (previousProxy === undefined) delete process.env.TRUSTED_PROXY
    else process.env.TRUSTED_PROXY = previousProxy
  }
})