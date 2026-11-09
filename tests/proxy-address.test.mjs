import assert from 'node:assert/strict'
import test from 'node:test'
import { signProxyAddress, verifiedProxyAddress } from '../src/lib/proxy-address.ts'
import { getClientAddress } from '../src/lib/client-address.ts'
const secret = 'controlled-private-proxy-fixture-secret', now = 1794000000000
function headers(address = '192.0.2.1', timestamp = String(now)) { return new Headers({ 'x-omniai-client-ip': address, 'x-omniai-proxy-time': timestamp, 'x-omniai-proxy-signature': signProxyAddress(address, timestamp, secret) }) }
test('signed ingress identity validates signatures, time windows, IPs and secret separation', () => {
  assert.equal(verifiedProxyAddress(headers(), secret, now), '192.0.2.1')
  assert.equal(verifiedProxyAddress(headers('2001:db8::1'), secret, now), '2001:db8::1')
  assert.equal(verifiedProxyAddress(headers(), secret, now + 30001), null)
  assert.equal(verifiedProxyAddress(headers(), secret, now - 30001), null)
  assert.equal(verifiedProxyAddress(headers(), 'another-secret-that-is-long-enough', now), null)
  const altered = headers(); altered.set('x-omniai-client-ip', '192.0.2.2')
  assert.equal(verifiedProxyAddress(altered, secret, now), null)
  altered.set('x-omniai-proxy-signature', 'bad'); assert.equal(verifiedProxyAddress(altered, secret, now), null)
  assert.throws(() => signProxyAddress('not an IP', String(now), secret))
})
test('configured signing secret rejects direct backend requests and spoofed legacy headers', () => {
  const previous = process.env.TRUSTED_PROXY_SECRET
  try {
    process.env.TRUSTED_PROXY_SECRET = secret
    assert.equal(getClientAddress(new Headers({ 'x-real-ip': '192.0.2.99' }), true), null)
    const signed = headers('192.0.2.1', String(Date.now())); signed.set('x-real-ip', '192.0.2.99')
    assert.equal(getClientAddress(signed, true), '192.0.2.1')
    assert.equal(getClientAddress(signed, false), null)
  } finally { if (previous === undefined) delete process.env.TRUSTED_PROXY_SECRET; else process.env.TRUSTED_PROXY_SECRET = previous }
})
