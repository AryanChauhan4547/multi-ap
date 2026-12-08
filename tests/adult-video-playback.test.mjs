import assert from 'node:assert/strict'
import { test } from 'node:test'
import { epornerListingUrl, epornerPlayerUrl, epornerThumbnailUrl } from '../src/lib/media-providers/eporner-player.ts'

const id = 'AbCdEf12345'
const embed = `https://www.eporner.com/embed/${id}/`
const listing = `https://www.eporner.com/video-${id}/catalog-title/`

test('Eporner normalizes a provider-supplied embed to the CSP-allowed player path', () => {
  assert.equal(epornerPlayerUrl(embed, id), embed)
  assert.equal(epornerPlayerUrl(embed.slice(0, -1) + '?option=value', id), embed + '?option=value')
  assert.equal(epornerListingUrl(listing, id), listing)
  assert.equal(epornerListingUrl(listing, id.toLowerCase()), null)
})

test('Eporner leaves playback unavailable for missing, mismatched, or unsupported sources', () => {
  for (const value of [null, listing, embed + 'extra', embed.replace(id, id.toLowerCase()), embed.replace('www.eporner.com', 'www.eporner.com.example.org'), embed.replace('https:', 'http:'), embed.replace('https://', 'https://credentials@')]) {
    assert.equal(epornerPlayerUrl(value, id), null)
  }
})

test('Eporner retains the official CDN image and rejects non-provider or invalid thumbnails', () => {
  const image = 'https://static-ca-cdn.eporner.com/thumbs/catalog.jpg'
  assert.equal(epornerThumbnailUrl(image), image)
  for (const value of [null, 'catalog.jpg', 'https://eporner.com.example.org/catalog.jpg', 'http://static-ca-cdn.eporner.com/thumbs/catalog.jpg']) {
    assert.equal(epornerThumbnailUrl(value), null)
  }
})
