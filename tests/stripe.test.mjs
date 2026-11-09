import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { stripeStatus, verifyStripeSignature } from '../src/lib/stripe.ts'
import { readFile } from 'node:fs/promises'

test('Stripe webhook signature accepts a current valid signature', () => {
  const payload = JSON.stringify({ id: 'evt_test' })
  const secret = 'whsec_test_secret'
  const timestamp = 1_800_000_000
  const digest = createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest('hex')
  assert.equal(verifyStripeSignature(payload, `t=${timestamp},v1=${digest}`, secret, timestamp), true)
})

test('Stripe webhook signature rejects tampering, invalid digest, and stale timestamps', () => {
  const payload = '{"id":"evt_test"}'
  const secret = 'whsec_test_secret'
  const timestamp = 1_800_000_000
  const digest = createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest('hex')
  assert.equal(verifyStripeSignature(`${payload} `, `t=${timestamp},v1=${digest}`, secret, timestamp), false)
  assert.equal(verifyStripeSignature(payload, `t=${timestamp},v1=${'0'.repeat(64)}`, secret, timestamp), false)
  assert.equal(verifyStripeSignature(payload, `t=${timestamp},v1=${digest}`, secret, timestamp + 301), false)
})

test('Stripe subscription statuses map conservatively to platform states', () => {
  assert.equal(stripeStatus('active'), 'ACTIVE')
  assert.equal(stripeStatus('trialing'), 'TRIALING')
  assert.equal(stripeStatus('past_due'), 'PAST_DUE')
  assert.equal(stripeStatus('unpaid'), 'PAST_DUE')
  assert.equal(stripeStatus('canceled'), 'CANCELED')
  assert.equal(stripeStatus('incomplete'), null)
  assert.equal(stripeStatus('paused'), null)
})

test('Stripe webhook serializes subscription mutations on the account lock before recording event idempotency', async () => {
  const route = await readFile(new URL('../src/app/api/billing/stripe/webhook/route.ts', import.meta.url), 'utf8')
  const activationLock = route.indexOf('SELECT id FROM users WHERE id = ${userId} FOR UPDATE')
  const activationRead = route.indexOf('tx.user.findUnique', activationLock)
  const statusLock = route.indexOf('SELECT id FROM users WHERE id = ${current.userId} FOR UPDATE')
  const eventRecord = route.indexOf('tx.paymentWebhookEvent.create')
  assert.ok(activationLock >= 0 && activationRead > activationLock)
  assert.ok(statusLock > activationRead)
  assert.ok(eventRecord > statusLock)
  assert.equal(route.indexOf('tx.paymentWebhookEvent.create'), route.lastIndexOf('tx.paymentWebhookEvent.create'))
  assert.match(route, /class RetryWebhook extends Error/)
  assert.match(route, /if \(cause instanceof RetryWebhook\) return json\(503\)/)
  assert.match(route, /if \(!account \|\| !plan\?\.isActive \|\| !account\.isActive \|\| !account\.emailVerified \|\| isOwnerAccount\(account\)\) throw new RetryWebhook/)
})

test('Stripe cancellation serializes local state and uses a stable provider idempotency key', async () => {
  const route = await readFile(new URL('../src/app/api/billing/cancel/route.ts', import.meta.url), 'utf8')
  const firstLock = route.indexOf('SELECT id FROM users WHERE id = ${user.id} FOR UPDATE')
  const subscriptionRead = route.indexOf('tx.subscription.findFirst', firstLock)
  const providerRequest = route.indexOf("'idempotency-key': `omniai-cancel-${subscription.id}`")
  const reconcileLock = route.indexOf('SELECT id FROM users WHERE id = ${user.id} FOR UPDATE', firstLock + 1)
  const localUpdate = route.indexOf('tx.subscription.update', reconcileLock)
  assert.ok(firstLock >= 0 && subscriptionRead > firstLock)
  assert.ok(providerRequest > subscriptionRead)
  assert.ok(reconcileLock > providerRequest && localUpdate > reconcileLock)
})
