import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import ts from 'typescript'

async function load(env) {
  const exports = {}
  const writes = []
  const dependencies = {
    'server-only': {},
    'node:fs/promises': { mkdir: async () => {}, writeFile: async (...args) => writes.push(args), readdir: async () => [] },
    'node:crypto': { randomUUID: () => 'fixture-id' },
    'node:path': { join: (...parts) => parts.join('/') },
  }
  const source = await readFile(new URL('../src/lib/local-email.ts', import.meta.url), 'utf8')
  runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, {
    exports, URL, process: { env, cwd: () => '/fixture' }, require: (name) => dependencies[name],
  })
  return { ...exports, writes }
}

test('local email requires explicit development opt-in and loopback HTTP origin', async () => {
  for (const [nodeEnv, enabled, url, expected] of [
    ['development', 'true', 'http://127.0.0.1:3217', true],
    ['development', 'true', 'http://localhost:3217', true],
    ['production', 'true', 'http://127.0.0.1:3217', false],
    ['test', 'true', 'http://127.0.0.1:3217', false],
    ['development', 'false', 'http://127.0.0.1:3217', false],
    ['development', 'true', 'https://example.com', false],
    ['development', 'true', 'http://127.0.0.1.evil.test', false],
  ]) {
    const app = await load({ NODE_ENV: nodeEnv, LOCAL_EMAIL_DELIVERY: enabled, NEXTAUTH_URL: url })
    assert.equal(app.isLocalEmailEnabled(), expected)
    if (!expected) {
      await assert.rejects(app.storeLocalEmail({ email: 'fixture@example.invalid', subject: 'Test', text: 'Test' }))
      assert.equal(app.writes.length, 0)
    }
  }
})

test('local mail uses exclusive private file writes', async () => {
  const app = await load({ NODE_ENV: 'development', LOCAL_EMAIL_DELIVERY: 'true', NEXTAUTH_URL: 'http://127.0.0.1:3217' })
  await app.storeLocalEmail({ email: 'fixture@example.invalid', subject: 'Verify', text: 'Link' })
  assert.equal(app.writes.length, 1)
  assert.equal(app.writes[0][2].mode, 0o600)
  assert.equal(app.writes[0][2].flag, 'wx')
})
