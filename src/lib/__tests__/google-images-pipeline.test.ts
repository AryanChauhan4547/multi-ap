import assert from 'node:assert/strict'
import test from 'node:test'
import { getNextGoogleKey, getGoogleKeys } from '../google-images-pipeline.ts'

test('getNextGoogleKey rotates through keys', () => {
  process.env.GOOGLE_CSE_KEYS = 'key1,key2,key3'
  process.env.GOOGLE_CSE_CXS = 'cx1,cx2,cx3'
  const key1 = getNextGoogleKey()
  const key2 = getNextGoogleKey()
  const key3 = getNextGoogleKey()
  const key4 = getNextGoogleKey() // should wrap
  assert.equal(key1?.key, 'key1')
  assert.equal(key2?.key, 'key2')
  assert.equal(key3?.key, 'key3')
  assert.equal(key4?.key, 'key1')
})

test('getGoogleKeys returns correct structure', () => {
  process.env.GOOGLE_CSE_KEYS = 'key1,key2'
  process.env.GOOGLE_CSE_CXS = 'cx1,cx2'
  const keys = getGoogleKeys()
  assert.equal(keys.length, 2)
  assert.equal(keys[0].key, 'key1')
  assert.equal(keys[0].cx, 'cx1')
})