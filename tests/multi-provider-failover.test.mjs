import assert from 'node:assert/strict'
import test from 'node:test'
import { FREE_TIER_MODELS, MODEL_LINEUP } from '../src/lib/flagship-models.ts'
import { OpenAICompatibleChatAdapter } from '../src/lib/providers/openai-compatible-chat.ts'
import { CohereChatAdapter } from '../src/lib/providers/cohere.ts'
import { consumeProviderEventStream } from '../src/lib/providers/sse.ts'
import {
  isFailoverEligibleError,
  isModelInCooldown,
  markModelFailure,
  markModelSuccess,
  resetFailoverTracker,
} from '../src/lib/providers/failover-tracker.ts'

function responseFromChunks(chunks) {
  const encoder = new TextEncoder()
  return new Response(
    new ReadableStream({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(encoder.encode(chunk))
        controller.close()
      },
    }),
  )
}

test('all 25 FREE_TIER_MODELS and MODEL_LINEUP labels contain zero Free text', () => {
  assert.equal(FREE_TIER_MODELS.length, 25)
  for (const model of [...MODEL_LINEUP, ...FREE_TIER_MODELS]) {
    assert.equal(/\bfree\b/i.test(model.label), false, `Found "Free" in ${model.label}`)
  }
})

test('OpenAICompatibleChatAdapter targets OpenRouter, NVIDIA, SambaNova, Mistral, and Ollama Cloud correctly', async () => {
  const originalFetch = globalThis.fetch
  const captured = []
  globalThis.fetch = async (url, init) => {
    captured.push({ url: String(url), init })
    return new Response('ok', { status: 200 })
  }

  try {
    const cases = [
      ['openrouter', 'nvidia/nemotron-3.5-lightning:free', 'https://openrouter.ai/api/v1/chat/completions'],
      ['nvidia', 'nvidia/nemotron-3-ultra-550b-a55b', 'https://integrate.api.nvidia.com/v1/chat/completions'],
      ['sambanova', 'gemma-4-31B-it', 'https://api.sambanova.ai/v1/chat/completions'],
      ['mistral', 'mistral-medium-latest', 'https://api.mistral.ai/v1/chat/completions'],
      ['ollama-cloud', 'deepseek-v4.1-flash', 'https://ollama.com/v1/chat/completions'],
    ]

    for (const [providerKey, modelId, expectedUrl] of cases) {
      captured.length = 0
      const adapter = new OpenAICompatibleChatAdapter(providerKey, 'test-key')
      await adapter.streamText(modelId, [{ role: 'user', content: 'Hi' }], undefined, 512)
      assert.equal(captured.length, 1)
      assert.equal(captured[0].url, expectedUrl)
      assert.equal(captured[0].init.headers.authorization, 'Bearer test-key')
      const body = JSON.parse(String(captured[0].init.body))
      assert.equal(body.model, modelId)
      assert.equal(body.stream, true)
    }
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('CohereChatAdapter calls /v2/chat and Cohere SSE parser streams visible text while skipping thinking', async () => {
  const originalFetch = globalThis.fetch
  let captured
  globalThis.fetch = async (url, init) => {
    captured = { url: String(url), init }
    return new Response('ok', { status: 200 })
  }

  try {
    const adapter = new CohereChatAdapter('cohere-test-key')
    await adapter.streamText('command-a-03-2025', [{ role: 'user', content: 'Hello' }], undefined, 512)
    assert.equal(captured.url, 'https://api.cohere.com/v2/chat')
    assert.equal(captured.init.headers.authorization, 'Bearer cohere-test-key')
    assert.equal(JSON.parse(String(captured.init.body)).model, 'command-a-03-2025')
  } finally {
    globalThis.fetch = originalFetch
  }

  const events = []
  const result = await consumeProviderEventStream(
    'cohere',
    responseFromChunks([
      'event: content-delta\ndata: {"type":"content-delta","delta":{"message":{"content":{"thinking":"internal"}}}}\n\n',
      'event: content-delta\ndata: {"type":"content-delta","delta":{"message":{"content":{"text":"Hello "}}}}\n\n',
      'event: content-delta\ndata: {"type":"content-delta","delta":{"message":{"content":{"text":"Cohere"}}}}\n\n',
      'event: message-end\ndata: {"type":"message-end","delta":{"finish_reason":"COMPLETE","usage":{"tokens":{"input_tokens":10,"output_tokens":4}}}}\n\n',
    ]),
    (e) => events.push(e),
  )
  assert.equal(result.text, 'Hello Cohere')
  assert.deepEqual(result.usage, { inputTokens: 10, outputTokens: 4 })
  assert.equal(events.at(-1).type, 'completed')
})

test('failover tracker cools down rate-limited models and exhausted providers, and recovers on success', () => {
  resetFailoverTracker()
  const t0 = 1_700_000_000_000

  assert.equal(isFailoverEligibleError(429, 'GROQ_RATE_LIMIT_EXCEEDED'), true)
  assert.equal(isFailoverEligibleError(402, 'SAMBANOVA_PAYMENT_METHOD_REQUIRED'), true)
  assert.equal(isFailoverEligibleError(503, 'GEMINI_UNAVAILABLE'), true)
  assert.equal(isFailoverEligibleError(null, 'CLIENT_CANCELLED'), false)
  assert.equal(isFailoverEligibleError(null, 'GENERATION_PAUSED'), false)
  assert.equal(isFailoverEligibleError(null, 'GROQ_RESPONSE_INCOMPLETE_MAX_TOKENS'), false)

  // Rate limit cools down just the model for 90s
  markModelFailure('model-a', 'groq', 429, 'GROQ_RATE_LIMIT_EXCEEDED', t0)
  assert.equal(isModelInCooldown('model-a', 'groq', t0 + 10_000), true)
  assert.equal(isModelInCooldown('model-b', 'groq', t0 + 10_000), false)
  assert.equal(isModelInCooldown('model-a', 'groq', t0 + 91_000), false)

  // 402 payment/quota exhaustion cools down the entire provider for 10 min
  markModelFailure('model-x', 'sambanova', 402, 'SAMBANOVA_HTTP_402', t0)
  assert.equal(isModelInCooldown('model-x', 'sambanova', t0 + 60_000), true)
  assert.equal(isModelInCooldown('model-y', 'sambanova', t0 + 60_000), true)
  assert.equal(isModelInCooldown('model-y', 'sambanova', t0 + 11 * 60_000), false)

  // Success clears cooldown
  markModelFailure('model-c', 'nvidia', 503, 'NVIDIA_HTTP_503', t0)
  assert.equal(isModelInCooldown('model-c', 'nvidia', t0 + 5_000), true)
  markModelSuccess('model-c', 'nvidia')
  assert.equal(isModelInCooldown('model-c', 'nvidia', t0 + 5_000), false)
})
