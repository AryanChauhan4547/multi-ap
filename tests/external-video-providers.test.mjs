import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  linkOnlyVideoProviders,
  providerSearchUrl,
  validateProviderUrl,
} from '../src/lib/media-providers/external-video-providers.ts'

test('external directory contains only unique, HTTPS, link-only provider records', () => {
  const ids = new Set()
  for (const provider of linkOnlyVideoProviders) {
    assert.equal(provider.integrationType, 'link_only')
    assert.ok(provider.category)
    assert.ok(provider.regionAvailability)
    assert.equal(ids.has(provider.id), false)
    ids.add(provider.id)
    assert.ok(validateProviderUrl(provider, provider.websiteUrl))
  }
})

test('verified provider search links encode the user query and keep the provider host', () => {
  const provider = linkOnlyVideoProviders.find(({ id }) => id === 'tnaflix')
  const url = new URL(providerSearchUrl(provider, 'romance & summer'))
  assert.equal(url.origin, 'https://www.tnaflix.com')
  assert.equal(url.pathname, '/search')
  assert.equal(url.searchParams.get('what'), 'romance & summer')
})

test('providers without a verified search pattern return no fabricated search URL', () => {
  const provider = linkOnlyVideoProviders.find(({ id }) => id === 'pornhub')
  assert.equal(providerSearchUrl(provider, 'topic'), null)
  assert.equal(providerSearchUrl(provider, '  '), null)
  assert.equal(providerSearchUrl(provider, 'x'.repeat(121)), null)
})

test('invalid or off-provider links are rejected', () => {
  const provider = linkOnlyVideoProviders.find(({ id }) => id === 'xvideos')
  for (const url of [
    'http://www.xvideos.com/',
    'https://www.xvideos.com.evil.example/',
    'https://attacker.example/',
    'https://user:pass@www.xvideos.com/',
    'javascript:alert(1)',
    'not a URL',
  ]) {
    assert.equal(validateProviderUrl(provider, url), null)
  }
})
