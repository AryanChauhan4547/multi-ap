import assert from 'node:assert/strict'
import test from 'node:test'
import { isTrustedSameOrigin, isTrustedSameOriginRead } from '../src/lib/http-security.ts'

test('production local previews accept same-port loopback aliases without trusting foreign origins', () => {
  const previous = process.env.NEXTAUTH_URL, previousMode = process.env.NODE_ENV
  process.env.NODE_ENV = 'production'
  try {
    for (const configured of ['http://127.0.0.1:3217', 'http://localhost:3217', 'http://[::1]:3217']) {
      process.env.NEXTAUTH_URL = configured
      for (const origin of ['http://127.0.0.1:3217', 'http://localhost:3217', 'http://[::1]:3217']) {
        assert.equal(isTrustedSameOrigin(new Request(configured + '/api/models/recommend', { headers: { origin } })), true)
      }
      for (const origin of ['http://localhost:3218', 'https://localhost:3217', 'http://localhost.attacker.test:3217', 'http://192.168.1.2:3217', 'null']) {
        assert.equal(isTrustedSameOrigin(new Request(configured + '/api/chat', { headers: { origin, 'x-forwarded-host': 'localhost:3217' } })), false)
      }
      assert.equal(isTrustedSameOrigin(new Request(configured + '/api/chat')), false)
    }
    process.env.NEXTAUTH_URL = 'https://studio.example.com'
    assert.equal(isTrustedSameOrigin(new Request('http://127.0.0.1:3217/api/chat', { headers: { origin: 'http://localhost:3217' } })), false)
    process.env.NEXTAUTH_URL = 'http://studio.example.com:3217'
    assert.equal(isTrustedSameOrigin(new Request('http://localhost:3217/api/chat', { headers: { origin: 'http://localhost:3217' } })), false)
    delete process.env.NEXTAUTH_URL
    assert.equal(isTrustedSameOrigin(new Request('http://localhost:3217/api/chat', { headers: { origin: 'http://localhost:3217' } })), false)
  } finally {
    if (previous === undefined) delete process.env.NEXTAUTH_URL; else process.env.NEXTAUTH_URL = previous
    if (previousMode === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = previousMode
  }
})

test('same-origin protection compares normalized origins and fails closed', () => {
  const previous = process.env.NEXTAUTH_URL
  process.env.NEXTAUTH_URL = 'https://studio.example.com/path'
  try {
    assert.equal(isTrustedSameOrigin(new Request('https://studio.example.com/api', { headers: { origin: 'https://studio.example.com' } })), true)
    assert.equal(isTrustedSameOrigin(new Request('https://studio.example.com/api', { headers: { origin: 'https://studio.example.com.attacker.test' } })), false)
    assert.equal(isTrustedSameOrigin(new Request('https://studio.example.com/api', { headers: { origin: 'null' } })), false)
    assert.equal(isTrustedSameOrigin(new Request('https://studio.example.com/api')), false)
  } finally {
    if (previous === undefined) delete process.env.NEXTAUTH_URL
    else process.env.NEXTAUTH_URL = previous
  }
})

test('read-only same-origin guard accepts browser fetch metadata when Origin is absent', () => {
  const previous = process.env.NEXTAUTH_URL
  process.env.NEXTAUTH_URL = 'https://studio.example.com'
  try {
    assert.equal(isTrustedSameOriginRead(new Request('https://studio.example.com/api', {
      headers: { 'sec-fetch-site': 'same-origin' },
    })), true)
    assert.equal(isTrustedSameOriginRead(new Request('https://studio.example.com/api', {
      headers: { 'sec-fetch-site': 'cross-site' },
    })), false)
    assert.equal(isTrustedSameOriginRead(new Request('https://studio.example.com/api', {
      headers: { origin: 'https://attacker.test', 'sec-fetch-site': 'same-origin' },
    })), false)
  } finally {
    if (previous === undefined) delete process.env.NEXTAUTH_URL
    else process.env.NEXTAUTH_URL = previous
  }
})
