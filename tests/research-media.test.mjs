import assert from 'node:assert/strict'
import test from 'node:test'
import { getExternalImageSearchLinks, getResearchMediaAvailability, resolveImageSubject, searchResearchMedia } from '../src/lib/research-media.ts'

const envKeys = ['BRAVE_SEARCH_API_KEY', 'GOOGLE_CUSTOM_SEARCH_API_KEY', 'GOOGLE_CSE_CX']

async function withEnv(values, run) {
  const previous = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]))
  for (const key of envKeys) {
    if (values[key] === undefined) delete process.env[key]
    else process.env[key] = values[key]
  }
  try { return await run() }
  finally {
    for (const key of envKeys) {
      if (previous[key] === undefined) delete process.env[key]
      else process.env[key] = previous[key]
    }
  }
}

function response(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

test('image subject resolution corrects a close spelling and rejects a different person', async (t) => {
  const signal = new AbortController().signal
  let title = 'Shahid Kapoor'
  t.mock.method(globalThis, 'fetch', async (input) => {
    const url = new URL(String(input))
    assert.equal(url.hostname, 'en.wikipedia.org')
    assert.equal(url.searchParams.get('gsrsearch'), 'sahid kapoor')
    return response({ query: { pages: [{
      pageid: 42,
      title,
      original: { source: 'https://upload.wikimedia.org/photo.jpg', width: 1600, height: 1000 },
    }] } })
  })
  assert.equal(await resolveImageSubject('sahid kapoor', signal), 'Shahid Kapoor')
  title = 'Ranbir Kapoor'
  assert.equal(await resolveImageSubject('sahid kapoor', signal), 'sahid kapoor')
})

test('free providers return normalized public results without credentials', async () => {
  await withEnv({}, async () => {
    const requests = []
    const originalFetch = globalThis.fetch
    globalThis.fetch = async (input) => {
      const url = new URL(String(input))
      requests.push(url)
      if (url.hostname === 'api.openverse.org') return response({ results: [{ id: 'ov-1', title: 'Aurora &amp; sky', url: 'https://images.example.test/ov.jpg', thumbnail: 'https://images.example.test/ov-thumb.jpg', foreign_landing_url: 'https://example.test/ov', creator: 'A Photographer', license: 'cc-by', license_url: 'https://creativecommons.org/licenses/by/4.0/', attribution: 'Photo by A Photographer', width: 1200, height: 800 }] })
      if (url.hostname === 'commons.wikimedia.org') return response({ query: { pages: [{ pageid: 42, title: 'File:Commons photo.jpg', index: 1, imageinfo: [{ url: 'https://upload.wikimedia.org/commons/photo.jpg', thumburl: 'https://upload.wikimedia.org/commons/thumb/photo.jpg', descriptionurl: 'https://commons.wikimedia.org/wiki/File:Commons_photo.jpg', mime: 'image/jpeg', width: 900, height: 600, extmetadata: { Artist: { value: 'Commons Author' }, LicenseShortName: { value: 'CC BY-SA 4.0' }, LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0/' }, Attribution: { value: 'Commons Author / collection' } } }] }] } })
      if (url.hostname === 'images-api.nasa.gov') return response({ collection: { items: [{ data: [{ nasa_id: 'NASA-1', title: 'Aurora from orbit', photographer: 'NASA/JPL', description: 'Earth observation' }], links: [{ rel: 'preview', href: 'https://images-assets.nasa.gov/image/NASA-1/NASA-1~thumb.jpg' }] }] } })
      if (url.hostname === 'collectionapi.metmuseum.org' && url.pathname.endsWith('/search')) return response({ objectIDs: [11] })
      if (url.hostname === 'collectionapi.metmuseum.org') return response({ isPublicDomain: true, primaryImageSmall: 'https://images.metmuseum.org/11-small.jpg', primaryImage: 'https://images.metmuseum.org/11.jpg', objectURL: 'https://www.metmuseum.org/art/collection/search/11', title: 'Met artwork', artistDisplayName: 'Met Artist', creditLine: 'Gift of a collector' })
      if (url.hostname === 'api.artic.edu') return response({ config: { iiif_url: 'https://www.artic.edu/iiif/2' }, data: [{ id: 22, title: 'AIC artwork', artist_display: 'AIC Artist', image_id: 'abc123', is_public_domain: true, api_link: 'https://api.artic.edu/api/v1/artworks/22', credit_line: 'Public domain' }] })
      throw new Error(`Unexpected request: ${url.hostname}${url.pathname}`)
    }
    try {
      const media = await searchResearchMedia('aurora landscape', new AbortController().signal, { kind: 'image', limit: 10 })
      assert.deepEqual(new Set(media.map((item) => item.provider)), new Set(['Openverse', 'Wikimedia Commons', 'NASA', 'The Met', 'Art Institute of Chicago']))
      const openverse = media.find((item) => item.provider === 'Openverse')
      assert.equal(openverse.title, 'Aurora & sky')
      assert.equal(openverse.creator, 'A Photographer')
      assert.equal(openverse.license, 'cc-by')
      assert.equal(media.find((item) => item.provider === 'Wikimedia Commons')?.license, 'CC BY-SA 4.0')
      assert.equal(media.find((item) => item.provider === 'The Met')?.license, 'Public Domain')
      assert.equal(media.find((item) => item.provider === 'Art Institute of Chicago')?.url, 'https://www.artic.edu/iiif/2/abc123/full/843,/0/default.jpg')
      assert.equal(media.find((item) => item.provider === 'Art Institute of Chicago')?.source, 'https://api.artic.edu/api/v1/artworks/22')
      assert.ok(media.every((item) => item.id && item.title && item.url.startsWith('https://') && item.source.startsWith('https://')))
      assert.equal(requests.length, 36) // 6 expanded queries x 6 requests (Openverse, Commons, NASA, Met search + object, AIC); no-key credential providers are skipped.
      assert.ok(requests.some((url) => url.pathname.endsWith('/v1.1/search')))
      assert.ok(requests.some((url) => url.pathname === '/api/v1/artworks/search' && url.searchParams.get('query[bool][must][0][term][is_public_domain]') === 'true'))
    } finally {
      globalThis.fetch = originalFetch
    }
  })
})

test('provider failures and missing credentials do not break remaining free results', async () => {
  await withEnv({}, async () => {
    const originalFetch = globalThis.fetch
    globalThis.fetch = async (input) => {
      const url = new URL(String(input))
      if (url.hostname === 'api.openverse.org') return response({}, 429)
      if (url.hostname === 'commons.wikimedia.org') return response({ query: { pages: [{ pageid: 77, title: 'File:survivor.jpg', imageinfo: [{ url: 'https://upload.wikimedia.org/commons/survivor.jpg', thumburl: 'https://upload.wikimedia.org/commons/thumb/survivor.jpg', descriptionurl: 'https://commons.wikimedia.org/wiki/File:survivor.jpg', mime: 'image/jpeg' }] }] } })
      if (url.hostname === 'images-api.nasa.gov' || url.hostname === 'collectionapi.metmuseum.org' || url.hostname === 'api.artic.edu') throw new Error('temporary provider outage')
      throw new Error(`Credentialed provider should not be called without credentials: ${url.hostname}`)
    }
    try {
      const availability = getResearchMediaAvailability()
      assert.equal(availability.openverse, true)
      assert.equal(availability.wikimedia, true)
      assert.equal(availability.nasa, true)
      assert.equal(availability.met, true)
      assert.equal(availability.artic, true)
      assert.equal(availability.googleImages, false)
      assert.equal(availability.braveImages, false)
      const media = await searchResearchMedia('mountains', new AbortController().signal, { kind: 'image' })
      assert.equal(media.length, 1)
      assert.equal(media[0].sourceLabel, 'Wikimedia Commons')
    } finally {
      globalThis.fetch = originalFetch
    }
  })
})

test('Pinterest and Google provide encoded external searches without claiming retrieved results', () => {
  const links = getExternalImageSearchLinks('Avneet Kaur bikini & beach')
  assert.equal(links.googleImages, 'https://www.google.com/search?tbm=isch&q=Avneet%20Kaur%20bikini%20%26%20beach')
  assert.equal(links.pinterest, 'https://www.pinterest.com/search/pins/?q=Avneet%20Kaur%20bikini%20%26%20beach')
})

test('video requests keep Wikimedia Commons video support', async () => {
  await withEnv({}, async () => {
    const originalFetch = globalThis.fetch
    globalThis.fetch = async (input) => {
      const url = new URL(String(input))
      assert.equal(url.hostname, 'commons.wikimedia.org')
      return response({ query: { pages: [{ pageid: 88, title: 'File:Launch.webm', imageinfo: [{ url: 'https://upload.wikimedia.org/commons/launch.webm', thumburl: 'https://upload.wikimedia.org/commons/thumb/launch.jpg', descriptionurl: 'https://commons.wikimedia.org/wiki/File:Launch.webm', mime: 'video/webm', width: 1280, height: 720 }] }] } })
    }
    try {
      const media = await searchResearchMedia('rocket launch', new AbortController().signal, { kind: 'video' })
      assert.equal(media.length, 1)
      assert.equal(media[0].kind, 'video')
      assert.equal(media[0].provider, 'Wikimedia Commons')
    } finally {
      globalThis.fetch = originalFetch
    }
  })
})
