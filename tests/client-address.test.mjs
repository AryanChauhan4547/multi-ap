import assert from 'node:assert/strict'
import test from 'node:test'
import { getClientAddress } from '../src/lib/client-address.ts'

test('ignores forwarded address headers without an explicitly trusted proxy', () => {
  const headers = new Headers({
    'x-real-ip': '203.0.113.5',
    'x-forwarded-for': '198.51.100.8, 203.0.113.5',
  })
  assert.equal(getClientAddress(headers, false), null)
})

test('uses a valid proxy-provided real IP when the proxy is trusted', () => {
  const headers = new Headers({
    'x-real-ip': '203.0.113.5',
    'x-forwarded-for': '198.51.100.8, 203.0.113.6',
  })
  assert.equal(getClientAddress(headers, true), '203.0.113.5')
})

test('uses the last forwarded hop only when the trusted proxy did not set real IP', () => {
  const headers = new Headers({ 'x-forwarded-for': '198.51.100.8, 203.0.113.6' })
  assert.equal(getClientAddress(headers, true), '203.0.113.6')
  assert.equal(getClientAddress(new Headers({ 'x-forwarded-for': 'attacker, invalid' }), true), null)
})

test('validates proxy addresses and ignores client-controlled earlier forwarded hops', () => {
  const headers = new Headers({
    'x-real-ip': 'not-an-ip',
    'x-forwarded-for': '198.51.100.77, 2001:db8::25',
  })
  assert.equal(getClientAddress(headers, true), '2001:db8::25')
  assert.equal(getClientAddress(new Headers({ 'x-real-ip': '[2001:db8::25]' }), true), null)
})
