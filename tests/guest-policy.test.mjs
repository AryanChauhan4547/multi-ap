import assert from 'node:assert/strict'
import test from 'node:test'
import { DEFAULT_GUEST_POLICY, guestPolicySchema } from '../src/lib/guest-policy.ts'

test('guest policy defaults disable anonymous generation and impose conservative limits', () => {
  assert.equal(guestPolicySchema.safeParse(DEFAULT_GUEST_POLICY).success, true)
  assert.equal(DEFAULT_GUEST_POLICY.enabled, false)
  assert.equal(DEFAULT_GUEST_POLICY.dailySpendLimitUsd, '0')
})

test('enabling guest access requires explicit models and positive spending allowance', () => {
  assert.equal(guestPolicySchema.safeParse({ ...DEFAULT_GUEST_POLICY, enabled: true }).success, false)
  assert.equal(guestPolicySchema.safeParse({ ...DEFAULT_GUEST_POLICY, enabled: true, modelIds: ['model'], dailySpendLimitUsd: '0.25' }).success, true)
})

test('guest policy rejects unlimited, malformed, duplicate, or unknown settings', () => {
  for (const change of [
    { requestsPerSession: -1 }, { dailyRequestsPerIp: Infinity }, { concurrentRequests: 0 },
    { maxOutputTokens: 1e9 }, { sessionHours: 100 }, { dailySpendLimitUsd: '-1' },
    { dailySpendLimitUsd: '1e3' }, { modelIds: ['model', 'model'] }, { isAdmin: true },
  ]) assert.equal(guestPolicySchema.safeParse({ ...DEFAULT_GUEST_POLICY, ...change }).success, false)
})
