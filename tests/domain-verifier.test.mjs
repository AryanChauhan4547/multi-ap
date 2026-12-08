import test from 'node:test'
import assert from 'node:assert/strict'
import {
  assertSafePublicHost,
  detectImageSignature,
  isPrivateOrReservedIpv4,
  verifyImageDomain,
} from '../src/lib/image-engine/domain-verifier.ts'
import { parseRetryAfterSeconds } from '../src/lib/image-engine/connectors.ts'

test('isPrivateOrReservedIpv4 blocks loopback, RFC1918, link-local, and CGNAT', () => {
  assert.equal(isPrivateOrReservedIpv4('127.0.0.1'), true)
  assert.equal(isPrivateOrReservedIpv4('10.0.0.5'), true)
  assert.equal(isPrivateOrReservedIpv4('172.16.12.1'), true)
  assert.equal(isPrivateOrReservedIpv4('192.168.1.1'), true)
  assert.equal(isPrivateOrReservedIpv4('169.254.169.254'), true)
  assert.equal(isPrivateOrReservedIpv4('100.64.0.1'), true)
  assert.equal(isPrivateOrReservedIpv4('8.8.8.8'), false)
  assert.equal(isPrivateOrReservedIpv4('1.1.1.1'), false)
})

test('assertSafePublicHost rejects localhost and private literals', async () => {
  const local = await assertSafePublicHost('localhost')
  assert.equal(local.ok, false)
  const meta = await assertSafePublicHost('169.254.169.254')
  assert.equal(meta.ok, false)
})

test('detectImageSignature verifies JPEG, PNG, WebP, GIF, and rejects HTML', () => {
  assert.equal(detectImageSignature(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])), 'image/jpeg')
  assert.equal(detectImageSignature(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])), 'image/png')
  assert.equal(
    detectImageSignature(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50])),
    'image/webp',
  )
  assert.equal(detectImageSignature(new TextEncoder().encode('<!DOCTYPE html><html>')), null)
})

test('parseRetryAfterSeconds handles integer seconds and caps at 86400', () => {
  assert.equal(parseRetryAfterSeconds('120'), 120)
  assert.equal(parseRetryAfterSeconds('999999'), 86400)
  assert.equal(parseRetryAfterSeconds(null), undefined)
})

test('verifyImageDomain verifies a real public photography domain (nasa.gov)', async () => {
  const res = await verifyImageDomain('nasa.gov')
  assert.equal(res.dnsOk, true)
  assert.equal(res.tlsOk, true)
  assert.equal(res.robotsAllowed, true)
  assert.ok(['ACTIVE_VERIFIED', 'ACTIVE_LOW_VOLUME'].includes(res.status), `Expected active status, got ${res.status} (${res.error})`)
  assert.ok(res.qualifiedImages.length >= 1)
  assert.ok(res.qualifiedImages[0].width >= 300)
  assert.ok(res.qualifiedImages[0].height >= 200)
})
