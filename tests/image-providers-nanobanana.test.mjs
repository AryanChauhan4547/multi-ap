import assert from 'node:assert/strict'
import test from 'node:test'
import { FREE_TIER_MODELS, MODEL_LINEUP } from '../src/lib/flagship-models.ts'
import { GeminiImageAdapter } from '../src/lib/providers/gemini-image.ts'
import { HfZeroGpuImageAdapter } from '../src/lib/providers/hf-zerogpu-image.ts'
import { rankAutoCandidates } from '../src/lib/auto-router.ts'

test('no model label in MODEL_LINEUP or FREE_TIER_MODELS exposes the word Free', () => {
  for (const model of [...MODEL_LINEUP, ...FREE_TIER_MODELS]) {
    assert.equal(/\bfree\b/i.test(model.label), false, `Unexpected "Free" label on ${model.label}`)
  }
})

test('GeminiImageAdapter uses generateContent with IMAGE modality for Nano Banana models', async () => {
  const originalFetch = globalThis.fetch
  const calls = []
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init })
    return new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                { text: 'Minimal yellow banana icon' },
                { inlineData: { mimeType: 'image/png', data: Buffer.from('fake-png').toString('base64') } },
              ],
            },
          },
        ],
        usageMetadata: { promptTokenCount: 12, candidatesTokenCount: 256 },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    )
  }

  try {
    const adapter = new GeminiImageAdapter('test-gemini-key')
    const result = await adapter.generateImage({
      prompt: 'Minimal yellow banana icon',
      modelId: 'gemini-2.5-flash-image',
      size: '1792x1024',
      n: 1,
    })

    assert.equal(calls.length, 1)
    assert.ok(calls[0].url.endsWith('/models/gemini-2.5-flash-image:generateContent'))
    const payload = JSON.parse(String(calls[0].init.body))
    assert.deepEqual(payload.generationConfig.responseModalities, ['TEXT', 'IMAGE'])
    assert.equal(payload.generationConfig.imageConfig.aspectRatio, '16:9')
    assert.equal(result.urls.length, 1)
    assert.ok(result.urls[0].startsWith('data:image/png;base64,'))
    assert.deepEqual(result.revisedPrompts, ['Minimal yellow banana icon'])
    assert.deepEqual(result.usage, { inputTokens: 12, outputTokens: 256 })
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('GeminiImageAdapter preserves :predict endpoint for imagen-* models', async () => {
  const originalFetch = globalThis.fetch
  const calls = []
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init })
    return new Response(
      JSON.stringify({
        predictions: [{ bytesBase64Encoded: Buffer.from('imagen-bytes').toString('base64') }],
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    )
  }

  try {
    const adapter = new GeminiImageAdapter('test-gemini-key')
    const result = await adapter.generateImage({
      prompt: 'Mountain sunrise',
      modelId: 'imagen-3.0-generate-002',
      size: '1024x1024',
      n: 1,
    })
    assert.equal(calls.length, 1)
    assert.ok(calls[0].url.endsWith('/models/imagen-3.0-generate-002:predict'))
    assert.equal(result.urls.length, 1)
    assert.ok(result.urls[0].startsWith('data:image/png;base64,'))
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('GeminiImageAdapter surfaces clear Tier 1 guidance when Google returns limit: 0 on Nano Banana', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        error: {
          code: 429,
          message:
            'Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 0, model: gemini-2.5-flash-preview-image',
        },
      }),
      { status: 429, headers: { 'content-type': 'application/json' } },
    )

  try {
    const adapter = new GeminiImageAdapter('test-gemini-key')
    await assert.rejects(
      () => adapter.generateImage({ prompt: 'Banana', modelId: 'gemini-2.5-flash-image' }),
      /Billing Tier 1.*FLUX\.1 Schnell/i,
    )
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('HfZeroGpuImageAdapter submits to Gradio /call/infer and returns base64 data URL', async () => {
  const originalFetch = globalThis.fetch
  const calls = []
  globalThis.fetch = async (url, init) => {
    const u = String(url)
    calls.push({ url: u, method: init?.method ?? 'GET' })
    if (u.endsWith('/gradio_api/call/infer')) {
      return new Response(JSON.stringify({ event_id: 'evt-123' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    }
    if (u.endsWith('/gradio_api/call/infer/evt-123')) {
      return new Response(
        'event: heartbeat\ndata: null\n\nevent: complete\ndata: [{"url":"https://black-forest-labs-flux-1-schnell.hf.space/gradio_api/file=/tmp/out.webp"}]\n\n',
        { status: 200, headers: { 'content-type': 'text/event-stream' } },
      )
    }
    if (u.includes('/gradio_api/file=/tmp/out.webp')) {
      return new Response(Buffer.from('fake-webp-bytes'), {
        status: 200,
        headers: { 'content-type': 'image/webp' },
      })
    }
    return new Response('Not found', { status: 404 })
  }

  try {
    const adapter = new HfZeroGpuImageAdapter('')
    const result = await adapter.generateImage({
      prompt: 'Minimal ceramic teapot',
      modelId: 'black-forest-labs/FLUX.1-schnell',
      size: '512x512',
      quality: 'standard',
      n: 1,
    })

    assert.equal(calls.length, 3)
    assert.equal(result.urls.length, 1)
    assert.ok(result.urls[0].startsWith('data:image/webp;base64,'))
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('HfZeroGpuImageAdapter routes Z-Image-Turbo and detects ZeroGPU quota exhaustion cleanly', async () => {
  const originalFetch = globalThis.fetch
  const calls = []
  globalThis.fetch = async (url, init) => {
    const u = String(url)
    calls.push({ url: u, method: init?.method ?? 'GET' })
    if (u.endsWith('/gradio_api/call/generate_image')) {
      return new Response(JSON.stringify({ event_id: 'evt-zimg' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    }
    if (u.endsWith('/gradio_api/call/generate_image/evt-zimg')) {
      return new Response(
        'event: complete\ndata: [{"url":"https://mrfakename-z-image-turbo.hf.space/gradio_api/file=/tmp/z.png"}, 42]\n\n',
        { status: 200, headers: { 'content-type': 'text/event-stream' } },
      )
    }
    if (u.includes('/gradio_api/file=/tmp/z.png')) {
      return new Response(Buffer.from('fake-png-bytes'), {
        status: 200,
        headers: { 'content-type': 'image/png' },
      })
    }
    return new Response('Not found', { status: 404 })
  }

  try {
    const adapter = new HfZeroGpuImageAdapter('', 'tongyi-image')
    assert.equal(adapter.providerKey, 'tongyi-image')
    const result = await adapter.generateImage({
      prompt: 'Studio watch photo',
      modelId: 'Tongyi-MAI/Z-Image-Turbo',
      size: '1024x1024',
      n: 1,
    })
    assert.equal(calls[0].url, 'https://mrfakename-z-image-turbo.hf.space/gradio_api/call/generate_image')
    assert.ok(result.urls[0].startsWith('data:image/png;base64,'))
  } finally {
    globalThis.fetch = originalFetch
  }

  // Verify ZeroGPU quota error translation
  globalThis.fetch = async (url) => {
    const u = String(url)
    if (u.endsWith('/gradio_api/call/infer')) {
      return new Response(JSON.stringify({ event_id: 'evt-q' }), { status: 200 })
    }
    return new Response(
      'event: error\ndata: {"error":"You have exceeded your ZeroGPU runs limit.","title":"ZeroGPU quota exceeded"}\n\n',
      { status: 200 },
    )
  }
  try {
    const adapter = new HfZeroGpuImageAdapter('')
    await assert.rejects(
      () => adapter.generateImage({ prompt: 'Test', modelId: 'black-forest-labs/FLUX.1-schnell' }),
      /ZEROGPU_QUOTA_EXCEEDED/,
    )
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('rankAutoCandidates omits zero-cost 0.000000 USD text from reason strings', () => {
  const ranked = rankAutoCandidates(
    [
      {
        id: 'm1',
        displayName: 'Groq · Qwen 3.8 27B',
        provider: { key: 'groq', name: 'Groq', costCurrency: 'USD' },
        contextWindow: 131072,
        capabilities: { streaming: true },
        inputPricePerMTok: '0',
        outputPricePerMTok: '0',
        averageLatencyMs: 500,
      },
    ],
    'Hello',
    'BALANCED',
    512,
  )
  assert.equal(ranked.length, 1)
  assert.equal(/0\.000000/.test(ranked[0].reason), false)
  assert.equal(/pricing is unknown/i.test(ranked[0].reason), false)
})
