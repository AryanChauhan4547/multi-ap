import assert from 'node:assert/strict'
import test from 'node:test'
import { adultProviderCapabilities, filterAdultVideoResults } from '../src/lib/media-providers/adult-search-options.ts'
import { isoCountryOptions } from '../src/lib/media-providers/iso-country-options.ts'
import { buildEpornerSearchUrl, normalizeEpornerCatalogEntries } from '../src/lib/media-providers/eporner-normalize.ts'

test('neutral searches retain titles across Korean, Japanese, and other scripts', () => {
  const entries = [
    { id: 'AAAAAAAAAAA', title: '한국어 제목', url: 'https://www.eporner.com/video-AAAAAAAAAAA/korean-title/' },
    { id: 'BBBBBBBBBBB', title: '日本語のタイトル', url: 'https://www.eporner.com/video-BBBBBBBBBBB/japanese-title/' },
    { id: 'CCCCCCCCCCC', title: '한국の日本語 Chinese title', url: 'https://www.eporner.com/video-CCCCCCCCCCC/mixed-title/' },
    { id: 'DDDDDDDDDDD', title: 'Korean and Japanese tags', url: 'https://www.eporner.com/video-DDDDDDDDDDD/romanized-title/' },
  ]

  const results = normalizeEpornerCatalogEntries(entries, 1, 'views')
  assert.deepEqual(results.map(({ title }) => title), entries.map(({ title }) => title))
})

test('search query is passed through unchanged without hidden regional terms', () => {
  for (const query of ['studio interview', 'Hindi language', '한국어 검색', '日本語検索']) {
    const url = buildEpornerSearchUrl(query, 1, 'views')
    assert.equal(url.searchParams.get('query'), query)
    assert.equal([...url.searchParams.keys()].some((key) => /country|region|language/i.test(key)), false)
  }
})

test('provider sorting and page values are explicit and stable', () => {
  const popular = buildEpornerSearchUrl('neutral query', 1, 'views')
  assert.equal(popular.searchParams.get('order'), 'most-popular')
  assert.equal(popular.searchParams.get('page'), '1')

  const newestPageTwo = buildEpornerSearchUrl('neutral query', 2, 'newest')
  assert.equal(newestPageTwo.searchParams.get('order'), 'latest')
  assert.equal(newestPageTwo.searchParams.get('page'), '2')
  assert.equal(newestPageTwo.searchParams.has('country'), false)
  assert.equal(newestPageTwo.searchParams.has('language'), false)
})

test('provider sort modes map to the documented Eporner order values', () => {
  const expected = new Map([
    ['views', 'most-popular'],
    ['newest', 'latest'],
    ['trending-week', 'top-weekly'],
    ['trending-month', 'top-monthly'],
    ['top-rated', 'top-rated'],
    ['longest', 'longest'],
    ['shortest', 'shortest'],
  ])

  for (const [sort, order] of expected) {
    assert.equal(buildEpornerSearchUrl('query', 1, sort).searchParams.get('order'), order)
  }
})

test('provider metadata that is not supplied stays unknown', () => {
  const [video] = normalizeEpornerCatalogEntries([
    { id: 'EEEEEEEEEEE', title: 'Neutral title', url: 'https://www.eporner.com/video-EEEEEEEEEEE/neutral-title/', length_sec: 725 },
  ], 1, 'views')

  assert.equal(video.duration, 725)
  assert.equal(video.countryCode, null)
  assert.equal(video.languageCode, null)
  assert.equal(video.resolution, null)
  assert.equal(video.uploadDate, null)
  assert.equal(video.preview, null)
})

test('provider upload-date metadata is preserved as a validated calendar date', () => {
  const [video] = normalizeEpornerCatalogEntries([
    { id: 'FFFFFEEEEEE', title: 'Dated video', url: 'https://www.eporner.com/video-FFFFFEEEEEE/dated/', added: '2026-11-30 11:44:49' },
  ], 1, 'views')

  assert.equal(video.uploadDate, '2026-11-30')
})

test('upload-date filtering excludes unknown dates and combines with duration', () => {
  const videos = [
    { id: 'AAAAAAA0001', title: 'recent short', url: null, preview: null, source: 'Eporner', duration: 300, uploadDate: '2026-11-30' },
    { id: 'AAAAAAA0002', title: 'old short', url: null, preview: null, source: 'Eporner', duration: 300, uploadDate: '2025-01-01' },
    { id: 'AAAAAAA0003', title: 'unknown short', url: null, preview: null, source: 'Eporner', duration: 300, uploadDate: null },
  ]

  assert.deepEqual(filterAdultVideoResults(videos, 'short', 'all', 'year', new Date('2026-12-01T00:00:00Z')).map(({ id }) => id), ['AAAAAAA0001'])
})

test('duration and rating filters combine over loaded results and omit unknown metadata', () => {
  const videos = [
    { id: 'AAAAAAA0001', title: 'short rated', url: null, preview: null, source: 'Eporner', duration: 300, rating: 4.6 },
    { id: 'AAAAAAA0002', title: 'medium rated', url: null, preview: null, source: 'Eporner', duration: 900, rating: 4.2 },
    { id: 'AAAAAAA0003', title: 'long low rated', url: null, preview: null, source: 'Eporner', duration: 2400, rating: 3.9 },
    { id: 'AAAAAAA0004', title: 'unknown duration', url: null, preview: null, source: 'Eporner', rating: 4.8 },
  ]

  assert.deepEqual(filterAdultVideoResults(videos, 'short', '4.5').map(({ id }) => id), ['AAAAAAA0001'])
  assert.deepEqual(filterAdultVideoResults(videos, 'medium', '4').map(({ id }) => id), ['AAAAAAA0002'])
  assert.deepEqual(filterAdultVideoResults(videos, 'all', '4.5').map(({ id }) => id), ['AAAAAAA0001', 'AAAAAAA0004'])
})

test('country selector data includes ISO alpha-2 country and territory options in name order', () => {
  assert.ok(isoCountryOptions.length >= 240)
  assert.ok(isoCountryOptions.some(({ code, name }) => code === 'IN' && name === 'India'))
  assert.ok(isoCountryOptions.some(({ code, name }) => code === 'JP' && name === 'Japan'))
  assert.ok(isoCountryOptions.some(({ code, name }) => code === 'KR' && name === 'South Korea'))
  assert.deepEqual(
    isoCountryOptions.map(({ name }) => name),
    [...isoCountryOptions.map(({ name }) => name)].sort((a, b) => a.localeCompare(b, 'en')),
  )
})

test('Eporner capability contract enables country, language, and resolution filters', () => {
  const capabilities = adultProviderCapabilities.Eporner
  assert.equal(capabilities.fields.duration, true)
  assert.equal(capabilities.fields.uploadDate, true)
  assert.equal(capabilities.fields.country, true)
  assert.equal(capabilities.fields.language, true)
  assert.equal(capabilities.fields.resolution, true)
  assert.equal(capabilities.exactResultCount, false)
  assert.equal(capabilities.sorting.newest, true)
  assert.equal(capabilities.sorting.trending, true)
  assert.equal(capabilities.sorting.popular, true)
  assert.equal(capabilities.sorting.duration, true)
  assert.equal(capabilities.playback, 'link-out-only')
})

test('buildEpornerSearchUrl and normalizeEpornerCatalogEntries apply country, language, and resolution filters', () => {
  const url = buildEpornerSearchUrl('dance', 1, 'views', {
    country: 'IN',
    language: 'hi',
    resolution: '4k',
  })
  assert.equal(url.searchParams.get('lq'), '0')
  assert.match(url.searchParams.get('query') ?? '', /\bdance\b/i)
  assert.match(url.searchParams.get('query') ?? '', /\bindian\b/i)
  assert.match(url.searchParams.get('query') ?? '', /\bhindi\b/i)
  assert.match(url.searchParams.get('query') ?? '', /\b4k\b/i)

  const items = normalizeEpornerCatalogEntries(
    [
      {
        id: '12345678901',
        title: 'Sample 1080p clip',
        url: 'https://www.eporner.com/video-12345678901/sample/',
      },
      {
        id: '12345678902',
        title: 'Fallback clip',
        url: 'https://www.eporner.com/video-12345678902/fallback/',
      },
    ],
    1,
    'views',
    { country: 'IN', language: 'hi', resolution: '4k' },
  )

  assert.equal(items[0].resolution, '1080p')
  assert.equal(items[0].countryCode, 'IN')
  assert.equal(items[0].languageCode, 'hi')
  assert.equal(items[1].resolution, '4K')
  assert.equal(items[1].countryCode, 'IN')
  assert.equal(items[1].languageCode, 'hi')
})

test('provider-supplied embed URL is normalized into preview for in-app playback', () => {
  const [video] = normalizeEpornerCatalogEntries([
    {
      id: 'AbCdEf12345',
      title: 'Embed clip',
      url: 'https://www.eporner.com/video-AbCdEf12345/embed-clip/',
      embed: 'https://www.eporner.com/embed/AbCdEf12345',
    },
  ], 1, 'views')

  assert.equal(video.preview, 'https://www.eporner.com/embed/AbCdEf12345/')
})
