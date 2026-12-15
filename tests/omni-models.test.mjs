import assert from 'node:assert/strict'
import test from 'node:test'
import { FLAGSHIP_MODELS, FREE_TIER_MODELS, MODEL_LINEUP, isAllowedChatModel } from '../src/lib/flagship-models.ts'

test('selected flagship and free-tier chat models remain in the lineup', () => {
  assert.deepEqual(FLAGSHIP_MODELS.map(model => model.modelId), [
    'gpt-6.2-astra', 'claude-fable-5-2', 'gemini-4-argon', 'deepseek-v4-pro',
  ])
  assert.equal(FREE_TIER_MODELS.length, 25)
  for (const model of MODEL_LINEUP) assert.ok(isAllowedChatModel(model.key, model.modelId))
})
test('retired models and the empty local router cannot enter chat', () => {
  for (const id of ['qwen3.5:122b', 'llama4:maverick', 'mistral-large:123b',
    'qwen2.5:7b', 'llama3.1', 'gemma2:9b', 'mistral:latest', 'qwen2.5:1.5b', 'llama3.2:1b', 'gemma4:12b', 'gemma3:1b', 'gemma4:31b', 'omni-ai']) {
    for (const provider of ['ollama', 'llama']) assert.equal(isAllowedChatModel(provider, id), false)
  }
  for (const [provider, id] of [['openai', 'gpt-6-astra'], ['anthropic', 'claude-fable-5-1'],
    ['gemini', 'gemini-3.5-flash'], ['freellmapi', 'dots3-note-preview'], ['freellmapi', 'qwen3.5-9b']]) {
    assert.equal(isAllowedChatModel(provider, id), false)
  }
})
test('only the newly activated exact Qwen 3.5 4B model is admitted locally', () => {
  assert.equal(isAllowedChatModel('ollama', 'qwen3.5:4b'), true)
  assert.equal(isAllowedChatModel('llama', 'qwen3.5:4b'), false)
  assert.equal(isAllowedChatModel('ollama', 'gemma4:latest'), false)
})
