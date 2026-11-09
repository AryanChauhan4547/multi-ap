import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import ts from 'typescript'

async function health(configured, query) {
  const source = await readFile(new URL('../src/app/api/health/route.ts', import.meta.url), 'utf8')
  const exports = {}
  runInNewContext(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText, {
    exports, process: { env: { DATABASE_URL: configured ? 'configured' : '' } },
    require(name) {
      if (name === 'next/server') return { NextResponse: Response }
      if (name === '@/lib/prisma') return { getPrisma: () => ({ $queryRaw: query }) }
      throw new Error(name)
    },
  })
  return exports.GET
}

test('health fails closed without configuration or when required schema is unavailable', async () => {
  const unconfigured = await health(false, () => assert.fail('Must not connect without configuration'))
  assert.equal((await unconfigured()).status, 503)
  const unavailable = await health(true, async () => { throw new Error('column missing: secret database details') })
  const response = await unavailable()
  assert.equal(response.status, 503)
  assert.deepEqual(await response.json(), { status: 'unavailable' })
  assert.equal(response.headers.get('cache-control'), 'no-store')
})

test('health shares concurrent schema checks and caches success without reading user data', async () => {
  let calls = 0
  const get = await health(true, async (sql) => {
    calls += 1
    assert.match(sql.join(''), /pending_password_hash/)
    assert.match(sql.join(''), /estimated_input_tokens/)
    assert.match(sql.join(''), /LIMIT 0/)
    await Promise.resolve()
    return []
  })
  const responses = await Promise.all([get(), get(), get()])
  assert.ok(responses.every((response) => response.status === 200))
  assert.equal((await get()).status, 200)
  assert.equal(calls, 1)
})
