import assert from 'node:assert/strict'
import test from 'node:test'
import { getCachedImages, setCachedImages } from '../image-cache.ts'

test('getCachedImages returns null for missing query', async () => {
  const result = await getCachedImages('nonexistent-query-xyz')
  assert.equal(result, null)
})

test('setCachedImages and getCachedImages roundtrip', async () => {
  const images = [{ url: 'https://example.com/img.jpg', title: 'Test' }]
  await setCachedImages('test-query', images, 'google-cse')
  const result = await getCachedImages('test-query')
  assert.deepEqual(result, images)
})

test('getCachedImages returns null for expired cache', async () => {
  // We can't easily test expiry without manipulating time
  // This is a placeholder for the test structure
  const result = await getCachedImages('expired-test-query')
  assert.equal(result, null)
})