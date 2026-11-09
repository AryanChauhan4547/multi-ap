import assert from 'node:assert/strict'
import test from 'node:test'
import { planInputSchema, validatePlanSemantics } from '../src/lib/plan-input.ts'

const operationalModels = new Set(['openai:gpt-test', 'anthropic:claude-test'])

function plan(overrides = {}) {
  return planInputSchema.parse({
    key: 'starter',
    name: 'Starter',
    description: null,
    monthlyPriceMinor: 49900,
    yearlyPriceMinor: 499000,
    currency: 'INR',
    trialDays: 0,
    monthlyTokenAllowance: '100000',
    isActive: true,
    featureEntitlements: { features: ['chat'], modelIds: ['openai:gpt-test'] },
    ...overrides,
  })
}

test('paid plans accept only operational model entitlements and valid feature dependencies', () => {
  assert.equal(validatePlanSemantics(plan(), operationalModels), null)
  const comparison = plan({ featureEntitlements: { features: ['chat', 'compare'], modelIds: ['openai:gpt-test', 'anthropic:claude-test'] } })
  assert.equal(validatePlanSemantics(comparison, operationalModels), null)
})

test('comparison entitlement requires chat and at least two operational models', () => {
  const noChat = plan({ featureEntitlements: { features: ['compare'], modelIds: ['openai:gpt-test', 'anthropic:claude-test'] } })
  assert.equal(validatePlanSemantics(noChat, operationalModels), 'Comparison access requires chat access.')
  const oneModel = plan({ featureEntitlements: { features: ['chat', 'compare'], modelIds: ['openai:gpt-test'] } })
  assert.equal(validatePlanSemantics(oneModel, operationalModels), 'A comparison plan must include at least two models.')
})

test('free trial requires a positive duration, allowance, and chat model', () => {
  const valid = plan({
    key: 'free-trial', name: 'Free Trial', monthlyPriceMinor: null, yearlyPriceMinor: null,
    trialDays: 7, monthlyTokenAllowance: '25000',
  })
  assert.equal(validatePlanSemantics(valid, operationalModels), null)
  assert.match(validatePlanSemantics(plan({ key: 'free-trial', trialDays: 0 }), operationalModels), /1 to 90 days/)
  assert.match(validatePlanSemantics(plan({ key: 'free-trial', monthlyTokenAllowance: null, trialDays: 7 }), operationalModels), /positive monthly token allowance/)
})

test('plan input rejects duplicate, unsupported, or malformed entitlements', () => {
  assert.throws(() => plan({ featureEntitlements: { features: ['chat', 'chat'], modelIds: ['openai:gpt-test'] } }))
  assert.throws(() => plan({ featureEntitlements: { features: ['image'], modelIds: ['openai:gpt-test'] } }))
  assert.equal(validatePlanSemantics(plan({ featureEntitlements: { features: ['chat'], modelIds: ['unknown:model'] } }), operationalModels), 'Plan model access can include only currently operational models.')
})
