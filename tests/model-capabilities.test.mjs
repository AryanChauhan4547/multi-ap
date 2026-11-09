import assert from 'node:assert/strict'
import test from 'node:test'
import { supportsTextStreaming } from '../src/lib/model-capabilities.ts'

test('legacy capability metadata remains text-compatible', () => {
  assert.equal(supportsTextStreaming(null), true)
  assert.equal(supportsTextStreaming(undefined), true)
  assert.equal(supportsTextStreaming({ providerOwnedBy: 'provider' }), true)
})

test('explicit non-streaming and generation-only models are excluded from text chat', () => {
  assert.equal(supportsTextStreaming({ streaming: false }), false)
  assert.equal(supportsTextStreaming({ imageGeneration: true }), false)
  assert.equal(supportsTextStreaming({ videoGeneration: true }), false)
  assert.equal(supportsTextStreaming({ audioGeneration: true }), false)
})

test('multimodal models that explicitly stream text remain eligible for text chat', () => {
  assert.equal(supportsTextStreaming({ streaming: true, imageGeneration: true }), true)
})
