import assert from 'node:assert/strict'
import test from 'node:test'
import { FreeLLMAPIAdapter } from '../src/lib/providers/freellmapi.ts'
import { consumeProviderEventStream } from '../src/lib/providers/sse.ts'
import { FLAGSHIP_MODELS, isAllowedChatModel } from '../src/lib/flagship-models.ts'

test('FreeLLMAPI pins the model and loopback destination without forwarding images', async () => {
  const original = globalThis.fetch
  try {
    globalThis.fetch = async (url, options) => {
      assert.equal(url, 'http://127.0.0.1:3001/v1/chat/completions')
      assert.equal(options.redirect, 'error')
      assert.equal(options.headers.authorization, 'Bearer fixture-secret')
      const body = JSON.parse(options.body)
      assert.equal(body.model, 'ovh:Qwen3.5-397B-A17B'); assert.equal(body.max_tokens, 8192)
      assert.equal(body.stream_options.include_usage, true)
      assert.ok(options.signal)
      return new Response()
    }
    const adapter = new FreeLLMAPIAdapter('fixture-secret')
    await adapter.streamText('qwen3.5-397b', [{ role: 'user', content: 'fixture' }], undefined, 100000)
    await assert.rejects(adapter.streamText('auto', []), /MODEL_NOT_ALLOWED/)
    await assert.rejects(adapter.streamText('qwen3.5-397b', [{ role: 'user', content: '', images: [{ data: 'fixture', mimeType: 'image/png' }] }]), /IMAGE_INPUT_UNSUPPORTED/)
  } finally { globalThis.fetch = original }
})
function stream(model, reason = 'stop') {
  return new Response(`data: ${JSON.stringify({ model, choices: [{ delta: { content: 'fixture answer' }, finish_reason: reason }], usage: { prompt_tokens: 7, completion_tokens: 3, estimated: true } })}\n\ndata: [DONE]\n\n`)
}
test('FreeLLMAPI rejects model substitution and incomplete replies, and does not report gateway estimates as measured tokens', async () => {
  const result = await consumeProviderEventStream('freellmapi', stream('Qwen3.5-397B-A17B'), () => {})
  assert.equal(result.text, 'fixture answer'); assert.equal(result.usage, undefined)
  await assert.rejects(consumeProviderEventStream('freellmapi', stream('different-model'), () => {}), /UNEXPECTED_MODEL/)
  await assert.rejects(consumeProviderEventStream('freellmapi', stream('qwen3.5-397b', 'length'), () => {}), /INCOMPLETE_MAX_TOKENS/)
  assert.equal(FLAGSHIP_MODELS.length, 5)
  assert.equal(isAllowedChatModel('freellmapi', 'qwen3.5-397b'), true)
  assert.equal(isAllowedChatModel('freellmapi', 'claude-opus-4-5'), false)
})

test('Dots3 pins the free Kilo member, caps output, and validates the requested response model', async () => {
  const original = globalThis.fetch
  try {
    globalThis.fetch = async (_url, options) => {
      const body = JSON.parse(options.body)
      assert.equal(body.model, 'kilo:dots-studio/dots-3-note-preview:free'); assert.equal(body.max_tokens, 65536)
      return new Response()
    }
    await new FreeLLMAPIAdapter('fixture-secret').streamText('dots3-note-preview', [{ role: 'user', content: 'Public fixture' }], undefined, 100000)
    const result = await consumeProviderEventStream('freellmapi', stream('dots-studio/dots-3-note-preview:free'), () => {}, 'dots3-note-preview')
    assert.equal(result.text, 'fixture answer')
    await assert.rejects(consumeProviderEventStream('freellmapi', stream('Qwen3.5-397B-A17B'), () => {}, 'dots3-note-preview'), /UNEXPECTED_MODEL/)
    await assert.rejects(new FreeLLMAPIAdapter('fixture-secret').streamText('dots3-note-preview', [], undefined, NaN), /INVALID_OUTPUT_LIMIT/)
  } finally { globalThis.fetch = original }
})
