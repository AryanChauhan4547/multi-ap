import test from 'node:test'
import assert from 'node:assert/strict'
import { hasPendingBillingCheckout, hasUnsettledStripeSubscription } from '../src/lib/account-deletion-policy.ts'

test('account deletion is held until every Stripe subscription is canceled or expired', () => {
  for (const status of ['ACTIVE', 'TRIALING', 'PAST_DUE']) {
    assert.equal(hasUnsettledStripeSubscription([{ paymentProvider: 'STRIPE', status }]), true)
  }
  assert.equal(hasUnsettledStripeSubscription([{ paymentProvider: 'STRIPE', status: 'CANCELED' }]), false)
  assert.equal(hasUnsettledStripeSubscription([{ paymentProvider: 'STRIPE', status: 'EXPIRED' }]), false)
  assert.equal(hasUnsettledStripeSubscription([{ paymentProvider: 'STRIPE', status: 'ACTIVE', cancelAtPeriodEnd: true }]), false)
  assert.equal(hasUnsettledStripeSubscription([{ paymentProvider: null, status: 'ACTIVE' }]), false)
})

test('account deletion allows accounts with no provider-managed active billing', () => {
  assert.equal(hasUnsettledStripeSubscription([]), false)
  assert.equal(hasUnsettledStripeSubscription([{ paymentProvider: 'RAZORPAY', status: 'ACTIVE' }]), false)
})

test('account deletion is held while a tracked Stripe checkout can still complete', () => {
  const now = new Date('2026-11-06T00:00:00.000Z')
  assert.equal(hasPendingBillingCheckout(new Date('2026-11-06T00:01:00.000Z'), now), true)
  assert.equal(hasPendingBillingCheckout(new Date('2026-11-05T23:59:00.000Z'), now), false)
  assert.equal(hasPendingBillingCheckout(null, now), false)
})

test('manual subscription assignment checks the checkout marker under the user lock', async () => {
  const route = await import('node:fs/promises').then(({ readFile }) => readFile(new URL('../src/app/api/admin/users/[userId]/subscription/route.ts', import.meta.url), 'utf8'))
  assert.match(route, /SELECT id FROM users WHERE id = \$\{userId\} FOR UPDATE/)
  assert.match(route, /billingCheckoutExpiresAt/)
  assert.match(route, /hasPendingBillingCheckout\(target\.billingCheckoutExpiresAt, now\)/)
  assert.match(route, /error\.message === 'CHECKOUT_PENDING'\) return jsonError\('[^']*', 409\)/)
})
