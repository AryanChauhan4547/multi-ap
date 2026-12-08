import assert from 'node:assert/strict'
import test from 'node:test'
import { NextRequest } from 'next/server.js'
import { middleware } from '../src/middleware.ts'

test('CSP permits eval only in development and denies framing', () => {
  const original = process.env.NODE_ENV
  try {
    const request = new NextRequest('https://studio.example.test/workspace')
    for (const environment of ['production', 'development', 'test']) {
      process.env.NODE_ENV = environment
      const headers = middleware(request).headers
      const policy = headers.get('content-security-policy')
      assert.equal(policy.includes("'unsafe-eval'"), environment === 'development')
      assert.match(policy, /frame-ancestors 'none'/)
      assert.equal(headers.get('x-content-type-options'), 'nosniff')
      assert.match(headers.get('strict-transport-security'), /^max-age=31536000/)
    }
  } finally {
    if (original === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = original
  }
})
