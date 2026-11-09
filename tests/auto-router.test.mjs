import test from 'node:test'
import assert from 'node:assert/strict'
import { classifyAutoTask, rankAutoCandidates } from '../src/lib/auto-router.ts'

const model = (id, overrides = {}) => ({
  id,
  displayName: id,
  provider: { key: 'openai', name: 'OpenAI', costCurrency: 'USD' },
  contextWindow: 128_000,
  capabilities: {},
  inputPricePerMTok: '1',
  outputPricePerMTok: '2',
  averageLatencyMs: 1000,
  ...overrides,
})

test('auto router classifies common task types with specific matches before general requests', () => {
  assert.equal(classifyAutoTask('Debug this TypeScript stack trace'), 'DEBUGGING')
  assert.equal(classifyAutoTask('Write a Python function to sort records'), 'CODING')
  assert.equal(classifyAutoTask('Solve this probability equation'), 'MATHEMATICS')
  assert.equal(classifyAutoTask('Summarize the key points'), 'SUMMARIZATION')
  assert.equal(classifyAutoTask('Hello there'), 'GENERAL')
})

test('router excludes models with insufficient context and ranks coding-specialist candidates', () => {
  const candidates = [
    model('generic'),
    model('Code Specialist', { capabilities: { coding: true } }),
    model('too-small', { contextWindow: 128 }),
  ]
  const ranked = rankAutoCandidates(candidates, 'Implement a JavaScript function', 'CODING', 512)
  assert.equal(ranked[0].candidate.id, 'Code Specialist')
  assert.equal(ranked.some((item) => item.candidate.id === 'too-small'), false)
  assert.equal(ranked[0].task, 'CODING')
})

test('budget profile requires known estimates in the requested currency and within the cap', () => {
  const candidates = [
    model('cheap', { inputPricePerMTok: '0.1', outputPricePerMTok: '0.2' }),
    model('expensive', { inputPricePerMTok: '10', outputPricePerMTok: '20' }),
    model('unknown', { inputPricePerMTok: null, outputPricePerMTok: null }),
    model('other-currency', { provider: { key: 'mistral', name: 'Mistral', costCurrency: 'EUR' } }),
  ]
  const ranked = rankAutoCandidates(candidates, 'Explain this', 'BUDGET', 100, { amount: 0.001, currency: 'USD' })
  assert.deepEqual(ranked.map((item) => item.candidate.id), ['cheap'])
})

test('fastest profile prefers models with measured recent latency', () => {
  const ranked = rankAutoCandidates([
    model('slow', { averageLatencyMs: 2500 }),
    model('fast', { averageLatencyMs: 100 }),
    model('unknown-latency', { averageLatencyMs: null }),
  ], 'What is the weather?', 'FASTEST')
  assert.equal(ranked[0].candidate.id, 'fast')
  assert.equal(ranked.at(-1).candidate.id, 'unknown-latency')
})

test('balanced profile does not compare numeric prices across currencies', () => {
  const usd = model('A model', { inputPricePerMTok: '100', outputPricePerMTok: '100' })
  const eur = model('B model', { provider: { key: 'mistral', name: 'Mistral', costCurrency: 'EUR' }, inputPricePerMTok: '0.01', outputPricePerMTok: '0.01' })
  const ranked = rankAutoCandidates([usd, eur], 'Explain this', 'BALANCED')
  assert.equal(ranked[0].candidate.id, 'A model')
  assert.equal(ranked[0].estimatedCost > ranked[1].estimatedCost, true)
})

test('auto cost estimates include server-provided conversation history that fits model context', () => {
  const candidate = model('history-aware', { inputPricePerMTok: '1000', outputPricePerMTok: '1000', contextWindow: 4096 })
  const withoutHistory = rankAutoCandidates([candidate], 'hi', 'BALANCED', 10)[0]
  const withHistory = rankAutoCandidates([candidate], 'hi', 'BALANCED', 10, null, [{ role: 'user', content: 'x'.repeat(4000) }])[0]
  assert.ok(withHistory.estimatedCost > withoutHistory.estimatedCost)
})
