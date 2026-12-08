import assert from 'node:assert/strict'
import test from 'node:test'
import { validateManualSubscriptionAssignment } from '../src/lib/subscription-policy.ts'
import { canManageUserTarget } from '../src/lib/user-admin-policy.ts'

test('manual subscription assignment grants active non-trial plans to verified accounts', () => {
  const err = validateManualSubscriptionAssignment(
    { status: 'ACTIVE', periodDays: 30 },
    { key: 'pro', isActive: true, trialDays: 0 },
    { isActive: true, emailVerified: new Date(), trialStartedAt: null },
  )
  assert.equal(err, null)
})

test('manual subscription assignment blocks inactive or unverified targets and invalid durations', () => {
  assert.match(
    validateManualSubscriptionAssignment(
      { status: 'ACTIVE', periodDays: 30 },
      { key: 'pro', isActive: true, trialDays: 0 },
      { isActive: true, emailVerified: null, trialStartedAt: null },
    ) ?? '',
    /verified/i,
  )
  assert.match(
    validateManualSubscriptionAssignment(
      { status: 'ACTIVE', periodDays: 999 },
      { key: 'pro', isActive: true, trialDays: 0 },
      { isActive: true, emailVerified: new Date(), trialStartedAt: null },
    ) ?? '',
    /1 to 366/,
  )
  assert.match(
    validateManualSubscriptionAssignment(
      { status: 'TRIALING' },
      { key: 'pro', isActive: true, trialDays: 0 },
      { isActive: true, emailVerified: new Date(), trialStartedAt: null },
    ) ?? '',
    /free-trial/i,
  )
})

test('admin user-management policy prevents modifying self, Super Admin, or owner', () => {
  assert.equal(canManageUserTarget('admin-1', { id: 'admin-1', email: 'other@example.com', role: 'USER' }), false)
  assert.equal(canManageUserTarget('admin-1', { id: 'user-2', email: 'sa@example.com', role: 'SUPER_ADMIN' }), false)
  assert.equal(canManageUserTarget('admin-1', { id: 'user-3', email: 'member@example.com', role: 'USER' }), true)
})
