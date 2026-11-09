import assert from 'node:assert/strict'
import test from 'node:test'
import { validateManualSubscriptionAssignment } from '../src/lib/subscription-policy.ts'

const verifiedTarget = { isActive: true, emailVerified: new Date('2026-11-06T00:00:00Z'), trialStartedAt: null }
const trialPlan = { key: 'free-trial', isActive: true, trialDays: 7 }
const starterPlan = { key: 'starter', isActive: true, trialDays: 0 }

test('a verified active account can receive its first configured free trial', () => {
  assert.equal(validateManualSubscriptionAssignment({ status: 'TRIALING' }, trialPlan, verifiedTarget), null)
})

test('trial assignment remains one-time even if a prior subscription is canceled or expires', () => {
  assert.equal(
    validateManualSubscriptionAssignment({ status: 'TRIALING' }, trialPlan, { ...verifiedTarget, trialStartedAt: new Date('2026-01-01T00:00:00Z') }),
    'This account has already used its free trial.',
  )
})

test('manual active access requires an active non-trial plan and bounded duration', () => {
  assert.equal(validateManualSubscriptionAssignment({ status: 'ACTIVE', periodDays: 30 }, starterPlan, verifiedTarget), null)
  assert.match(validateManualSubscriptionAssignment({ status: 'ACTIVE', periodDays: 0 }, starterPlan, verifiedTarget), /1 to 366 days/)
  assert.match(validateManualSubscriptionAssignment({ status: 'ACTIVE', periodDays: 30 }, trialPlan, verifiedTarget), /free-trial plan cannot/)
})

test('unverified, inactive, or inactive-plan assignments are rejected', () => {
  assert.match(validateManualSubscriptionAssignment({ status: 'ACTIVE', periodDays: 30 }, starterPlan, { ...verifiedTarget, emailVerified: null }), /active, verified/)
  assert.match(validateManualSubscriptionAssignment({ status: 'ACTIVE', periodDays: 30 }, { ...starterPlan, isActive: false }, verifiedTarget), /plan is inactive/)
})
