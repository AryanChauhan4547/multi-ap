import assert from 'node:assert/strict'
import test from 'node:test'
import { AnthropicMessagesAdapter } from '../src/lib/providers/anthropic.ts'
import { GeminiGenerateContentAdapter } from '../src/lib/providers/gemini.ts'
import { XAIResponsesAdapter } from '../src/lib/providers/xai.ts'
import { DeepSeekResponsesAdapter } from '../src/lib/providers/deepseek.ts'
import { AlibabaResponsesAdapter } from '../src/lib/providers/alibaba.ts'
import { OpenRouterChatCompletionsAdapter } from '../src/lib/providers/openrouter.ts'
import { MistralChatCompletionsAdapter } from '../src/lib/providers/mistral.ts'
import { CohereChatAdapter } from '../src/lib/providers/cohere.ts'
import { PerplexityAgentAdapter } from '../src/lib/providers/perplexity.ts'
import { MoonshotChatCompletionsAdapter } from '../src/lib/providers/moonshot.ts'
import { GroqChatCompletionsAdapter } from '../src/lib/providers/groq.ts'
import { consumeProviderEventStream } from '../src/lib/providers/sse.ts'

function responseFromChunks(chunks) {
  const encoder = new TextEncoder()
  return new Response(new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk))
      controller.close()
    },
  }))
}

test('Anthropic adapter uses its fixed endpoint and provider request shape', async () => {
  const originalFetch = globalThis.fetch
  let captured
  globalThis.fetch = async (url, init) => {
    captured = { url: String(url), init }
    return new Response('ok', { status: 200 })
  }
  try {
    const adapter = new AnthropicMessagesAdapter('test-secret')
    await adapter.streamText('claude-test', [
      { role: 'system', content: 'Follow instructions.' },
      { role: 'user', content: 'Hello' },
      { role: 'assistant', content: 'Hi' },
    ], undefined, 100)
    assert.equal(captured.url, 'https://api.anthropic.com/v1/messages')
    assert.equal(captured.init.headers['x-api-key'], 'test-secret')
    assert.equal(captured.init.headers['anthropic-version'], '2023-06-01')
    assert.deepEqual(JSON.parse(captured.init.body), {
      model: 'claude-test',
      max_tokens: 100,
      stream: true,
      system: 'Follow instructions.',
      messages: [{ role: 'user', content: 'Hello' }, { role: 'assistant', content: 'Hi' }],
    })
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('Moonshot adapter uses its OpenAI-compatible streaming API and completion token parameter', async () => {
  const originalFetch = globalThis.fetch
  let captured
  globalThis.fetch = async (url, init) => {
    captured = { url: String(url), init }
    return new Response('ok', { status: 200 })
  }
  try {
    const adapter = new MoonshotChatCompletionsAdapter('test-secret')
    await adapter.streamText('kimi-test', [
      { role: 'system', content: 'Follow instructions.' },
      { role: 'user', content: 'Hello' },
    ], undefined, 64)
    assert.equal(captured.url, 'https://api.moonshot.ai/v1/chat/completions')
    assert.equal(captured.init.headers.authorization, 'Bearer test-secret')
    assert.deepEqual(JSON.parse(captured.init.body), {
      model: 'kimi-test',
      messages: [{ role: 'system', content: 'Follow instructions.' }, { role: 'user', content: 'Hello' }],
      max_completion_tokens: 64,
      stream: true,
      stream_options: { include_usage: true },
    })
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('Moonshot chat-completion SSE parsing returns streamed text and usage', async () => {
  const events = []
  const response = responseFromChunks([
    'data: {"choices":[{"delta":{"content":"Kimi"}}]}\n\n',
    'data: {"choices":[{"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":12,"completion_tokens":5}}\n\n',
    'data: [DONE]\n\n',
  ])
  const result = await consumeProviderEventStream('moonshot', response, (event) => events.push(event))
  assert.equal(result.text, 'Kimi')
  assert.deepEqual(result.usage, { inputTokens: 12, outputTokens: 5 })
  assert.deepEqual(events.map((event) => event.type), ['delta', 'completed'])
})

test('Groq adapter uses the official chat-completions endpoint and bounded output field', async () => {
  const originalFetch = globalThis.fetch
  let captured
  globalThis.fetch = async (url, init) => {
    captured = { url: String(url), init }
    return new Response('ok', { status: 200 })
  }
  try {
    const adapter = new GroqChatCompletionsAdapter('test-secret')
    await adapter.streamText('llama-test', [{ role: 'user', content: 'Hello' }], undefined, 64)
    assert.equal(captured.url, 'https://api.groq.com/openai/v1/chat/completions')
    assert.equal(captured.init.headers.authorization, 'Bearer test-secret')
    assert.deepEqual(JSON.parse(captured.init.body), {
      model: 'llama-test', messages: [{ role: 'user', content: 'Hello' }], max_completion_tokens: 64, stream: true,
    })
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('Groq chat-completion SSE parsing retains output and provider token usage', async () => {
  const events = []
  const response = responseFromChunks([
    'data: {"choices":[{"delta":{"content":"Groq"}}]}\n\n',
    'data: {"choices":[{"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":9,"completion_tokens":4}}\n\n',
    'data: [DONE]\n\n',
  ])
  const result = await consumeProviderEventStream('groq', response, (event) => events.push(event))
  assert.equal(result.text, 'Groq')
  assert.deepEqual(result.usage, { inputTokens: 9, outputTokens: 4 })
  assert.deepEqual(events.map((event) => event.type), ['delta', 'completed'])
})

test('Gemini adapter keeps its API key in a header and maps assistant turns', async () => {
  const originalFetch = globalThis.fetch
  let captured
  globalThis.fetch = async (url, init) => {
    captured = { url: new URL(String(url)), init }
    return new Response('ok', { status: 200 })
  }
  try {
    const adapter = new GeminiGenerateContentAdapter('test-secret')
    await adapter.streamText('gemini-test', [
      { role: 'system', content: 'Be concise.' },
      { role: 'user', content: 'Hello' },
      { role: 'assistant', content: 'Hi' },
    ], undefined, 50)
    assert.equal(captured.url.origin, 'https://generativelanguage.googleapis.com')
    assert.equal(captured.url.pathname, '/v1beta/models/gemini-test:streamGenerateContent')
    assert.equal(captured.url.searchParams.get('alt'), 'sse')
    assert.equal(captured.url.searchParams.has('key'), false)
    assert.equal(captured.init.headers['x-goog-api-key'], 'test-secret')
    assert.deepEqual(JSON.parse(captured.init.body), {
      systemInstruction: { parts: [{ text: 'Be concise.' }] },
      contents: [
        { role: 'user', parts: [{ text: 'Hello' }] },
        { role: 'model', parts: [{ text: 'Hi' }] },
      ],
      generationConfig: { maxOutputTokens: 50 },
    })
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('xAI adapter uses the Responses API, bearer auth, and disables upstream storage', async () => {
  const originalFetch = globalThis.fetch
  let captured
  globalThis.fetch = async (url, init) => {
    captured = { url: String(url), init }
    return new Response('ok', { status: 200 })
  }
  try {
    const adapter = new XAIResponsesAdapter('test-secret')
    await adapter.streamText('grok-test', [
      { role: 'system', content: 'Follow instructions.' },
      { role: 'user', content: 'Hello' },
    ], undefined, 80)
    assert.equal(captured.url, 'https://api.x.ai/v1/responses')
    assert.equal(captured.init.headers.authorization, 'Bearer test-secret')
    assert.deepEqual(JSON.parse(captured.init.body), {
      model: 'grok-test',
      input: [{ role: 'system', content: 'Follow instructions.' }, { role: 'user', content: 'Hello' }],
      max_output_tokens: 80,
      stream: true,
      store: false,
    })
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('DeepSeek adapter opts out of storage and explicitly disables default thinking mode', async () => {
  const originalFetch = globalThis.fetch
  let captured
  globalThis.fetch = async (url, init) => {
    captured = { url: String(url), init }
    return new Response('ok', { status: 200 })
  }
  try {
    const adapter = new DeepSeekResponsesAdapter('test-secret')
    await adapter.streamText('deepseek-test', [
      { role: 'system', content: 'Follow instructions.' },
      { role: 'user', content: 'Hello' },
    ], undefined, 80)
    assert.equal(captured.url, 'https://api.deepseek.com/responses')
    assert.equal(captured.init.headers.authorization, 'Bearer test-secret')
    assert.deepEqual(JSON.parse(captured.init.body), {
      model: 'deepseek-test',
      input: [{ role: 'system', content: 'Follow instructions.' }, { role: 'user', content: 'Hello' }],
      max_output_tokens: 80,
      reasoning: { effort: 'none' },
      stream: true,
      store: false,
    })
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('Alibaba adapter uses the official Responses endpoint with a validated regional base URL', async () => {
  const originalFetch = globalThis.fetch
  const oldBaseUrl = process.env.DASHSCOPE_BASE_URL
  process.env.DASHSCOPE_BASE_URL = 'https://dashscope-us.aliyuncs.com/compatible-mode/v1'
  let captured
  globalThis.fetch = async (url, init) => {
    captured = { url: String(url), init }
    return new Response('ok', { status: 200 })
  }
  try {
    const adapter = new AlibabaResponsesAdapter('test-secret')
    await adapter.streamText('qwen-test', [
      { role: 'system', content: 'Follow instructions.' },
      { role: 'user', content: 'Hello' },
    ], undefined, 80)
    assert.equal(captured.url, 'https://dashscope-us.aliyuncs.com/compatible-mode/v1/responses')
    assert.equal(captured.init.headers.authorization, 'Bearer test-secret')
    assert.deepEqual(JSON.parse(captured.init.body), {
      model: 'qwen-test',
      input: [{ role: 'system', content: 'Follow instructions.' }, { role: 'user', content: 'Hello' }],
      max_output_tokens: 80,
      stream: true,
    })
    process.env.DASHSCOPE_BASE_URL = 'https://attacker.example/compatible-mode/v1'
    await assert.rejects(adapter.streamText('qwen-test', [{ role: 'user', content: 'Hello' }]), /DASHSCOPE_BASE_URL_INVALID/)
  } finally {
    globalThis.fetch = originalFetch
    if (oldBaseUrl === undefined) delete process.env.DASHSCOPE_BASE_URL
    else process.env.DASHSCOPE_BASE_URL = oldBaseUrl
  }
})

test('OpenRouter adapter uses its official chat endpoint and requests usage in streaming results', async () => {
  const originalFetch = globalThis.fetch
  let captured
  globalThis.fetch = async (url, init) => {
    captured = { url: String(url), init }
    return new Response('ok', { status: 200 })
  }
  try {
    const adapter = new OpenRouterChatCompletionsAdapter('test-secret')
    await adapter.streamText('qwen/qwen-test', [
      { role: 'system', content: 'Follow instructions.' },
      { role: 'user', content: 'Hello' },
    ], undefined, 80)
    assert.equal(captured.url, 'https://openrouter.ai/api/v1/chat/completions')
    assert.equal(captured.init.headers.authorization, 'Bearer test-secret')
    assert.deepEqual(JSON.parse(captured.init.body), {
      model: 'qwen/qwen-test',
      messages: [
        { role: 'system', content: 'Follow instructions.' },
        { role: 'user', content: 'Hello' },
      ],
      max_tokens: 80,
      stream: true,
      usage: { include: true },
    })
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('Mistral adapter uses its official Chat Completions endpoint and documented request fields', async () => {
  const originalFetch = globalThis.fetch
  let captured
  globalThis.fetch = async (url, init) => {
    captured = { url: String(url), init }
    return new Response('ok', { status: 200 })
  }
  try {
    const adapter = new MistralChatCompletionsAdapter('test-secret')
    await adapter.streamText('mistral-test', [
      { role: 'system', content: 'Follow instructions.' },
      { role: 'user', content: 'Hello' },
    ], undefined, 80)
    assert.equal(captured.url, 'https://api.mistral.ai/v1/chat/completions')
    assert.equal(captured.init.headers.authorization, 'Bearer test-secret')
    assert.deepEqual(JSON.parse(captured.init.body), {
      model: 'mistral-test',
      messages: [
        { role: 'system', content: 'Follow instructions.' },
        { role: 'user', content: 'Hello' },
      ],
      max_tokens: 80,
      stream: true,
    })
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('Cohere adapter uses its V2 streaming endpoint, bearer key, and message format', async () => {
  const originalFetch = globalThis.fetch
  let captured
  globalThis.fetch = async (url, init) => {
    captured = { url: String(url), init }
    return new Response('ok', { status: 200 })
  }
  try {
    const adapter = new CohereChatAdapter('test-secret')
    await adapter.streamText('command-test', [
      { role: 'system', content: 'Follow instructions.' },
      { role: 'user', content: 'Hello' },
    ], undefined, 80)
    assert.equal(captured.url, 'https://api.cohere.com/v2/chat')
    assert.equal(captured.init.headers.authorization, 'Bearer test-secret')
    assert.deepEqual(JSON.parse(captured.init.body), {
      model: 'command-test',
      messages: [
        { role: 'system', content: 'Follow instructions.' },
        { role: 'user', content: 'Hello' },
      ],
      max_tokens: 80,
      stream: true,
    })
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('Perplexity adapter uses the Agent API with model selection, transcript input, and streaming', async () => {
  const originalFetch = globalThis.fetch
  let captured
  globalThis.fetch = async (url, init) => {
    captured = { url: String(url), init }
    return new Response('ok', { status: 200 })
  }
  try {
    const adapter = new PerplexityAgentAdapter('test-secret')
    await adapter.streamText('openai/gpt-example', [
      { role: 'system', content: 'Follow instructions.' },
      { role: 'user', content: 'Hello' },
    ], undefined, 80)
    assert.equal(captured.url, 'https://api.perplexity.ai/v1/agent')
    assert.equal(captured.init.headers.authorization, 'Bearer test-secret')
    assert.deepEqual(JSON.parse(captured.init.body), {
      model: 'openai/gpt-example',
      input: [
        { type: 'message', role: 'system', content: 'Follow instructions.' },
        { type: 'message', role: 'user', content: 'Hello' },
      ],
      max_output_tokens: 80,
      stream: true,
    })
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('Perplexity Agent stream preserves text, usage, and exact provider cost', async () => {
  const events = []
  const result = await consumeProviderEventStream('perplexity', responseFromChunks([
    'event: response.output_text.delta\ndata: {"type":"response.output_text.delta","delta":"Grounded "}\n\n',
    'event: response.output_text.delta\ndata: {"type":"response.output_text.delta","delta":"answer [1]."}\n\n',
    'event: response.completed\ndata: {"type":"response.completed","response":{"usage":{"input_tokens":20,"output_tokens":8,"input_tokens_details":{"cached_tokens":3},"output_tokens_details":{"reasoning_tokens":2},"cost":{"total_cost":0.00125}}}}\n\n',
  ]), (event) => events.push(event))
  assert.equal(result.text, 'Grounded answer [1].')
  assert.deepEqual(result.usage, { inputTokens: 20, outputTokens: 8, cachedInputTokens: 3, reasoningTokens: 2, providerCostUsd: '0.00125' })
  assert.equal(events.at(-1).type, 'completed')
})

test('Perplexity Agent incomplete streams are not reported as completed', async () => {
  const events = []
  await assert.rejects(consumeProviderEventStream('perplexity', responseFromChunks([
    'event: response.output_text.delta\ndata: {"type":"response.output_text.delta","delta":"partial"}\n\n',
    'event: response.incomplete\ndata: {"type":"response.incomplete","response":{"status":"incomplete"}}\n\n',
  ]), (event) => events.push(event)), /PERPLEXITY_RESPONSE_INCOMPLETE/)
  assert.equal(events.some((event) => event.type === 'error'), true)
})

test('Anthropic SSE retains provider usage and text deltas', async () => {
  const events = []
  const result = await consumeProviderEventStream('anthropic', responseFromChunks([
    'event: message_start\ndata: {"type":"message_start","message":{"usage":{"input_tokens":10,"output_tokens":0,"cache_read_input_tokens":2}}}\n\n',
    'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Hello"}}\n\n',
    'event: message_delta\ndata: {"type":"message_delta","usage":{"output_tokens":3}}\n\n',
    'event: message_stop\ndata: {"type":"message_stop"}\n\n',
  ]), event => events.push(event))
  assert.equal(result.text, 'Hello')
  assert.deepEqual(result.usage, { inputTokens: 10, outputTokens: 3, cachedInputTokens: 2 })
  assert.equal(events.at(-1).type, 'completed')
})

test('Gemini SSE omits thought parts and retains final usage', async () => {
  const events = []
  const result = await consumeProviderEventStream('gemini', responseFromChunks([
    'data: {"candidates":[{"content":{"parts":[{"text":"hidden","thought":true},{"text":"Hello"}]},"finishReason":null}],"usageMetadata":{"promptTokenCount":8,"candidatesTokenCount":0}}\n\n',
    'data: {"candidates":[{"content":{"parts":[{"text":" world"}]},"finishReason":"STOP"}],"usageMetadata":{"promptTokenCount":8,"candidatesTokenCount":2,"thoughtsTokenCount":1}}\n\n',
  ]), event => events.push(event))
  assert.equal(result.text, 'Hello world')
  assert.deepEqual(result.usage, { inputTokens: 8, outputTokens: 2, reasoningTokens: 1 })
  assert.deepEqual(events.filter(event => event.type === 'delta').map(event => event.text), ['Hello', ' world'])
})

test('xAI Responses stream retains token counts and exact USD cost ticks', async () => {
  const events = []
  const result = await consumeProviderEventStream('xai', responseFromChunks([
    'event: response.output_text.delta\ndata: {"type":"response.output_text.delta","delta":"Hello"}\n\n',
    'event: response.completed\ndata: {"type":"response.completed","response":{"usage":{"input_tokens":12,"output_tokens":4,"input_tokens_details":{"cached_tokens":2},"output_tokens_details":{"reasoning_tokens":1},"cost_in_usd_ticks":123456789}}}\n\n',
  ]), event => events.push(event))
  assert.equal(result.text, 'Hello')
  assert.deepEqual(result.usage, {
    inputTokens: 12,
    outputTokens: 4,
    cachedInputTokens: 2,
    reasoningTokens: 1,
    providerCostUsd: '0.0123456789',
  })
  assert.equal(events.at(-1).type, 'completed')
})

test('DeepSeek Responses stream parses semantic SSE events and cache usage', async () => {
  const events = []
  const result = await consumeProviderEventStream('deepseek', responseFromChunks([
    'event: response.output_text.delta\ndata: {"type":"response.output_text.delta","delta":"Hello"}\n\n',
    'event: response.completed\ndata: {"type":"response.completed","response":{"usage":{"input_tokens":19,"input_tokens_details":{"cached_tokens":7},"output_tokens":6,"output_tokens_details":{"reasoning_tokens":0}}}}\n\n',
  ]), event => events.push(event))
  assert.equal(result.text, 'Hello')
  assert.deepEqual(result.usage, { inputTokens: 19, outputTokens: 6, cachedInputTokens: 7, reasoningTokens: 0 })
  assert.equal(events.at(-1).type, 'completed')
})

test('Alibaba Responses stream retains reported usage and text deltas', async () => {
  const events = []
  const result = await consumeProviderEventStream('alibaba', responseFromChunks([
    'event: response.output_text.delta\ndata: {"type":"response.output_text.delta","delta":"Qwen"}\n\n',
    'event: response.completed\ndata: {"type":"response.completed","response":{"usage":{"input_tokens":14,"output_tokens":5,"input_tokens_details":{"cached_tokens":2},"output_tokens_details":{"reasoning_tokens":1}}}}\n\n',
  ]), event => events.push(event))
  assert.equal(result.text, 'Qwen')
  assert.deepEqual(result.usage, { inputTokens: 14, outputTokens: 5, cachedInputTokens: 2, reasoningTokens: 1 })
  assert.equal(events.at(-1).type, 'completed')
})

test('OpenRouter stream retains deltas and reported cost and token details', async () => {
  const events = []
  const result = await consumeProviderEventStream('openrouter', responseFromChunks([
    'data: {"choices":[{"delta":{"content":"Hello"},"finish_reason":null}],"usage":null}\n\n',
    'data: {"choices":[{"delta":{},"finish_reason":"stop"}],"usage":null}\n\n',
    'data: {"choices":[],"usage":{"prompt_tokens":11,"completion_tokens":7,"prompt_tokens_details":{"cached_tokens":2},"completion_tokens_details":{"reasoning_tokens":3},"cost":0.00042}}\n\n',
    'data: [DONE]\n\n',
  ]), event => events.push(event))
  assert.equal(result.text, 'Hello')
  assert.deepEqual(result.usage, {
    inputTokens: 11,
    outputTokens: 7,
    cachedInputTokens: 2,
    reasoningTokens: 3,
    providerCostUsd: '0.00042',
  })
  assert.equal(events.at(-1).type, 'completed')
})

test('OpenRouter ignores provider costs outside the usage ledger precision', async () => {
  const result = await consumeProviderEventStream('openrouter', responseFromChunks([
    'data: {"choices":[{"delta":{"content":"OK"},"finish_reason":null}],"usage":null}\n\n',
    'data: {"choices":[{"delta":{},"finish_reason":"stop"}],"usage":null}\n\n',
    'data: {"choices":[],"usage":{"prompt_tokens":1,"completion_tokens":1,"cost":"999999999999999999999999999999"}}\n\n',
    'data: [DONE]\n\n',
  ]), () => {})
  assert.deepEqual(result.usage, { inputTokens: 1, outputTokens: 1 })
})

test('provider streams discard cached and reasoning counts greater than their totals', async () => {
  const result = await consumeProviderEventStream('openrouter', responseFromChunks([
    'data: {"choices":[{"delta":{"content":"OK"},"finish_reason":null}],"usage":null}\n\n',
    'data: {"choices":[{"delta":{},"finish_reason":"stop"}],"usage":null}\n\n',
    'data: {"choices":[],"usage":{"prompt_tokens":11,"completion_tokens":7,"prompt_tokens_details":{"cached_tokens":12},"completion_tokens_details":{"reasoning_tokens":8}}}\n\n',
    'data: [DONE]\n\n',
  ]), () => {})
  assert.deepEqual(result.usage, { inputTokens: 11, outputTokens: 7 })
})

test('OpenRouter stream without finish reason is rejected as incomplete', async () => {
  await assert.rejects(consumeProviderEventStream('openrouter', responseFromChunks([
    'data: {"choices":[{"delta":{"content":"partial"},"finish_reason":null}],"usage":null}\n\n',
  ]), () => {}), /OPENROUTER_STREAM_INCOMPLETE/)
})

test('Mistral chat stream parses final usage and response deltas', async () => {
  const events = []
  const result = await consumeProviderEventStream('mistral', responseFromChunks([
    'data: {"choices":[{"delta":{"content":"Bonjour"},"finish_reason":null}],"usage":null}\n\n',
    'data: {"choices":[{"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":9,"completion_tokens":4,"total_tokens":13}}\n\n',
    'data: [DONE]\n\n',
  ]), event => events.push(event))
  assert.equal(result.text, 'Bonjour')
  assert.deepEqual(result.usage, { inputTokens: 9, outputTokens: 4 })
  assert.equal(events.at(-1).type, 'completed')
})

test('Cohere V2 stream parses text events and message-end token usage', async () => {
  const events = []
  const result = await consumeProviderEventStream('cohere', responseFromChunks([
    'event: content-delta\ndata: {"type":"content-delta","delta":{"message":{"content":{"text":"Hello"}}}}\n\n',
    'event: message-end\ndata: {"type":"message-end","delta":{"finish_reason":"COMPLETE","usage":{"billed_units":{"input_tokens":8,"output_tokens":3},"tokens":{"input_tokens":12,"output_tokens":3}}}}\n\n',
  ]), event => events.push(event))
  assert.equal(result.text, 'Hello')
  assert.deepEqual(result.usage, { inputTokens: 12, outputTokens: 3 })
  assert.equal(events.at(-1).type, 'completed')
})

test('DeepSeek incomplete terminal event preserves final usage while reporting truncation', async () => {
  const events = []
  const response = responseFromChunks([
    'event: response.output_text.delta\ndata: {"type":"response.output_text.delta","delta":"partial"}\n\n',
    'event: response.incomplete\ndata: {"type":"response.incomplete","response":{"incomplete_details":{"reason":"max_output_tokens"},"usage":{"input_tokens":12,"input_tokens_details":{"cached_tokens":3},"output_tokens":8,"output_tokens_details":{"reasoning_tokens":0}}}}\n\n',
  ])
  await assert.rejects(consumeProviderEventStream('deepseek', response, event => events.push(event)), /DEEPSEEK_RESPONSE_INCOMPLETE_MAX_OUTPUT_TOKENS/)
  assert.deepEqual(events.filter((event) => event.type === 'completed').at(-1).usage, {
    inputTokens: 12,
    outputTokens: 8,
    cachedInputTokens: 3,
    reasoningTokens: 0,
  })
})

test('provider SSE parser caps cumulative output even when its caller ignores deltas', async () => {
  const delta = (text) => `data: ${JSON.stringify({ type: 'response.output_text.delta', delta: text })}\n\n`
  await assert.rejects(
    consumeProviderEventStream('openai', responseFromChunks([delta('x'.repeat(600_000)), delta('y'.repeat(600_000))]), () => {}),
    /PROVIDER_OUTPUT_LIMIT_EXCEEDED/,
  )
})
