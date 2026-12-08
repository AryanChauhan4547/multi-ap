import assert from 'node:assert/strict'
import test from 'node:test'
import { fetchValidatedImage } from '../src/lib/image-proxy-core.ts'

const VALID_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l1sAAAAASUVORK5CYII=',
  'base64',
)

function response(status, body, headers = {}) {
  return new Response(body, { status, headers })
}

function url(path = '/image.png') {
  return new URL(`https://images.example${path}`)
}

function options(fetchImpl, extra = {}) {
  return {
    fetchImpl,
    isAllowedHost: async (hostname) => hostname === 'images.example' || hostname === 'cdn.example',
    ...extra,
  }
}

test('accepts a correctly typed and signed raster image', async () => {
  const result = await fetchValidatedImage(url(), options(async () => response(200, VALID_PNG, { 'content-type': 'image/png' })))
  assert.equal(result.contentType, 'image/png')
  assert.deepEqual(result.bytes, VALID_PNG)
})

test('rejects Cloudflare challenge HTML without retrying or bypassing the challenge', async () => {
  const challenge = response(403, '<html><title>Just a moment...</title></html>', {
    'content-type': 'text/html; charset=utf-8',
    'cf-mitigated': 'challenge',
  })
  await assert.rejects(fetchValidatedImage(url(), options(async () => challenge)), /HTTP_403/)
})

test('rejects HTML bodies even when a provider labels them as an image', async () => {
  const html = '<!doctype html><html>blocked</html>'
  await assert.rejects(
    fetchValidatedImage(url(), options(async () => response(200, html, { 'content-type': 'image/jpeg' }))),
    /bytes do not match/,
  )
})

test('rejects provider HTTP 403 and 502 responses', async (t) => {
  for (const status of [403, 502]) {
    await t.test(String(status), async () => {
      await assert.rejects(
        fetchValidatedImage(url(), options(async () => response(status, 'upstream unavailable'))),
        new RegExp(`HTTP_${status}`),
      )
    })
  }
})

test('rejects missing and non-image content types', async (t) => {
  for (const headers of [{}, { 'content-type': 'text/plain' }, { 'content-type': 'image/svg+xml' }]) {
    await t.test(JSON.stringify(headers), async () => {
      await assert.rejects(
        fetchValidatedImage(url(), options(async () => response(200, VALID_PNG, headers))),
        /supported raster image/,
      )
    })
  }
})

test('aborts timed out provider requests at the configured bound', async () => {
  await assert.rejects(
    fetchValidatedImage(url(), options(async (_url, init) => {
      assert.equal(init.signal.aborted, false)
      throw new DOMException('Provider request timed out', 'TimeoutError')
    }, { timeoutMs: 5 })),
    (error) => error.name === 'TimeoutError',
  )
})

test('rejects broken thumbnail hosts before making an outbound request', async () => {
  let fetchCount = 0
  await assert.rejects(
    fetchValidatedImage(new URL('https://broken-thumbnail.example/thumb.jpg'), options(async () => {
      fetchCount++
      return response(200, VALID_PNG, { 'content-type': 'image/png' })
    })),
    /host is not allowed/,
  )
  assert.equal(fetchCount, 0)
})

test('rechecks redirect hosts and blocks redirects to private or unavailable targets', async (t) => {
  await t.test('private redirect', async () => {
    const fetchImpl = async () => response(302, '', { location: 'http://127.0.0.1/private' })
    await assert.rejects(fetchValidatedImage(url(), options(fetchImpl)), /host is not allowed/)
  })
  await t.test('unavailable DNS host', async () => {
    let fetchCount = 0
    await assert.rejects(
      fetchValidatedImage(url(), {
        fetchImpl: async () => { fetchCount++; return response(200, VALID_PNG, { 'content-type': 'image/png' }) },
        isAllowedHost: async () => false,
      }),
      /host is not allowed/,
    )
    assert.equal(fetchCount, 0)
  })
})

test('one failed provider image does not prevent other images from loading', async () => {
  const outcomes = await Promise.allSettled([
    fetchValidatedImage(url('/first.png'), options(async () => response(200, VALID_PNG, { 'content-type': 'image/png' }))),
    fetchValidatedImage(url('/blocked.png'), options(async () => response(502, 'temporarily unavailable'))),
    fetchValidatedImage(url('/third.png'), options(async () => response(200, VALID_PNG, { 'content-type': 'image/png' }))),
  ])
  assert.deepEqual(outcomes.map((outcome) => outcome.status), ['fulfilled', 'rejected', 'fulfilled'])
})

test('rejects redirects without a location and images above the byte limit', async (t) => {
  await t.test('missing redirect location', async () => {
    await assert.rejects(fetchValidatedImage(url(), options(async () => response(301, ''))), /redirected too many times/)
  })
  await t.test('oversize content length', async () => {
    await assert.rejects(
      fetchValidatedImage(url(), options(async () => response(200, VALID_PNG, {
        'content-type': 'image/png',
        'content-length': '100',
      }), { maxBytes: 10 })),
      /20 MB limit/,
    )
  })
})
