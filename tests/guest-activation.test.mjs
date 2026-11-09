import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { isAllowedChatModel, requiresTrainingConsent } from '../src/lib/flagship-models.ts'
import { supportsTextStreaming } from '../src/lib/model-capabilities.ts'
const policy = { modelIds: ['allowed'], maxInputTokens: 1000, maxOutputTokens: 256 }
async function setup(options = {}) {
  const exports = {}, env = { TRUSTED_PROXY: 'true', TRUSTED_PROXY_SECRET: 's'.repeat(32), AUTH_SECRET: 'a'.repeat(32), ...options.env }
  const dependencies = { '@/lib/flagship-models': { isAllowedChatModel, requiresTrainingConsent }, '@/lib/model-capabilities': { supportsTextStreaming }, '@/lib/providers': { isTextProviderConfigured: async () => options.configured !== false } }
  runInNewContext(ts.transpileModule(await readFile(new URL('../src/lib/guest-activation.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, { exports, Error, process: { env }, require: (name) => name === 'server-only' ? {} : dependencies[name] })
  const db = { aIModel: { findMany: async (query) => {
    assert.equal(query.where.provider.costCurrency, 'USD'); assert.equal(query.where.contextWindow.gte, 1256); assert.equal(query.where.maxOutputTokens.gte, 256)
    assert.equal(query.where.inputPricePerMTok.not, null)
    return options.models ?? [{ id: 'allowed', providerModelId: 'qwen3.5-397b', provider: { key: 'freellmapi' }, capabilities: { text: true, streaming: true } }]
  } } }
  return () => exports.validateGuestActivation(db, policy)
}
test('guest activation requires signed ingress, secrets and eligible priced model envelopes', async () => {
  for (const env of [{ TRUSTED_PROXY: 'false' }, { TRUSTED_PROXY_SECRET: '' }, { AUTH_SECRET: '' }]) await assert.rejects((await setup({ env }))(), /GUEST_ACTIVATION_INGRESS/)
  await assert.rejects((await setup({ models: [] }))(), /GUEST_ACTIVATION_MODELS/)
})
test('guest activation refuses unconfigured, unapproved and nonstreaming models', async () => {
  await assert.rejects((await setup({ configured: false }))(), /GUEST_ACTIVATION_CAPABILITIES/)
  await assert.rejects((await setup({ models: [{ id: 'allowed', providerModelId: 'auto', provider: { key: 'freellmapi' }, capabilities: {} }] }))(), /GUEST_ACTIVATION_CAPABILITIES/)
  await assert.rejects((await setup({ models: [{ id: 'allowed', providerModelId: 'qwen3.5-397b', provider: { key: 'freellmapi' }, capabilities: { streaming: false } }] }))(), /GUEST_ACTIVATION_CAPABILITIES/)
  await (await setup())()
})
