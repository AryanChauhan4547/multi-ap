import test from 'node:test'
import assert from 'node:assert/strict'
import { modelPricingSchema } from '../src/lib/model-pricing-policy.ts'

test('model pricing accepts null and canonical non-negative per-million token prices', () => {
  assert.deepEqual(modelPricingSchema.parse({ inputPricePerMTok: '0.125', outputPricePerMTok: '12' }), {
    inputPricePerMTok: '0.125', outputPricePerMTok: '12',
  })
  assert.deepEqual(modelPricingSchema.parse({ inputPricePerMTok: null, outputPricePerMTok: '99999999.999999' }), {
    inputPricePerMTok: null, outputPricePerMTok: '99999999.999999',
  })
})

test('model pricing rejects negative, exponent, imprecise, and unknown values', () => {
  for (const invalid of ['-0.1', '1e-6', '01.2', '100000000', '1.1234567', '']) {
    assert.equal(modelPricingSchema.safeParse({ inputPricePerMTok: invalid, outputPricePerMTok: null }).success, false)
  }
  assert.equal(modelPricingSchema.safeParse({ inputPricePerMTok: null, outputPricePerMTok: null, currency: 'USD' }).success, false)
})
