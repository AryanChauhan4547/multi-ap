import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import ts from 'typescript'
import { consumeProviderEventStream } from '../src/lib/providers/sse.ts'
import { estimateProviderTokenCost } from '../src/lib/provider-cost.ts'

async function setup(options = {}) {
  const calls = [], exports = {}
  const usage = options.usage ?? { prompt_tokens: 5, completion_tokens: 2 }
  const frame = { model: 'Qwen3.5-397B-A17B', choices: [{ delta: { content: options.text ?? 'fixture answer' }, finish_reason: options.incomplete ? 'length' : 'stop' }], ...(options.noUsage ? {} : { usage }) }
  const dependencies = {
    '@/lib/guest-generation': { prepareGuestTurn: async () => {
      calls.push('reserve')
      if (options.denied) throw new Error('GUEST_SPEND_LIMIT')
      return { id: 'reservation', sessionId: 'session', modelId: 'model', prompt: 'fixture', providerKey: 'ollama', providerModelId: 'qwen3.5:4b', capabilities: {}, inputTokens: 20, maxOutputTokens: 256, inputPricePerMTok: '1', outputPricePerMTok: '2' }
    } },
    '@/lib/guest-reservations': { finishGuestRequest: async (...args) => { calls.push({ settlement: args.slice(1) }); if (options.settlementFailure) throw new Error('DB unavailable'); return { count: 1 } } },
    '@/lib/providers': { getTextProvider: async () => { calls.push('adapter'); return { streamText: async (modelId, messages, signal, cap) => { calls.push({ modelId, prompt: messages.at(-1).content, systemPrompt: messages[0].role === 'system' ? messages[0].content : '', cap, signal }); if (options.startupFailure) throw new Error('private credential must never escape'); return options.httpError ? new Response('{}', { status: 429 }) : new Response(`data: ${JSON.stringify(frame)}\n\ndata: [DONE]\n\n`) } } } },
    '@/lib/providers/sse': { consumeProviderEventStream },
    '@/lib/providers/errors': { getProviderErrorCode: async () => 'OLLAMA_HTTP_429' },
    '@/lib/model-capabilities': { supportsTextStreaming: () => true },
    '@/lib/flagship-models': { isAllowedChatModel: () => !options.unapproved, requiresTrainingConsent: () => false },
    '@/lib/provider-cost': { estimateProviderTokenCost },
    '@/lib/date-context': { buildRuntimeDateContext: () => 'Verified date context' },
    '@/lib/live-search-router': { classifyChatRequest: () => 'standard', formatLiveSourcesPrompt: () => '', retrieveLiveWebContext: async () => ({ sources: [], cached: false, retrievedAt: '' }) },
  }
  const source = await readFile(new URL('../src/lib/guest-stream.ts', import.meta.url), 'utf8')
  runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, {
    exports, Error, Response, ReadableStream, TextEncoder, AbortController, AbortSignal,
    require(name) { if (name === 'server-only') return {}; if (!(name in dependencies)) throw new Error(name); return dependencies[name] },
  })
  const db = { guestRequest: { findMany: async () => [] } }
  return { calls, run: (signal) => exports.streamGuestTurn(db, { token: 'fixture-token', identity: '192.0.2.1', secret: 'fixture-secret' }, {}, signal) }
}
test('guest generation reserves first, forwards only the bounded prompt and output cap, and settles before done', async () => {
  const fixture = await setup(), response = await fixture.run(), body = await response.text()
  assert.match(body, /fixture answer/); assert.match(body, /"type":"done"/); assert.doesNotMatch(body, /"type":"error"/)
  assert.deepEqual(fixture.calls.slice(0, 2), ['reserve', 'adapter'])
  assert.equal(fixture.calls[2].cap, 256); assert.equal(fixture.calls[2].prompt, 'fixture')
  assert.equal(fixture.calls[3].settlement[2], '0.000009')
  assert.equal(response.headers.get('cache-control'), 'no-store')
})
test('guest reservation refusal never reaches an inference adapter', async () => {
  const fixture = await setup({ denied: true })
  await assert.rejects(fixture.run(), /GUEST_SPEND_LIMIT/)
  assert.deepEqual(fixture.calls, ['reserve'])
})
test('startup failure and unapproved models retain cost, settle once, and hide internal errors', async () => {
  for (const options of [{ startupFailure: true }, { httpError: true }, { unapproved: true }]) {
    const fixture = await setup(options)
    await assert.rejects(fixture.run(), /GUEST_PROVIDER_UNAVAILABLE/)
    const settlements = fixture.calls.filter((value) => value.settlement)
    assert.equal(settlements.length, 1); assert.equal(settlements[0].settlement[2], null); assert.equal(settlements[0].settlement[3].success, false)
    if (options.unapproved) assert.equal(fixture.calls.includes('adapter'), false)
  }
})
test('incomplete, empty, oversized and over-quota guest responses never claim successful completion', async () => {
  for (const [options, error] of [[{ incomplete: true }, 'GUEST_RESPONSE_INCOMPLETE'], [{ text: ' ' }, 'GUEST_EMPTY_RESPONSE'], [{ text: 'x'.repeat(5000) }, 'GUEST_OUTPUT_LIMIT'], [{ usage: { prompt_tokens: 5, completion_tokens: 300 } }, 'GUEST_PROVIDER_LIMIT_EXCEEDED']]) {
    const fixture = await setup(options), body = await (await fixture.run()).text()
    assert.match(body, new RegExp(error)); assert.doesNotMatch(body, /"type":"done"/)
    assert.ok(fixture.calls.some((value) => value.settlement))
  }
})
test('guest usage is labeled estimated when missing, and database failure cannot produce done', async () => {
  const noUsage = await setup({ noUsage: true })
  assert.match(await (await noUsage.run()).text(), /"estimated":true/)
  assert.equal(noUsage.calls.find((value) => value.settlement).settlement[2], null)
  const failed = await setup({ settlementFailure: true })
  const body = await (await failed.run()).text()
  assert.match(body, /GUEST_RESPONSE_INCOMPLETE/); assert.doesNotMatch(body, /"type":"done"/)
})

test('an aborted guest request settles conservatively and never emits done', async () => {
  const fixture = await setup(), abort = new AbortController()
  abort.abort()
  const body = await (await fixture.run(abort.signal)).text()
  assert.match(body, /GUEST_CANCELED/); assert.doesNotMatch(body, /"type":"done"/)
  assert.equal(fixture.calls.find((value) => value.settlement).settlement[3].success, false)
})
