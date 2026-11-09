import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import test from 'node:test'

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')

test('provider verification uses the exact credential snapshot and locks status rows before activation', async () => {
  const route = await readFile(resolve(repositoryRoot, 'src/lib/providers/verify-model.ts'), 'utf8')
  const credentialRead = route.indexOf('credentialUsed = await getProviderApiKey(providerKey)')
  const adapter = route.indexOf('getTextProvider(providerKey, credentialUsed ?? undefined)')
  const providerLock = route.indexOf('SELECT id FROM providers WHERE id = ${provider.id} FOR UPDATE')
  const modelLock = route.indexOf('SELECT id FROM ai_models WHERE id = ${model.id} FOR UPDATE', providerLock)
  const activationGuard = route.indexOf('canActivateVerifiedModel(currentProvider.status, currentModel.status, configurationChanged)')

  assert.ok(credentialRead >= 0 && adapter > credentialRead)
  assert.ok(providerLock > adapter && modelLock > providerLock && activationGuard > modelLock)
  assert.match(route, /currentModel\.status !== 'DISABLED'/)
  assert.match(route, /configurationChanged, disabled/)
})
