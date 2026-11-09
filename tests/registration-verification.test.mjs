import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import ts from 'typescript'
import { compare, hash } from 'bcryptjs'

async function loadActivation() {
  const source = await readFile(new URL('../src/lib/registration-verification.ts', import.meta.url), 'utf8')
  const exports = {}
  runInNewContext(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText, { exports, require: (name) => { if (name === 'server-only') return {}; throw new Error(name) } })
  return exports.activateVerifiedRegistration
}

test('verification installs the password bound to the latest signup token and rejects older or reused links', async () => {
  const activate = await loadActivation()
  const now = new Date('2026-11-07T12:00:00Z')
  const email = 'user@example.com'
  const olderPassword = 'older-attempt-password'
  const chosenPassword = 'mailbox-owner-password'
  const account = { email, emailVerified: null, isActive: true, passwordHash: await hash(olderPassword, 4) }
  let verification = { token: 'new-token', pendingPasswordHash: await hash(chosenPassword, 4), expires: new Date(now.getTime() + 60_000) }
  const calls = []
  const tx = {
    $queryRaw: async (query) => calls.push(query.join('?')),
    verificationToken: {
      findUnique: async ({ where }) => verification?.token === where.identifier_token.token ? verification : null,
      deleteMany: async ({ where }) => {
        if (!verification || verification.token !== where.token) return { count: 0 }
        verification = null
        return { count: 1 }
      },
    },
    user: { updateMany: async ({ where, data }) => {
      if (account.email !== where.email || account.emailVerified !== null || !account.isActive) return { count: 0 }
      Object.assign(account, data)
      return { count: 1 }
    } },
  }
  await assert.rejects(activate(tx, email, 'old-token', now), /INVALID_VERIFICATION/)
  assert.equal(account.emailVerified, null)
  await activate(tx, email, 'new-token', now)
  assert.equal(await compare(chosenPassword, account.passwordHash), true)
  assert.equal(await compare(olderPassword, account.passwordHash), false)
  assert.equal(account.emailVerified, now)
  assert.match(calls[0], /FOR UPDATE/)
  await assert.rejects(activate(tx, email, 'new-token', now), /INVALID_VERIFICATION/)
})

for (const kind of ['expired', 'legacy', 'missing']) {
  test(`verification rejects ${kind} token before changing account credentials`, async () => {
    const activate = await loadActivation()
    const now = new Date('2026-11-07T12:00:00Z')
    const tx = {
      $queryRaw: async () => [],
      verificationToken: {
        findUnique: async () => kind === 'missing' ? null : {
          expires: new Date(now.getTime() + (kind === 'expired' ? -1 : 60_000)),
          pendingPasswordHash: kind === 'legacy' ? null : 'hash',
        },
        deleteMany: async () => assert.fail('Must not consume an invalid token'),
      },
      user: { updateMany: async () => assert.fail('Must not change credentials') },
    }
    await assert.rejects(activate(tx, 'user@example.com', 'token', now), /INVALID_VERIFICATION/)
  })
}
