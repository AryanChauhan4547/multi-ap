import assert from 'node:assert/strict'
import test from 'node:test'
import { providerErrorMessage } from '../src/lib/provider-error-message.ts'

test('provider billing failures explain credit/spend limits separately from rejected keys', () => {
  assert.match(providerErrorMessage('OPENAI_CREDIT_BALANCE_EXHAUSTED'), /balance is exhausted/)
  for (const code of ['OPENAI_INSUFFICIENT_QUOTA', 'OPENAI_BILLING_HARD_LIMIT_REACHED', 'OPENAI_ORGANIZATION_SPEND_LIMIT_EXCEEDED', 'OPENAI_PROJECT_SPEND_LIMIT_EXCEEDED']) {
    assert.match(providerErrorMessage(code), /credit or spending limit/)
    assert.doesNotMatch(providerErrorMessage(code), /Replace it/)
  }
  assert.match(providerErrorMessage('OPENAI_INVALID_API_KEY'), /Replace it/)
  assert.match(providerErrorMessage('GEMINI_RESOURCE_EXHAUSTED'), /project\/model quota/)
  assert.match(providerErrorMessage('DEEPSEEK_HTTP_402'), /insufficient API balance/)
  assert.doesNotMatch(providerErrorMessage('GEMINI_RESOURCE_EXHAUSTED'), /Replace it/)
  assert.equal(providerErrorMessage('OPENAI_MODEL_NOT_FOUND'), 'OPENAI_MODEL_NOT_FOUND')
  assert.match(providerErrorMessage('GEMINI_UNAVAILABLE'), /temporarily could not serve/)
})
