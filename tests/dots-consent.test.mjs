import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { requiresTrainingConsent } from '../src/lib/flagship-models.ts'
import * as attachments from '../src/lib/chat-attachments.ts'

test('native quota admission refuses Dots3 without a literal consent flag before history recovery, persistence or inference', async () => {
  const exports = {}; let recovered = 0, transactions = 0
  const dependencies = {
    './flagship-models.ts': { requiresTrainingConsent },
    './chat-attachments.ts': attachments,
    '@/lib/providers/types': { TEXT_PROVIDER_KEYS: ['freellmapi'] },
    '@/lib/model-capabilities': { supportsTextStreaming: () => true },
    '@/lib/generation-recovery': { recoverInterruptedGenerations: async () => { recovered++; throw new Error('CONTROLLED_AFTER_CONSENT') } },
  }
  runInNewContext(ts.transpileModule(await readFile(new URL('../src/lib/usage-quota.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, { exports, Error, require: (name) => dependencies[name] ?? {} })
  const db = { aIModel: { findFirst: async () => ({ id: 'dots', providerModelId: 'dots3-note-preview', provider: { key: 'freellmapi' } }) }, $transaction: async () => { transactions++ } }
  const input = { user: { id: 'fixture' }, requestId: 'fixture', modelId: 'dots', prompt: 'PRIVATE_TEST_DATA_MUST_NOT_BE_SENT', maxOutputTokens: 1024 }
  for (const consent of [undefined, false, 'true']) await assert.rejects(exports.reserveChatRequest(db, { ...input, allowProviderDataUse: consent }), /Explicit consent/)
  assert.equal(recovered, 0); assert.equal(transactions, 0)
  await assert.rejects(exports.reserveChatRequest(db, { ...input, allowProviderDataUse: true }), /CONTROLLED_AFTER_CONSENT/)
  assert.equal(recovered, 1)
  assert.equal(requiresTrainingConsent('freellmapi', 'qwen3.5-397b'), false)
})
