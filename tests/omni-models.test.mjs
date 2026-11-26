import assert from 'node:assert/strict'
import test from 'node:test'
import { MODEL_LINEUP, isAllowedChatModel } from '../src/lib/flagship-models.ts'

test('selected flagship chat models remain in the lineup', () => {
  assert.deepEqual(MODEL_LINEUP.filter(model => model.key !== 'replicate' && model.key !== 'ollama').map(model => model.modelId), [
    'gpt-6.2-astra', 'claude-fable-5-2', 'gemini-4-argon', 'grok-4.7', 'deepseek-v4-pro',
  ])
  for (const model of MODEL_LINEUP) assert.ok(isAllowedChatModel(model.key, model.modelId))
})
test('retired models and the empty local router cannot enter chat', () => {
  for (const id of ['qwen3.5:122b', 'llama4:maverick', 'mistral-large:123b',
    'qwen2.5:7b', 'llama3.1', 'gemma2:9b', 'mistral:latest', 'qwen2.5:1.5b', 'llama3.2:1b', 'omni-ai']) {
    for (const provider of ['ollama', 'llama']) assert.equal(isAllowedChatModel(provider, id), false)
  }
  for (const [provider, id] of [['openai', 'gpt-6-astra'], ['anthropic', 'claude-fable-5-1'],
    ['gemini', 'gemini-3.5-flash'], ['freellmapi', 'dots3-note-preview']]) {
    assert.equal(isAllowedChatModel(provider, id), false)
  }
})
test('only the newly requested exact Gemma model is admitted locally', () => {
  assert.equal(isAllowedChatModel('ollama', 'gemma4:31b'), true)
  assert.equal(isAllowedChatModel('llama', 'gemma4:31b'), false)
  assert.equal(isAllowedChatModel('ollama', 'gemma4:latest'), false)
})
