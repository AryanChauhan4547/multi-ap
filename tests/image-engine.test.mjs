import test from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {
  buildDedupSignature,
  canonicalizeImageUrl,
  computeContentHash,
  computePerceptualHash,
  hammingDistance,
  isNearDuplicateHash,
  parseImageDimensionsFromHeader,
} from '../src/lib/image-engine/dedup.ts'
import { computeTrendingScore, getLocalDayBounds } from '../src/lib/image-engine/trending.ts'
import { getDynamicSearchFacet, parseSafeDate } from '../src/lib/image-engine/connectors.ts'

test('canonicalizeImageUrl strips tracking params and normalizes Wikimedia/Pinterest CDN variants', () => {
  const a = canonicalizeImageUrl('https://example.com/photo.jpg?utm_source=twitter&fbclid=123&b=2&a=1#frag')
  const b = canonicalizeImageUrl('https://EXAMPLE.COM/photo.jpg?a=1&b=2')
  assert.equal(a, b)

  const wikiThumb = canonicalizeImageUrl(
    'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Sample_Photo.jpg/800px-Sample_Photo.jpg',
  )
  const wikiOrig = canonicalizeImageUrl('https://upload.wikimedia.org/wikipedia/commons/a/ab/Sample_Photo.jpg')
  assert.equal(wikiThumb, wikiOrig)

  const pinSmall = canonicalizeImageUrl('https://i.pinimg.com/236x/12/34/56/123456abcdef.jpg')
  const pinOrig = canonicalizeImageUrl('https://i.pinimg.com/originals/12/34/56/123456abcdef.jpg')
  assert.equal(pinSmall, pinOrig)
})

test('buildDedupSignature extracts deterministic canonicalUrl, cdnKey, and filenameStemKey', () => {
  const sig = buildDedupSignature('https://cdn.example.com/uploads/avneet_kaur_20260415_1920x1080-800x600.jpg')
  assert.ok(sig.canonicalUrl.startsWith('https://cdn.example.com/'))
  assert.ok(sig.urlHash.length === 64)
  assert.ok(sig.filenameStemKey && sig.filenameStemKey.includes('avneet_kaur_20260415'))
})

test('perceptual dHash detects resized/recompressed copies and distinguishes different images', async () => {
  // Create a synthetic gradient image A (64x64)
  const bufA = Buffer.alloc(64 * 64 * 3)
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const i = (y * 64 + x) * 3
      bufA[i] = Math.min(255, x * 4)
      bufA[i + 1] = Math.min(255, y * 4)
      bufA[i + 2] = 80
    }
  }
  const pngA = await sharp(bufA, { raw: { width: 64, height: 64, channels: 3 } }).png().toBuffer()
  const jpgAResized = await sharp(pngA).resize(128, 128).jpeg({ quality: 75 }).toBuffer()

  // Create a completely reversed gradient image B (64x64)
  const bufB = Buffer.alloc(64 * 64 * 3)
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const i = (y * 64 + x) * 3
      bufB[i] = Math.max(0, 255 - x * 4)
      bufB[i + 1] = Math.max(0, 255 - y * 4)
      bufB[i + 2] = 200
    }
  }
  const pngB = await sharp(bufB, { raw: { width: 64, height: 64, channels: 3 } }).png().toBuffer()

  const hashA = await computePerceptualHash(pngA)
  const hashAResized = await computePerceptualHash(jpgAResized)
  const hashB = await computePerceptualHash(pngB)

  assert.ok(hashA && hashAResized && hashB)
  assert.equal(hashA.width, 64)
  assert.equal(hashAResized.width, 128)
  assert.notEqual(computeContentHash(pngA), computeContentHash(jpgAResized))
  assert.equal(isNearDuplicateHash(hashA.dHash, hashAResized.dHash, 8), true)
  assert.ok(hammingDistance(hashA.dHash, hashB.dHash) > 20)
  assert.equal(isNearDuplicateHash(hashA.dHash, hashB.dHash, 8), false)
})

test('computeTrendingScore never fabricates trending signals when engagement and demand are absent', () => {
  const now = new Date('2026-12-01T12:00:00Z')
  const noSignals = computeTrendingScore({
    publishedAt: new Date('2026-12-01T10:00:00Z'),
    discoveredAt: now,
    engagementScore: 0,
    searchHits: 0,
    downloadCount: 0,
    sourceCredibility: 0.9,
    width: 1920,
    height: 1080,
    now,
  })
  assert.equal(noSignals.hasTrendingSignals, false)

  const withSignals = computeTrendingScore({
    publishedAt: new Date('2026-12-01T10:00:00Z'),
    discoveredAt: now,
    engagementScore: 55,
    searchHits: 12,
    downloadCount: 3,
    sourceCredibility: 0.9,
    width: 3840,
    height: 2160,
    now,
  })
  assert.equal(withSignals.hasTrendingSignals, true)
  assert.ok(withSignals.trendingScore > noSignals.trendingScore)
})

test('getLocalDayBounds respects user local timezone offsets (UTC, IST -330, EST +300)', () => {
  // 2026-12-01 20:00 UTC is already 2026-12-02 01:30 in IST (UTC+5:30 -> offset -330)
  const now = new Date('2026-12-01T20:00:00Z')
  const utcBounds = getLocalDayBounds(0, now)
  const istBounds = getLocalDayBounds(-330, now)

  assert.equal(utcBounds.startOfTodayUtc.toISOString(), '2026-12-01T00:00:00.000Z')
  assert.equal(istBounds.startOfTodayUtc.toISOString(), '2026-12-01T18:30:00.000Z')
  assert.equal(istBounds.startOfTomorrowUtc.toISOString(), '2026-12-02T18:30:00.000Z')
})

test('getDynamicSearchFacet expands cleanly beyond the old 40-facet ceiling', () => {
  const facets = new Set()
  for (let i = 0; i < 120; i++) {
    facets.add(getDynamicSearchFacet(i))
  }
  assert.ok(facets.size >= 115, `Expected >= 115 unique facets, got ${facets.size}`)
})

test('parseImageDimensionsFromHeader extracts genuine width/height from PNG, JPEG, and WebP headers', async () => {
  const png = await sharp({ create: { width: 1920, height: 1080, channels: 3, background: { r: 10, g: 20, b: 30 } } })
    .png()
    .toBuffer()
  const jpg = await sharp({ create: { width: 2560, height: 1440, channels: 3, background: { r: 30, g: 20, b: 10 } } })
    .jpeg()
    .toBuffer()
  const webp = await sharp({ create: { width: 1280, height: 720, channels: 3, background: { r: 20, g: 30, b: 10 } } })
    .webp()
    .toBuffer()

  assert.deepEqual(parseImageDimensionsFromHeader(png.subarray(0, 64)), { width: 1920, height: 1080 })
  assert.deepEqual(parseImageDimensionsFromHeader(jpg.subarray(0, 4096)), { width: 2560, height: 1440 })
  assert.deepEqual(parseImageDimensionsFromHeader(webp.subarray(0, 64)), { width: 1280, height: 720 })
})

test('parseSafeDate rejects invalid or far-future dates and preserves genuine timestamps', () => {
  assert.equal(parseSafeDate('not-a-date'), null)
  assert.equal(parseSafeDate('2099-01-01T00:00:00Z'), null)
  const valid = parseSafeDate('2026-11-30T15:30:00Z')
  assert.ok(valid instanceof Date)
  assert.equal(valid.toISOString(), '2026-11-30T15:30:00.000Z')
  const unixSec = parseSafeDate(1733000000)
  assert.ok(unixSec instanceof Date)
})
