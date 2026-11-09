import assert from 'node:assert/strict'
import test from 'node:test'
import { prepareGuestGenerationInput } from '../src/lib/guest-generation-input.ts'

const input = { modelId: 'model', requestId: 'guest-request-0001', prompt: 'hello' }
test('guest prompt reservations derive UTF-8 usage with framing and preserve original text', () => {
  const result = prepareGuestGenerationInput({ ...input, prompt: '  🙂漢字  ' })
  assert.equal(result.prompt, '  🙂漢字  ')
  assert.equal(result.inputTokens, Buffer.byteLength(result.prompt, 'utf8') + 8)
  assert.equal(prepareGuestGenerationInput({ ...input, prompt: 'a'.repeat(7992) }).inputTokens, 8000)
  assert.throws(() => prepareGuestGenerationInput({ ...input, prompt: 'a'.repeat(7993) }))
  assert.throws(() => prepareGuestGenerationInput({ ...input, prompt: '🙂'.repeat(2000) }))
})
test('guest input refuses injected usage, provider parameters, history, and invalid prompts', () => {
  for (const extra of [{ inputTokens: 1 }, { maxOutputTokens: 99999 }, { apiKey: 'secret' }, { messages: [] }, { role: 'system' }, { price: 0 }]) {
    assert.throws(() => prepareGuestGenerationInput({ ...input, ...extra }))
  }
  for (const prompt of ['', ' \n\t ', null, 123]) assert.throws(() => prepareGuestGenerationInput({ ...input, prompt }))
})
