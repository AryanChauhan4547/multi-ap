import assert from 'node:assert/strict'
import test from 'node:test'
import { canManageUserTarget } from '../src/lib/user-admin-policy.ts'

const ownerEmail = 'owner@example.com'

test('owner user-management policy prevents self changes', () => {
  assert.equal(canManageUserTarget('owner-id', { id: 'owner-id', email: ownerEmail, role: 'SUPER_ADMIN' }, ownerEmail), false)
})

test('the configured owner and Super Admin cannot be changed through user management', () => {
  assert.equal(canManageUserTarget('owner-id', { id: 'owner-id', email: ownerEmail, role: 'USER' }, ownerEmail), false)
  assert.equal(canManageUserTarget('owner-id', { id: 'other-id', email: ownerEmail, role: 'SUPER_ADMIN' }, ownerEmail), false)
  assert.equal(canManageUserTarget('owner-id', { id: 'other-id', email: 'another@example.com', role: 'SUPER_ADMIN' }, ownerEmail), false)
})

test('other ordinary and administrator accounts can be managed', () => {
  assert.equal(canManageUserTarget('owner-id', { id: 'user-id', email: 'user@example.com', role: 'USER' }, ownerEmail), true)
  assert.equal(canManageUserTarget('owner-id', { id: 'admin-id', email: 'admin@example.com', role: 'ADMIN' }, ownerEmail), true)
})
