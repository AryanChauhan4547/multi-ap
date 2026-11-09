import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import ts from 'typescript'

async function api(options = {}) {
  const exports = {}
  const cookieWrites = []
  let issued = 0
  class NextResponse extends Response {
    cookies = { set: (...args) => cookieWrites.push(args) }
    static json(body, init) { return new NextResponse(JSON.stringify(body), init) }
  }
  const dependencies = {
    'next/server': { NextResponse },
    'next/headers': { cookies: async () => ({ get: () => options.token ? { value: options.token } : undefined }) },
    '@/lib/prisma': { getPrisma: () => ({}) },
    '@/lib/guest-sessions': {
      findGuestSession: async () => options.active ? { id: 'existing' } : null,
      createLimitedGuestSession: async () => {
        if (options.error) throw new Error(options.error)
        issued += 1
        return { token: 'secret-cookie-token', expiresAt: new Date('2026-11-09') }
      },
    },
    '@/lib/http-security': { isTrustedSameOrigin: () => options.trusted !== false },
    '@/lib/rate-limit': { getClientAddress: () => options.address === false ? null : '127.0.0.1', consumeRateLimit: async () => options.rate !== false },
  }
  const source = await readFile(new URL('../src/app/api/guest/session/route.ts', import.meta.url), 'utf8')
  runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, {
    exports, Error, process: { env: { NODE_ENV: 'production', AUTH_SECRET: 's'.repeat(32) } },
    require: (name) => { if (!(name in dependencies)) throw new Error(name); return dependencies[name] },
  })
  return { ...exports, cookieWrites, issued: () => issued }
}
const request = () => new Request('https://omniai.test/api/guest/session', { method: 'POST' })

test('guest issuance denies bad origins, unknown network identity, throttling and disabled policies', async () => {
  for (const [options, status] of [[{ trusted: false }, 403], [{ address: false }, 503], [{ rate: false }, 429], [{ error: 'GUEST_MODE_DISABLED' }, 503], [{ error: 'GUEST_SESSION_LIMIT' }, 429], [{ error: 'database failure' }, 503]]) {
    const route = await api(options)
    assert.equal((await route.POST(request())).status, status)
    assert.equal(route.issued(), 0)
    assert.equal(route.cookieWrites.length, 0)
  }
})

test('guest issuance sets host-only secure cookie, hides token, and reuses valid sessions', async () => {
  const route = await api()
  const response = await route.POST(request())
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await response.json(), { sessionActive: true, generationAvailable: true })
  const [name, token, flags] = route.cookieWrites[0]
  assert.equal(name, '__Host-omniai-guest')
  assert.equal(token, 'secret-cookie-token')
  assert.equal(flags.httpOnly, true)
  assert.equal(flags.secure, true)
  assert.equal(flags.sameSite, 'strict')
  assert.equal(flags.path, '/')
  assert.equal(flags.domain, undefined)
  const existing = await api({ token: 'existing', active: true })
  assert.equal((await existing.POST(request())).status, 200)
  assert.equal(existing.issued(), 0)
  assert.equal(existing.cookieWrites.length, 0)
})
