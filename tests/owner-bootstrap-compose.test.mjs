import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import test from 'node:test'

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')

test('Compose migrations do not require OWNER_EMAIL before an owner account exists', async () => {
  const compose = await readFile(resolve(repositoryRoot, 'compose.yaml'), 'utf8')
  const migrateService = compose.split('\n  web:\n')[0]
  assert.match(migrateService, /OWNER_EMAIL:\s*\$\{OWNER_EMAIL:-\}/)
  assert.doesNotMatch(migrateService, /OWNER_EMAIL:\s*"?\$\{OWNER_EMAIL:\?Set OWNER_EMAIL/)
})
