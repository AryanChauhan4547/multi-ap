import test from 'node:test'
import assert from 'node:assert/strict'
import { listProviderModels } from '../src/lib/providers/list-models.ts'

async function withFetch(provider, pages, run) {
  const keyName = { openai: 'OPENAI_API_KEY', anthropic: 'ANTHROPIC_API_KEY', gemini: 'GEMINI_API_KEY', deepseek: 'DEEPSEEK_API_KEY', groq: 'GROQ_API_KEY' }[provider]
  const oldKey = process.env[keyName]
  const oldFetch = globalThis.fetch
  process.env[keyName] = 'test-key'
  const requests = []
  globalThis.fetch = async (url, options) => {
    requests.push({ url: new URL(url), options })
    const page = pages.shift()
    return Response.json(page)
  }
  try {
    return await run(requests)
  } finally {
    globalThis.fetch = oldFetch
    if (oldKey === undefined) delete process.env[keyName]
    else process.env[keyName] = oldKey
  }
}

test('OpenAI model catalogue follows last_id cursors and uses bearer credentials', async () => {
  await withFetch('openai', [
    { data: [{ id: 'model-a' }], has_more: true, last_id: 'model-a' },
    { data: [{ id: 'model-b' }], has_more: false },
  ], async (requests) => {
    const result = await listProviderModels('openai')
    assert.deepEqual(result.models.map(({ id }) => id), ['model-a', 'model-b'])
    assert.equal(result.truncated, false)
    assert.equal(requests[1].url.searchParams.get('after'), 'model-a')
    assert.equal(requests[0].options.headers.authorization, 'Bearer test-key')
  })
})

test('Anthropic catalogue uses after_id and Gemini catalogue uses pageToken', async () => {
  await withFetch('anthropic', [
    { data: [{ id: 'claude-a' }], has_more: true, last_id: 'claude-a' },
    { data: [{ id: 'claude-b' }], has_more: false },
  ], async (requests) => {
    const result = await listProviderModels('anthropic')
    assert.equal(requests[1].url.searchParams.get('after_id'), 'claude-a')
    assert.equal(requests[0].options.headers['x-api-key'], 'test-key')
    assert.deepEqual(result.models.map(({ id }) => id), ['claude-a', 'claude-b'])
  })

  await withFetch('gemini', [
    { models: [{ name: 'models/gemini-a', displayName: 'Gemini A' }], nextPageToken: 'page-2' },
    { models: [{ name: 'models/gemini-b' }] },
  ], async (requests) => {
    const result = await listProviderModels('gemini')
    assert.equal(requests[1].url.searchParams.get('pageToken'), 'page-2')
    assert.equal(requests[0].options.headers['x-goog-api-key'], 'test-key')
    assert.deepEqual(result.models.map(({ id }) => id), ['gemini-a', 'gemini-b'])
  })
})

test('model catalogue stops after five pages and reports truncation', async () => {
  const pages = Array.from({ length: 5 }, (_, index) => ({ data: [{ id: `model-${index}` }], has_more: true, last_id: `model-${index}` }))
  await withFetch('openai', pages, async (requests) => {
    const result = await listProviderModels('openai')
    assert.equal(requests.length, 5)
    assert.equal(result.models.length, 5)
    assert.equal(result.truncated, true)
  })
})

test('DeepSeek model discovery uses the official models list and bearer key', async () => {
  await withFetch('deepseek', [
    { data: [{ id: 'deepseek-test', name: 'DeepSeek Test' }] },
  ], async (requests) => {
    const result = await listProviderModels('deepseek')
    assert.equal(requests[0].url.toString(), 'https://api.deepseek.com/models')
    assert.equal(requests[0].options.headers.authorization, 'Bearer test-key')
    assert.deepEqual(result, {
      models: [{ id: 'deepseek-test', displayName: 'DeepSeek Test' }],
      truncated: false,
    })
  })
})

test('Groq model discovery uses OpenAI-compatible models list and bearer key', async () => {
  await withFetch('groq', [
    { data: [{ id: 'openai/gpt-oss-120b' }, { id: 'qwen/qwen3.8-27b' }] },
  ], async (requests) => {
    const result = await listProviderModels('groq')
    assert.equal(requests[0].url.toString(), 'https://api.groq.com/openai/v1/models')
    assert.equal(requests[0].options.headers.authorization, 'Bearer test-key')
    assert.deepEqual(result.models.map(({ id }) => id), ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b'])
    assert.equal(result.truncated, false)
  })
})
