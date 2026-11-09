import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import test from 'node:test'

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')

test('email normalization migration checks collisions before normalizing and enforcing uniqueness', async () => {
  const migration = await readFile(resolve(repositoryRoot, 'prisma/migrations/20261114_normalized_user_email/migration.sql'), 'utf8')
  const collisionCheck = migration.indexOf('GROUP BY lower(btrim(email))')
  const normalization = migration.indexOf('UPDATE users')
  const uniqueIndex = migration.indexOf('CREATE UNIQUE INDEX "users_email_normalized_key"')
  assert.ok(collisionCheck >= 0 && collisionCheck < normalization && normalization < uniqueIndex)
  assert.match(migration, /RAISE EXCEPTION[\s\S]*duplicate case-insensitive addresses/)
})
