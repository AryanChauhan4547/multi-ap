import assert from 'node:assert/strict'
import test from 'node:test'
import {
  appendVerifiedGalleryPhoto,
  createGalleryPaginationState,
  GALLERY_PAGE_SIZE,
  getGalleryPageView,
  meetsGalleryPhotoSize,
} from '../src/lib/image-gallery.ts'
import {
  decodeMediaCursor,
  encodeMediaCursor,
  REQUESTED_PHOTO_TARGET,
  searchResearchMediaPage,
} from '../src/lib/research-media.ts'

test('controlled fixture: fills 50 -> 50 -> 1 across browser size/load failures with stable boundaries and zero duplicates', () => {
  // 120 raw candidates: 14 fail size check (< 640x480), 5 fail load check, 101 usable
  const rawPool = Array.from({ length: 120 }, (_, i) => {
    const id = `photo-${i + 1}`
    if (i < 14) {
      return { id, url: `https://images.example.test/${id}.jpg`, fullUrl: `https://images.example.test/${id}-full.jpg`, width: 320, height: 240, loadOk: true }
    }
    if (i < 19) {
      return { id, url: `https://images.example.test/${id}.jpg`, fullUrl: `https://images.example.test/${id}-full.jpg`, width: 1200, height: 800, loadOk: false }
    }
    return { id, url: `https://images.example.test/${id}.jpg`, fullUrl: `https://images.example.test/${id}-full.jpg`, width: 1200, height: 800, loadOk: true }
  })

  // Inject a duplicate of a valid photo into batch 3 to ensure cross-page dedup blocks it
  rawPool.splice(75, 0, { ...rawPool[25] })

  const state = createGalleryPaginationState()
  let cursor = 0
  const batchSize = 25

  const runBrowserVerifyAndFill = (targetPage) => {
    while (true) {
      const viewBefore = getGalleryPageView(state, targetPage, cursor < rawPool.length, false)
      if (!viewBefore.needsMoreToFillPage) break

      const batch = rawPool.slice(cursor, cursor + batchSize)
      cursor += batch.length
      for (const candidate of batch) {
        if (!candidate.loadOk) continue
        if (!meetsGalleryPhotoSize(candidate.width, candidate.height)) continue
        appendVerifiedGalleryPhoto(state, candidate)
      }
    }
    return getGalleryPageView(state, targetPage, cursor < rawPool.length, false)
  }

  // Page 1 (index 0) -> 50 usable photos
  const page1 = runBrowserVerifyAndFill(0)
  assert.equal(page1.items.length, GALLERY_PAGE_SIZE)
  assert.equal(page1.hasNextPage, true)

  // Page 2 (index 1) -> 50 usable photos
  const page2 = runBrowserVerifyAndFill(1)
  assert.equal(page2.items.length, GALLERY_PAGE_SIZE)
  assert.equal(page2.hasNextPage, true)

  // Page 3 (index 2) -> 1 usable photo, provider exhausted
  const page3 = runBrowserVerifyAndFill(2)
  assert.equal(page3.items.length, 1)
  assert.equal(page3.hasNextPage, false)
  assert.equal(page3.totalAccepted, 101)

  // Verify zero duplicates across all 3 pages
  const allIds = [...page1.items, ...page2.items, ...page3.items].map((item) => item.id)
  assert.equal(new Set(allIds).size, 101)

  // Verify page boundaries remain identical when revisiting earlier pages
  const page1Again = getGalleryPageView(state, 0, false, false)
  const page2Again = getGalleryPageView(state, 1, false, false)
  assert.deepEqual(page1Again.items.map((i) => i.id), page1.items.map((i) => i.id))
  assert.deepEqual(page2Again.items.map((i) => i.id), page2.items.map((i) => i.id))
})

test('cursor encode/decode round-trips lossless provider offsets', () => {
  const original = {
    openversePage: 3,
    wikimediaOffset: 100,
    nasaPage: 2,
    articOffset: 50,
    metOffset: null,
    googleOffset: null,
    bravePage: null,
    leadDone: true,
    searchPass: 0,
  }
  const encoded = encodeMediaCursor(original)
  const decoded = decodeMediaCursor(encoded)
  assert.deepEqual(decoded, original)
})

test('searchResearchMediaPage distinguishes empty, quota_exhausted, and supported captcha states', async () => {
  const originalFetch = globalThis.fetch

  try {
    // 1. Quota exhausted (429 from all active providers)
    globalThis.fetch = async () => new Response(JSON.stringify({ error: 'rate limit' }), { status: 429 })
    const quotaRes = await searchResearchMediaPage('forest', new AbortController().signal)
    assert.equal(quotaRes.status, 'quota_exhausted')
    assert.ok(quotaRes.quotaExhaustedProviders.length > 0)
    assert.equal(quotaRes.captcha, undefined)

    // 2. Empty result (200 with 0 items)
    globalThis.fetch = async () => new Response(JSON.stringify({ results: [], query: { pages: [] }, collection: { items: [], metadata: { total_hits: 0 } }, data: [], pagination: { total: 0 } }), { status: 200 })
    const emptyRes = await searchResearchMediaPage('zzznonexistentquery999', new AbortController().signal)
    assert.equal(emptyRes.status, 'empty')
    assert.equal(emptyRes.media.length, 0)
    assert.equal(emptyRes.captcha, undefined)

    // 3. Genuine supported CAPTCHA challenge
    globalThis.fetch = async (input) => {
      const url = new URL(String(input))
      if (url.hostname === 'api.openverse.org') {
        return new Response(JSON.stringify({
          captcha_required: true,
          challenge_url: 'https://api.openverse.org/verify',
          message: 'Please verify humanity',
        }), { status: 200 })
      }
      return new Response(JSON.stringify({ query: { pages: [] }, collection: { items: [] }, data: [] }), { status: 200 })
    }
    const captchaRes = await searchResearchMediaPage('forest', new AbortController().signal)
    assert.equal(captchaRes.status, 'captcha')
    assert.equal(captchaRes.captcha?.required, true)
    assert.equal(captchaRes.captcha?.supported, true)
    assert.equal(captchaRes.captcha?.challengeUrl, 'https://api.openverse.org/verify')

    // 4. Unsupported CAPTCHA (no challenge_url) must NOT set supported=true or status=captcha
    globalThis.fetch = async (input) => {
      const url = new URL(String(input))
      if (url.hostname === 'api.openverse.org') {
        return new Response(JSON.stringify({ captcha_required: true }), { status: 200 })
      }
      return new Response(JSON.stringify({ query: { pages: [] }, collection: { items: [] }, data: [] }), { status: 200 })
    }
    const unsupportedCaptchaRes = await searchResearchMediaPage('forest', new AbortController().signal)
    assert.notEqual(unsupportedCaptchaRes.status, 'captcha')
    assert.equal(unsupportedCaptchaRes.captcha, undefined)
    assert.equal(unsupportedCaptchaRes.limits.requestedTarget, REQUESTED_PHOTO_TARGET)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('person search in gallery mode strictly rejects random people, group photos, and credits', async () => {
  const originalFetch = globalThis.fetch
  try {
    globalThis.fetch = async (input) => {
      const url = new URL(String(input))
      if (url.hostname === 'en.wikipedia.org') {
        return new Response(JSON.stringify({
          query: {
            pages: [{
              pageid: 40203246,
              title: 'Avneet Kaur',
              original: { source: 'https://upload.wikimedia.org/avneet-lead.jpg', width: 800, height: 1000 },
              thumbnail: { source: 'https://upload.wikimedia.org/avneet-lead-thumb.jpg' },
              pageprops: { 'wikibase-shortdesc': 'Indian actress (born 2001)' },
            }],
          },
        }), { status: 200 })
      }
      if (url.hostname === 'api.openverse.org') {
        return new Response(JSON.stringify({
          results: [
            { id: '1', title: 'Avneet Kaur portrait 2026', url: 'https://images.example.test/avneet-1.jpg', thumbnail: 'https://images.example.test/avneet-1-t.jpg', foreign_landing_url: 'https://example.test/1' },
            { id: '2', title: 'Random Person at Beach', url: 'https://images.example.test/random.jpg', thumbnail: 'https://images.example.test/random-t.jpg', foreign_landing_url: 'https://example.test/2' },
            { id: '3', title: 'Avneet Kaur with Shahid Kapoor', url: 'https://images.example.test/group.jpg', thumbnail: 'https://images.example.test/group-t.jpg', foreign_landing_url: 'https://example.test/3' },
            { id: '4', title: 'Photo by Avneet Kaur', url: 'https://images.example.test/credit.jpg', thumbnail: 'https://images.example.test/credit-t.jpg', foreign_landing_url: 'https://example.test/4' },
          ],
          page_count: 1,
        }), { status: 200 })
      }
      if (url.hostname === 'commons.wikimedia.org') {
        return new Response(JSON.stringify({ query: { pages: [] } }), { status: 200 })
      }
      throw new Error(`Unexpected provider called for person search: ${url.hostname}`)
    }

    const res = await searchResearchMediaPage('Avneet Kaur', new AbortController().signal, { gallery: true })
    assert.deepEqual(res.media.map((m) => m.title), ['Avneet Kaur', 'Avneet Kaur portrait 2026'])
    assert.equal(res.limits.activeProviders.includes('NASA'), false)
    assert.equal(res.limits.activeProviders.includes('Art Institute of Chicago'), false)
  } finally {
    globalThis.fetch = originalFetch
  }
})
