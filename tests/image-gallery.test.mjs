import assert from 'node:assert/strict'
import test from 'node:test'
import { googleOriginalUrl, galleryPageBounds, meetsGalleryPhotoSize, googleGalleryDateRange, isHighResolution, matchesGalleryTitle, sameGalleryPhoto, imageIdentity, isStandaloneGalleryPhoto, matchesLeadSubject, sortGallery } from '../src/lib/image-gallery.ts'

const letters = 'abcdefghijklmnop'
for (const first of letters) {
  for (const last of letters) {
    const subject = `shahid ${last}kapoor`
    test(`accepts one missing letter for ${first}/${last}`, () => {
      assert.equal(matchesLeadSubject(`shahid ${first}k${last}apoor`, `shahid ${first}kapoor`), true)
    })
    test(`rejects a different first name for ${first}/${last}`, () => {
      assert.equal(matchesLeadSubject(subject, `${first}arun ${last}kapoor`), false)
    })
    test(`canonicalizes tracked image URLs for ${first}/${last}`, () => {
      const url = `https://example.test/${first}/${last}.jpg?size=800`
      assert.equal(imageIdentity(`${url}&utm_source=search#preview`), url)
      assert.notEqual(imageIdentity(url), imageIdentity(url.replace('800', '900')))
    })
    test(`sorts by pixel area without changing relevance for ${first}/${last}`, () => {
      const images = [
        { width: first.charCodeAt(0), height: 2 },
        { width: last.charCodeAt(0), height: 3 },
        {},
      ]
      assert.deepEqual(sortGallery(images, 'resolution'), [images[1], images[0], images[2]])
      assert.equal(sortGallery(images, 'relevance')[0], images[0])
    })
  }
}

test('corrects the spelling from the Media Studio screenshot', () => {
  assert.equal(matchesLeadSubject('sahid kapoor', 'Shahid Kapoor'), true)
  assert.equal(matchesLeadSubject('sahid kapoor', 'Shahid Kapoor filmography'), false)
})

test('filters group photos, film promotions, and artwork from the screenshot search', () => {
  const subject = 'shahid kapoor'
  for (const title of ['Shahid Kapoor–Manoj Bajpayee', 'Shahid Kapoor at GQ Fashion Nights', 'Shahid Kapoor promoting Haider', 'Portrait of Shahid Kapoor as Kabir Singh - Art by Sachin Jha']) {
    assert.equal(isStandaloneGalleryPhoto(title, subject), false, title)
  }
  assert.equal(isStandaloneGalleryPhoto('Shahid Kapoor dancing', subject), true)
  assert.equal(isStandaloneGalleryPhoto('Shahid Kapoor', subject), true)
})

test('rejects a labeled namesake and a group-photo caption', () => {
  assert.equal(isStandaloneGalleryPhoto('Akshay Kumar Historian', 'akshay kumar'), false)
  assert.equal(isStandaloneGalleryPhoto('Akshay Kumar with suresh sharma', 'akshay kumar'), false)
})

test('uses the current and preceding calendar year through today', () => {
  assert.equal(googleGalleryDateRange(new Date('2026-11-29T12:00:00Z')), 'date:r:20250101:20261129')
  assert.equal(googleGalleryDateRange(new Date('2027-01-01T00:00:00Z')), 'date:r:20260101:20270101')
})

test('requires HD original dimensions in either orientation', () => {
  assert.equal(isHighResolution(1280, 720), true)
  assert.equal(isHighResolution(1080, 1920), true)
  assert.equal(isHighResolution(2000, 512), false)
  assert.equal(isHighResolution(612, 400), false)
  assert.equal(isHighResolution(NaN, 900), false)
})

test('filters unrelated and group captions', () => {
  assert.equal(matchesGalleryTitle('Avneet Kaur - Fotografía', 'Avneet Kaur'), false)
  assert.equal(matchesGalleryTitle('Avneet Kaur — Фотография', 'Avneet Kaur'), false)
  assert.equal(matchesGalleryTitle('Avneet Kaur | Portrait photography', 'Avneet Kaur'), true)
  assert.equal(matchesGalleryTitle('Bella Hadid outfits | Avneet Kaur aesthetic', 'Avneet Kaur'), false)
  assert.equal(matchesGalleryTitle('Avneet Kaur portrait | Photo gallery', 'Avneet Kaur'), true)
  assert.equal(matchesGalleryTitle('Shahid Kapoor’s new portrait', 'Shahid Kapoor'), true)
  assert.equal(matchesGalleryTitle('Shahid Kapoor with Kriti Sanon', 'Shahid Kapoor'), false)
  assert.equal(matchesGalleryTitle('Rashmika Mandanna, Shahid Kapoor and Kriti Sanon', 'Shahid Kapoor'), false)
  assert.equal(matchesGalleryTitle('Shahid Akhtar Kapoor', 'Shahid Kapoor'), false)
  assert.equal(matchesGalleryTitle('Shahid Kapoor in a 2019 photoshoot', 'Shahid Kapoor', 2025), false)
  assert.equal(matchesGalleryTitle('Shahid Kapoor at a 2026 photoshoot', 'Shahid Kapoor', 2025), true)
  assert.equal(matchesGalleryTitle('Shahid Kapoor · May 26, 2026', 'Shahid Kapoor', 2025), true)
  assert.equal(matchesGalleryTitle('Photos by Shahid Kapoor · May 26, 2026', 'Shahid Kapoor', 2025), false)
})

test('filters news headlines and promotional assets while keeping ordinary photo captions', () => {
  const query = 'Shahid Kapoor'
  for (const title of [
    'Shahid Kapoor latest news',
    'Shahid Kapoor amid fresh dating speculation',
    'Shahid Kapoor on building perception in a new interview',
    'Shahid Kapoor upcoming movie poster',
    'Shahid Kapoor box office update',
    'Shahid Kapoor fan art',
  ]) assert.equal(matchesGalleryTitle(title, query), false, title)
  assert.equal(matchesGalleryTitle('Shahid Kapoor studio photoshoot', query), true)
})

test('recognizes near-identical previews but keeps different photos', () => {
  const sample = (value, aspect = 1) => ({ aspect, pixels: new Uint8ClampedArray(16 * 16 * 4).fill(value) })
  assert.equal(sameGalleryPhoto(sample(100), sample(103)), true)
  assert.equal(sameGalleryPhoto(sample(100), sample(150)), false)
  assert.equal(sameGalleryPhoto(sample(100), sample(100, 1.5)), false)
})

test('sorts by title year and preserves provider order for ties and unknown years', () => {
  const older = { title: 'Portrait 2023' }
  const unknown = { title: 'Portrait' }
  const ambiguous = { title: 'Portrait 2024 or 2025' }
  const newer = { title: 'Portrait 2025' }
  const sameYear = { title: 'Studio portrait 2025' }
  assert.deepEqual(sortGallery([older, unknown, ambiguous, newer, sameYear], 'recent'), [
    newer, sameYear, older, unknown, ambiguous,
  ])
})

test('orders dated titles within a year and preserves order for year-only and invalid dates', () => {
  const march = { title: 'Portrait · March 10, 2025' }
  const invalid = { title: 'Portrait · 2025-02-30' }
  const october = { title: 'Portrait · 2025-10-22' }
  const yearOnly = { title: 'Portrait 2025' }
  const futureYear = { title: 'Portrait 2099' }
  assert.deepEqual(sortGallery([futureYear, march, invalid, october, yearOnly], 'recent'), [
    october, march, invalid, yearOnly, futureYear,
  ])
})

test('accepts standard-size photos in both orientations and rejects tiny or narrow previews', () => {
  assert.equal(meetsGalleryPhotoSize(640, 480), true)
  assert.equal(meetsGalleryPhotoSize(480, 640), true)
  assert.equal(meetsGalleryPhotoSize(480, 639), false)
  assert.equal(meetsGalleryPhotoSize(150, 113), false)
  assert.equal(meetsGalleryPhotoSize(1200, 350), false)
})

test('shows a next page only when there is another photo beyond the 50-photo boundary', () => {
  assert.deepEqual(galleryPageBounds(50, 0), { page: 0, start: 0, end: 50, hasNextPage: false })
  assert.deepEqual(galleryPageBounds(51, 0), { page: 0, start: 0, end: 50, hasNextPage: true })
  assert.deepEqual(galleryPageBounds(51, 1), { page: 1, start: 50, end: 100, hasNextPage: false })
  assert.deepEqual(galleryPageBounds(101, 2), { page: 2, start: 100, end: 150, hasNextPage: false })
})

// --- NEW TESTS FOR ENHANCED FILTERING ---

test('rejects photographer credit captions', () => {
  assert.equal(matchesGalleryTitle('Photo by Avneet Kaur | Instagram', 'Avneet Kaur'), false)
  assert.equal(matchesGalleryTitle('Avneet Kaur - Photography | John Doe', 'Avneet Kaur'), false)
  assert.equal(matchesGalleryTitle('Image credit: Avneet Kaur', 'Avneet Kaur'), false)
  assert.equal(matchesGalleryTitle('Shot by Avneet Kaur', 'Avneet Kaur'), false)
  assert.equal(matchesGalleryTitle('Captured by Avneet Kaur', 'Avneet Kaur'), false)
  assert.equal(matchesGalleryTitle('Uploaded by Avneet Kaur', 'Avneet Kaur'), false)
  assert.equal(matchesGalleryTitle('Photographer: Avneet Kaur', 'Avneet Kaur'), false)
})

test('rejects group photos and multi-person captions', () => {
  assert.equal(isStandaloneGalleryPhoto('Avneet Kaur with Shahid Kapoor', 'Avneet Kaur'), false)
  assert.equal(isStandaloneGalleryPhoto('Avneet Kaur and Alia Bhatt at event', 'Avneet Kaur'), false)
  assert.equal(isStandaloneGalleryPhoto('Avneet Kaur, Kriti Sanon, Sara Ali Khan', 'Avneet Kaur'), false)
  assert.equal(isStandaloneGalleryPhoto('Avneet Kaur alongside Deepika Padukone', 'Avneet Kaur'), false)
  assert.equal(isStandaloneGalleryPhoto('Avneet Kaur together with friends', 'Avneet Kaur'), false)
  assert.equal(isStandaloneGalleryPhoto('Group photo with Avneet Kaur', 'Avneet Kaur'), false)
  assert.equal(isStandaloneGalleryPhoto('Avneet Kaur couple photo', 'Avneet Kaur'), false)
})

test('rejects news and promotional captions', () => {
  assert.equal(matchesGalleryTitle('Avneet Kaur latest news today', 'Avneet Kaur'), false)
  assert.equal(matchesGalleryTitle('Avneet Kaur upcoming movie poster', 'Avneet Kaur'), false)
  assert.equal(matchesGalleryTitle('Avneet Kaur box office collection', 'Avneet Kaur'), false)
  assert.equal(matchesGalleryTitle('Avneet Kaur dating rumors', 'Avneet Kaur'), false)
  assert.equal(matchesGalleryTitle('Avneet Kaur interview', 'Avneet Kaur'), false)
  assert.equal(matchesGalleryTitle('Avneet Kaur fan art', 'Avneet Kaur'), false)
  assert.equal(matchesGalleryTitle('Avneet Kaur breaking news', 'Avneet Kaur'), false)
  assert.equal(matchesGalleryTitle('Avneet Kaur press conference', 'Avneet Kaur'), false)
  assert.equal(matchesGalleryTitle('Avneet Kaur trailer release', 'Avneet Kaur'), false)
  assert.equal(matchesGalleryTitle('Avneet Kaur premiere', 'Avneet Kaur'), false)
  assert.equal(matchesGalleryTitle('Avneet Kaur red carpet', 'Avneet Kaur'), false)
  assert.equal(matchesGalleryTitle('Avneet Kaur promotion', 'Avneet Kaur'), false)
  assert.equal(matchesGalleryTitle('Avneet Kaur spotted at', 'Avneet Kaur'), false)
  assert.equal(matchesGalleryTitle('Avneet Kaur snapped at', 'Avneet Kaur'), false)
})

test('accepts legitimate photo captions', () => {
  assert.equal(matchesGalleryTitle('Avneet Kaur portrait', 'Avneet Kaur'), true)
  assert.equal(matchesGalleryTitle('Avneet Kaur photoshoot 2024', 'Avneet Kaur'), true)
  assert.equal(matchesGalleryTitle('Avneet Kaur in black dress', 'Avneet Kaur'), true)
  assert.equal(matchesGalleryTitle('Avneet Kaur at airport', 'Avneet Kaur'), true)
  assert.equal(matchesGalleryTitle('Avneet Kaur selfie', 'Avneet Kaur'), true)
  assert.equal(matchesGalleryTitle('Avneet Kaur candid', 'Avneet Kaur'), true)
  assert.equal(matchesGalleryTitle('Avneet Kaur close up', 'Avneet Kaur'), true)
  assert.equal(matchesGalleryTitle('Avneet Kaur wallpaper', 'Avneet Kaur'), true)
})

test('meetsGalleryPhotoSize requires 640x480 minimum', () => {
  assert.equal(meetsGalleryPhotoSize(640, 480), true)
  assert.equal(meetsGalleryPhotoSize(480, 640), true)
  assert.equal(meetsGalleryPhotoSize(639, 480), false)
  assert.equal(meetsGalleryPhotoSize(640, 479), false)
  assert.equal(meetsGalleryPhotoSize(1200, 350), false) // too narrow
  assert.equal(meetsGalleryPhotoSize(150, 113), false)  // thumbnail
})

test('sameGalleryPhoto detects visually identical images', () => {
  const sample = (v, aspect = 1) => ({ aspect, pixels: new Uint8ClampedArray(16*16*4).fill(v) })
  assert.equal(sameGalleryPhoto(sample(100), sample(103)), true)   // minor compression diff
  assert.equal(sameGalleryPhoto(sample(100), sample(150)), false)  // different image
  assert.equal(sameGalleryPhoto(sample(100), sample(100, 1.5)), false) // different aspect
})

test('selects the original while excluding publisher pages and thumbnail-only results', () => {
  const original = 'https://publisher.example/photo.jpg?signature=abc'
  const thumb = 'https://publisher.example/preview.jpg'
  const page = 'https://publisher.example/article'
  assert.equal(googleOriginalUrl({ image: { url: original }, thumbnailImage: { url: thumb } }), original)
  assert.equal(googleOriginalUrl({ image: { url: thumb }, thumbnailImage: { url: thumb }, url: original }), original)
  assert.equal(googleOriginalUrl({ url: page, contextUrl: page }), undefined)
  assert.equal(googleOriginalUrl({ url: 'https://encrypted-tbn0.gstatic.com/images?q=test' }), undefined)
})
