import assert from 'node:assert/strict'
import test from 'node:test'
import { canActivateVerifiedModel, providerStatusAfterFailedVerification, verificationConfigurationChanged } from '../src/lib/providers/verification-state.ts'

test('failed verification never re-enables a disabled provider', () => {
  assert.equal(providerStatusAfterFailedVerification('DISABLED', 3, true), 'DISABLED')
})

test('failed rechecks preserve known operational service, while first failures degrade', () => {
  assert.equal(providerStatusAfterFailedVerification('OPERATIONAL', 0, true), 'OPERATIONAL')
  assert.equal(providerStatusAfterFailedVerification('OPERATIONAL', 1, false), 'OPERATIONAL')
  assert.equal(providerStatusAfterFailedVerification('CONFIGURED_UNVERIFIED', 0, false), 'DEGRADED')
})

test('verification configuration snapshots detect concurrent provider or model changes', () => {
  const started = new Date('2026-11-07T00:00:00.000Z')
  const unchanged = new Date('2026-11-07T00:00:00.000Z')
  const changed = new Date('2026-11-07T00:00:01.000Z')
  assert.equal(verificationConfigurationChanged(started, unchanged, 'CONFIGURED_UNVERIFIED', 'CONFIGURED_UNVERIFIED'), false)
  assert.equal(verificationConfigurationChanged(started, changed, 'CONFIGURED_UNVERIFIED', 'CONFIGURED_UNVERIFIED'), true)
  assert.equal(verificationConfigurationChanged(started, unchanged, 'CONFIGURED_UNVERIFIED', 'DISABLED'), true)
})

test('successful generation cannot reactivate disabled or changed provider configuration', () => {
  assert.equal(canActivateVerifiedModel('CONFIGURED_UNVERIFIED', 'CONFIGURED_UNVERIFIED', false), true)
  assert.equal(canActivateVerifiedModel('DISABLED', 'CONFIGURED_UNVERIFIED', false), false)
  assert.equal(canActivateVerifiedModel('OPERATIONAL', 'DISABLED', false), false)
  assert.equal(canActivateVerifiedModel('OPERATIONAL', 'OPERATIONAL', true), false)
})
