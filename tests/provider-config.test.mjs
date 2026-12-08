import assert from 'node:assert/strict'
import test from 'node:test'
import { hasEnvironmentProviderCredential } from '../src/lib/providers/provider-config.ts'

test('environment provider credential status ignores whitespace-only values', () => {
  assert.equal(hasEnvironmentProviderCredential('openai', { OPENAI_API_KEY: '   ' }), false)
  assert.equal(hasEnvironmentProviderCredential('openai', { OPENAI_API_KEY: ' key ' }), true)
  assert.equal(hasEnvironmentProviderCredential('unknown', { OPENAI_API_KEY: 'key' }), false)
})

test('local provider toggles are enabled only by the exact true value', () => {
  assert.equal(hasEnvironmentProviderCredential('ollama', { OLLAMA_ENABLED: 'true' }), true)
})
