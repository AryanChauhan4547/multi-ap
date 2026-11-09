import test from 'node:test'
import assert from 'node:assert/strict'
import { listProviderModels } from '../src/lib/providers/list-models.ts'

async function withFetch(provider, pages, run) {
  const keyName = { openai: 'OPENAI_API_KEY', anthropic: 'ANTHROPIC_API_KEY', gemini: 'GEMINI_API_KEY', xai: 'XAI_API_KEY', deepseek: 'DEEPSEEK_API_KEY', alibaba: 'DASHSCOPE_API_KEY', openrouter: 'OPENROUTER_API_KEY', mistral: 'MISTRAL_API_KEY', cohere: 'COHERE_API_KEY', moonshot: 'MOONSHOT_API_KEY', groq: 'GROQ_API_KEY' }[provider]
  const oldKey = process.env[keyName]
  const oldBaseUrl = process.env.DASHSCOPE_BASE_URL
  const oldFetch = globalThis.fetch
  process.env[keyName] = 'test-key'
  if (provider === 'alibaba') process.env.DASHSCOPE_BASE_URL = 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1'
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
    if (provider === 'alibaba') {
      if (oldBaseUrl === undefined) delete process.env.DASHSCOPE_BASE_URL
      else process.env.DASHSCOPE_BASE_URL = oldBaseUrl
    }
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

test('xAI model discovery uses its language-model catalogue and bearer key', async () => {
  await withFetch('xai', [
    { models: [{ id: 'grok-test', name: 'Grok Test' }] },
  ], async (requests) => {
    const result = await listProviderModels('xai')
    assert.equal(requests[0].url.toString(), 'https://api.x.ai/v1/language-models')
    assert.equal(requests[0].options.headers.authorization, 'Bearer test-key')
    assert.deepEqual(result, {
      models: [{ id: 'grok-test', displayName: 'Grok Test' }],
      truncated: false,
    })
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

test('Alibaba model discovery filters text models and follows native page numbers', async () => {
  await withFetch('alibaba', [
    { output: { total: 101, page_no: 1, page_size: 100, models: [{
      model: 'qwen-a', name: 'Qwen A', description: 'Qwen text model',
      capabilities: ['TG', 'Reasoning'], features: ['function-calling'],
      inference_metadata: { request_modality: ['Text'], response_modality: ['Text'] },
      model_info: { context_window: 131072, max_output_tokens: 8192 },
      prices: [{ prices: [
        { type: 'input_token', price: '2', price_unit: 'per million tokens' },
        { type: 'output_token', price: '8', price_unit: 'per million tokens' },
      ] }],
    }] } },
    { output: { total: 101, page_no: 2, page_size: 100, models: [{ model: 'qwen-b', name: 'Qwen B' }] } },
  ], async (requests) => {
    const result = await listProviderModels('alibaba')
    assert.equal(requests[0].url.toString(), 'https://dashscope-intl.aliyuncs.com/api/v1/models?capabilities=TG&page_size=100&page_no=1&language=en-US')
    assert.equal(requests[1].url.searchParams.get('page_no'), '2')
    assert.equal(requests[0].options.headers.authorization, 'Bearer test-key')
    assert.deepEqual(result, {
      models: [{
        id: 'qwen-a', displayName: 'Qwen A', description: 'Qwen text model', contextWindow: 131072,
        maxOutputTokens: 8192, inputPricePerMTok: '2', outputPricePerMTok: '8',
        capabilities: {
          streaming: true, toolCalling: true, structuredOutput: false, reasoning: true,
          modalities: { input: ['Text'], output: ['Text'] }, providerFeatures: ['function-calling'],
        },
      }, { id: 'qwen-b', displayName: 'Qwen B' }],
      truncated: false,
    })
  })
})

test('OpenRouter model discovery returns exact model slugs from its official catalogue', async () => {
  await withFetch('openrouter', [
    { data: [{
      id: 'qwen/qwen-test', name: 'Qwen Test', description: 'Hosted text model', context_length: 200000,
      top_provider: { max_completion_tokens: 32768 }, pricing: { prompt: '0.00000015', completion: '0.0000006' },
      architecture: { input_modalities: ['text', 'image'], output_modalities: ['text'] },
      supported_parameters: ['tools', 'temperature'],
    }, { id: 'openai/gpt-test', name: 'GPT Test' }] },
  ], async (requests) => {
    const result = await listProviderModels('openrouter')
    assert.equal(requests[0].url.toString(), 'https://openrouter.ai/api/v1/models')
    assert.equal(requests[0].options.headers.authorization, 'Bearer test-key')
    assert.deepEqual(result, {
      models: [
        {
          id: 'qwen/qwen-test', displayName: 'Qwen Test', description: 'Hosted text model', contextWindow: 200000,
          maxOutputTokens: 32768, inputPricePerMTok: '0.15', outputPricePerMTok: '0.6',
          capabilities: {
            streaming: true, toolCalling: true,
            modalities: { input: ['text', 'image'], output: ['text'] },
            supportedParameters: ['tools', 'temperature'],
          },
        },
        { id: 'openai/gpt-test', displayName: 'GPT Test' },
      ],
      truncated: false,
    })
  })
})

test('Mistral discovery filters archived and non-chat models and retains model capabilities', async () => {
  await withFetch('mistral', [
    [
      {
        id: 'mistral-large-latest',
        capabilities: { completion_chat: true, function_calling: true, vision: true },
        max_context_length: 128000,
      },
      { id: 'fim-only', capabilities: { completion_chat: false, completion_fim: true } },
      { id: 'archived-chat', archived: true, capabilities: { completion_chat: true } },
    ],
  ], async (requests) => {
    const result = await listProviderModels('mistral')
    assert.equal(requests[0].url.toString(), 'https://api.mistral.ai/v1/models')
    assert.equal(requests[0].options.headers.authorization, 'Bearer test-key')
    assert.deepEqual(result, {
      models: [{
        id: 'mistral-large-latest', displayName: 'mistral-large-latest', contextWindow: 128000,
        capabilities: { streaming: true, toolCalling: true, imageInput: true, chatCompletion: true },
      }],
      truncated: false,
    })
  })
})

test('Cohere discovery follows page tokens and filters deprecated or non-chat models', async () => {
  await withFetch('cohere', [
    {
      models: [
        { name: 'command-test', is_deprecated: false, endpoints: ['chat'], context_length: 128000, features: ['tools'] },
        { name: 'deprecated-chat', is_deprecated: true, endpoints: ['chat'] },
        { name: 'rerank-only', is_deprecated: false, endpoints: ['rerank'] },
      ],
      next_page_token: 'next-page',
    },
    { models: [{ name: 'command-next', is_deprecated: false, endpoints: ['chat'] }] },
  ], async (requests) => {
    const result = await listProviderModels('cohere')
    assert.equal(requests[0].url.origin, 'https://api.cohere.com')
    assert.equal(requests[0].url.pathname, '/v1/models')
    assert.equal(requests[0].url.searchParams.get('endpoint'), 'chat')
    assert.equal(requests[1].url.searchParams.get('page_token'), 'next-page')
    assert.equal(requests[0].options.headers.authorization, 'Bearer test-key')
    assert.deepEqual(result, {
      models: [
        {
          id: 'command-test', displayName: 'command-test', contextWindow: 128000,
          capabilities: { streaming: true, toolCalling: true, imageInput: false, chatCompletion: true, features: ['tools'] },
        },
        {
          id: 'command-next', displayName: 'command-next',
          capabilities: { streaming: true, toolCalling: false, imageInput: false, chatCompletion: true, features: [] },
        },
      ],
      truncated: false,
    })
  })
})

test('Moonshot discovery uses the authenticated official model catalogue and reported capabilities', async () => {
  await withFetch('moonshot', [{ data: [
    { id: 'kimi-test', context_length: 262144, supports_image_in: true, supports_video_in: false, supports_reasoning: true },
    { id: 'kimi-reasoner-test' },
  ] }], async (requests) => {
    const result = await listProviderModels('moonshot')
    assert.equal(requests[0].url.toString(), 'https://api.moonshot.ai/v1/models')
    assert.equal(requests[0].options.headers.authorization, 'Bearer test-key')
    assert.deepEqual(result, { models: [
      { id: 'kimi-test', displayName: 'kimi-test', contextWindow: 262144, capabilities: { streaming: true, imageInput: true, videoInput: false, reasoning: true } },
      { id: 'kimi-reasoner-test', displayName: 'kimi-reasoner-test', capabilities: { streaming: true, imageInput: false, videoInput: false, reasoning: false } },
    ], truncated: false })
  })
})

test('Groq model discovery retains active model IDs and provider context limits', async () => {
  await withFetch('groq', [{ data: [
    { id: 'llama-test', active: true, owned_by: 'Meta', context_window: 131072, max_completion_tokens: 32768 },
    { id: 'old-model', active: false, context_window: 8192 },
  ] }], async (requests) => {
    const result = await listProviderModels('groq')
    assert.equal(requests[0].url.toString(), 'https://api.groq.com/openai/v1/models')
    assert.equal(requests[0].options.headers.authorization, 'Bearer test-key')
    assert.deepEqual(result, {
      models: [{
        id: 'llama-test', displayName: 'llama-test', contextWindow: 131072, maxOutputTokens: 32768,
        capabilities: { streaming: true, providerOwnedBy: 'Meta' },
      }],
      truncated: false,
    })
  })
})

test('catalogue metadata is bounded to database integer and decimal storage limits', async () => {
  await withFetch('groq', [{ data: [
    { id: 'valid', active: true, context_window: 2147483647, max_completion_tokens: 2147483648 },
    { id: 'invalid id', active: true, context_window: 8192 },
    { id: 'too-large', active: true, context_window: Number.MAX_SAFE_INTEGER + 1 },
  ] }], async () => {
    const result = await listProviderModels('groq')
    assert.deepEqual(result.models.map(({ id, contextWindow, maxOutputTokens }) => ({ id, contextWindow, maxOutputTokens })), [
      { id: 'valid', contextWindow: 2147483647, maxOutputTokens: undefined },
      { id: 'too-large', contextWindow: undefined, maxOutputTokens: undefined },
    ])
  })
})

test('OpenRouter catalogue prices outside DECIMAL(14,6) are discarded and labels are bounded', async () => {
  const longDescription = 'd'.repeat(5000)
  const longName = 'n'.repeat(300)
  await withFetch('openrouter', [{ data: [{
    id: 'org/model', name: longName, description: longDescription, context_length: 128000,
    pricing: { prompt: '1000', completion: '0.000001' },
  }] }], async () => {
    const result = await listProviderModels('openrouter')
    assert.equal(result.models[0].displayName.length, 128)
    assert.equal(result.models[0].description.length, 4000)
    assert.equal(result.models[0].inputPricePerMTok, undefined)
    assert.equal(result.models[0].outputPricePerMTok, '1')
  })
})
