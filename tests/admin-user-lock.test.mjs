import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import test from 'node:test'

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')

test('admin user updates lock the target before role read and owner policy', async () => {
  const route = await readFile(resolve(repositoryRoot, 'src/app/api/admin/users/[userId]/route.ts'), 'utf8')
  const lock = route.indexOf('SELECT id FROM users WHERE id = ${userId} FOR UPDATE')
  const read = route.indexOf('tx.user.findUnique')
  const policy = route.indexOf('canManageUserTarget(actor.id, target)')

  assert.ok(lock >= 0)
  assert.ok(read > lock)
  assert.ok(policy > read)
})
