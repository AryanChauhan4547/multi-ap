import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import test from 'node:test'
import { hashOneTimeToken } from '../src/lib/tokens.ts'

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')

test('one-time token hashes are deterministic and do not equal the raw token', () => {
  const raw = 'random-test-token'
  const first = hashOneTimeToken(raw)
  assert.equal(first, hashOneTimeToken(raw))
  assert.match(first, /^[a-f0-9]{64}$/)
  assert.notEqual(first, raw)
})

test('password reset token rotation serializes concurrent requests per account', async () => {
  const route = await readFile(resolve(repositoryRoot, 'src/app/api/auth/request-password-reset/route.ts'), 'utf8')
  const lock = route.indexOf('SELECT id FROM users WHERE id = ${user.id} FOR UPDATE')
  const deletion = route.indexOf('tx.passwordResetToken.deleteMany')
  const creation = route.indexOf('tx.passwordResetToken.create')
  assert.ok(lock >= 0 && lock < deletion && deletion < creation)
})

test('account deletion token rotation shares the confirmation account lock', async () => {
  const [requestRoute, confirmationRoute] = await Promise.all([
    readFile(resolve(repositoryRoot, 'src/app/api/auth/request-account-deletion/route.ts'), 'utf8'),
    readFile(resolve(repositoryRoot, 'src/app/api/auth/confirm-account-deletion/route.ts'), 'utf8'),
  ])
  const requestLock = requestRoute.indexOf('SELECT id FROM users WHERE id = ${user.id} FOR UPDATE')
  const tokenDeletion = requestRoute.indexOf('tx.accountDeletionToken.deleteMany')
  const tokenCreation = requestRoute.indexOf('tx.accountDeletionToken.create')
  assert.ok(requestLock >= 0 && requestLock < tokenDeletion && tokenDeletion < tokenCreation)
  assert.match(confirmationRoute, /SELECT id FROM users WHERE id = \$\{user\.id\} FOR UPDATE/)
})

test('email verification token rotation and consumption share an account lock', async () => {
  const [registrationRoute, verificationRoute] = await Promise.all([
    readFile(resolve(repositoryRoot, 'src/app/api/auth/register/route.ts'), 'utf8'),
    readFile(resolve(repositoryRoot, 'src/lib/registration-verification.ts'), 'utf8'),
  ])
  const registrationLock = registrationRoute.indexOf('SELECT id FROM users WHERE id = ${existing.id} FOR UPDATE')
  const rotation = registrationRoute.indexOf('tx.verificationToken.deleteMany')
  const replacement = registrationRoute.indexOf('tx.verificationToken.create')
  assert.ok(registrationLock >= 0 && registrationLock < rotation && rotation < replacement)
  const verificationLock = verificationRoute.indexOf('SELECT id FROM users WHERE email = ${email} FOR UPDATE')
  const consume = verificationRoute.indexOf('tx.verificationToken.deleteMany')
  assert.ok(verificationLock >= 0 && verificationLock < consume)
})
