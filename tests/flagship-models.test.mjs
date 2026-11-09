import assert from 'node:assert/strict'
import test from 'node:test'
import { FLAGSHIP_MODELS, isFlagshipModel } from '../src/lib/flagship-models.ts'
test('product lineup admits exactly one selected model per requested provider', () => {
 assert.equal(FLAGSHIP_MODELS.length, 5)
 assert.deepEqual(FLAGSHIP_MODELS.map((model) => model.key).sort(), ['anthropic','deepseek','gemini','openai','xai'])
 for (const model of FLAGSHIP_MODELS) assert.equal(isFlagshipModel(model.key, model.modelId), true)
 assert.equal(isFlagshipModel('ollama','qwen2.5:1.5b'), false)
 assert.equal(isFlagshipModel('openai','gpt-4o'), false)
 assert.equal(isFlagshipModel('anthropic','gpt-6-astra'), false)
})
