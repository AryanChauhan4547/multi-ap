import assert from 'node:assert/strict'
import test from 'node:test'
import { canAdjustTargetCredits } from '../src/lib/user-admin-policy.ts'

const ownerEmail = 'owner@example.test'
const admin = { id: 'admin', email: 'admin@example.test', role: 'ADMIN', emailVerified: new Date() }
const target = { id: 'member', email: 'member@example.test', role: 'USER', isActive: true }
const check = (actor, account) => canAdjustTargetCredits(actor, account, ownerEmail)

test('credit policy requires a verified delegated admin or configured owner', () => {
  assert.equal(check({ ...admin, role: 'USER' }, target).status, 403)
  assert.equal(check({ ...admin, emailVerified: null }, target).status, 403)
  assert.equal(check({ ...admin, role: 'SUPER_ADMIN' }, target).status, 403)
  assert.deepEqual(check(admin, target), { allowed: true })
  assert.deepEqual(check({ ...admin, role: 'SUPER_ADMIN', email: ownerEmail }, target), { allowed: true })
})

test('delegated credit adjustments protect self, peers, owner and suspended accounts', () => {
  assert.equal(check(admin, { ...target, id: admin.id }).status, 403)
  assert.equal(check(admin, { ...target, role: 'ADMIN' }).status, 403)
  assert.equal(check(admin, { ...target, role: 'SUPER_ADMIN' }).status, 403)
  assert.equal(check(admin, { ...target, email: ownerEmail }).status, 403)
  assert.equal(check(admin, { ...target, isActive: false }).status, 409)
})
