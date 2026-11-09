import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import ts from 'typescript'

async function loadCleanup() {
  const source = await readFile(new URL('../src/lib/registration-cleanup.ts', import.meta.url), 'utf8')
  const exports = {}
  runInNewContext(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText, { exports, require: (name) => { if (name === 'server-only') return {}; throw new Error(name) } })
  return exports.cleanupFailedRegistration
}

for (const scenario of ['original', 'rotated', 'verified', 'missing', 'email-changed']) {
  test(`registration email failure cleanup preserves newer state: ${scenario}`, async () => {
    const cleanup = await loadCleanup()
    const email = 'user@example.com'
    let account = scenario === 'missing' ? null : {
      id: 'user', email: scenario === 'email-changed' ? 'other@example.com' : email,
      emailVerified: scenario === 'verified' ? new Date() : null,
    }
    const tokens = [{ identifier: email, token: scenario === 'rotated' ? 'new-token' : 'old-token' }]
    const calls = []
    const tx = {
      $queryRaw: async (query) => calls.push(query.join('?')),
      user: {
        findUnique: async () => { calls.push('read'); return account },
        deleteMany: async ({ where }) => {
          assert.equal(where.id, 'user')
          assert.equal(where.email, email)
          assert.equal(where.emailVerified, null)
          account = null
        },
      },
      verificationToken: { deleteMany: async ({ where }) => {
        const index = tokens.findIndex((token) => token.identifier === where.identifier && token.token === where.token)
        if (index < 0) return { count: 0 }
        tokens.splice(index, 1)
        return { count: 1 }
      } },
    }
    await cleanup({ $transaction: async (callback) => callback(tx) }, 'user', email, 'old-token')
    assert.match(calls[0], /FOR UPDATE/)
    assert.equal(calls[1], 'read')
    if (scenario === 'original') {
      assert.equal(account, null)
      assert.equal(tokens.length, 0)
    } else if (scenario === 'rotated') {
      assert.equal(account.id, 'user')
      assert.equal(tokens[0].token, 'new-token')
    } else if (scenario !== 'missing') {
      assert.ok(account)
      assert.equal(tokens.length, 1)
    }
  })
}
