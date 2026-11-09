import assert from 'node:assert/strict'
import test from 'node:test'
import { canAccessAdmin, hasFeatureEntitlement, hasPlatformAccess, isChatModelEntitled, isConfiguredOwnerEmail, isOwnerAccount, normalizeEmail } from '../src/lib/access-control.ts'

const ownerEmail = 'owner@example.com'
process.env.OWNER_EMAIL = ownerEmail
const verifiedAt = new Date('2026-01-01T00:00:00.000Z')
const owner = { email: ' Owner@Example.com ', emailVerified: verifiedAt, role: 'SUPER_ADMIN', isActive: true, billingExempt: true }

test('normalizes and matches configured owner addresses', () => {
  assert.equal(normalizeEmail('  Person@Example.com  '), 'person@example.com')
  assert.equal(normalizeEmail('  '), null)
  assert.equal(isConfiguredOwnerEmail('owner@example.com', ownerEmail), true)
  assert.equal(isConfiguredOwnerEmail('other@example.com', ownerEmail), false)
})

test('owner access requires the configured, verified persisted Super Admin identity', () => {
  assert.equal(isOwnerAccount(owner, ownerEmail), true)
  assert.equal(isOwnerAccount({ ...owner, emailVerified: null }, ownerEmail), false)
  assert.equal(isOwnerAccount({ ...owner, role: 'ADMIN' }, ownerEmail), false)
  assert.equal(isOwnerAccount({ ...owner, email: 'other@example.com' }, ownerEmail), false)
  assert.equal(isOwnerAccount(owner, ''), false)
})

test('platform admin access requires the active configured verified Super Admin', () => {
  assert.equal(canAccessAdmin({ ...owner, role: 'ADMIN' }, ownerEmail), false)
  assert.equal(canAccessAdmin({ ...owner, role: 'ADMIN', isActive: false }, ownerEmail), false)
  assert.equal(canAccessAdmin({ ...owner, role: 'ADMIN', emailVerified: null }, ownerEmail), false)
  assert.equal(canAccessAdmin({ ...owner, email: 'other@example.com' }, ownerEmail), false)
  assert.equal(canAccessAdmin(owner, ownerEmail), true)
})

test('platform access checks trial and paid expiry while exempting the owner', () => {
  const now = new Date('2026-11-06T00:00:00.000Z')
  assert.equal(hasPlatformAccess(owner, now), true)
  const user = { ...owner, email: 'user@example.com', role: 'USER', billingExempt: false }
  assert.equal(hasPlatformAccess({ ...user, subscriptions: [{ status: 'TRIALING', trialEndsAt: new Date('2026-11-07T00:00:00Z'), currentPeriodEndsAt: null }] }, now), true)
  assert.equal(hasPlatformAccess({ ...user, subscriptions: [{ status: 'TRIALING', trialEndsAt: now, currentPeriodEndsAt: null }] }, now), false)
  assert.equal(hasPlatformAccess({ ...user, subscriptions: [{ status: 'ACTIVE', trialEndsAt: null, currentPeriodEndsAt: new Date('2026-11-07T00:00:00Z') }] }, now), true)
  assert.equal(hasPlatformAccess({ ...user, subscriptions: [{ status: 'PAST_DUE', trialEndsAt: null, currentPeriodEndsAt: new Date('2026-11-07T00:00:00Z') }] }, now), false)
})

test('chat model entitlement requires both chat feature and the selected model', () => {
  const entitlements = { features: ['chat'], modelIds: ['openai:gpt-test'] }
  assert.equal(isChatModelEntitled(entitlements, 'openai:gpt-test'), true)
  assert.equal(isChatModelEntitled({ ...entitlements, features: [] }, 'openai:gpt-test'), false)
  assert.equal(isChatModelEntitled(entitlements, 'anthropic:claude-test'), false)
  assert.equal(isChatModelEntitled(null, 'openai:gpt-test'), false)
})

test('feature entitlements are independent and comparison requires its own feature', () => {
  const chatOnly = { features: ['chat'], modelIds: ['openai:gpt-test'] }
  const comparePlan = { features: ['chat', 'compare'], modelIds: ['openai:gpt-test', 'anthropic:claude-test'] }
  assert.equal(hasFeatureEntitlement(chatOnly, 'compare'), false)
  assert.equal(hasFeatureEntitlement(comparePlan, 'compare'), true)
  assert.equal(isChatModelEntitled(chatOnly, 'openai:gpt-test'), true)
  assert.equal(isChatModelEntitled(comparePlan, 'anthropic:claude-test'), true)
})
