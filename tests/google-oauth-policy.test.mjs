import test from 'node:test'
import assert from 'node:assert/strict'
import { mapVerifiedGoogleProfile } from '../src/lib/google-oauth-policy.ts'

test('Google OAuth normalizes and accepts only verified email profiles', () => {
  const user = mapVerifiedGoogleProfile({ sub: 'google-subject', email: ' Person@Example.com ', email_verified: true, name: 'Person', picture: 'https://example.com/avatar.png' })
  assert.equal(user.id, 'google-subject')
  assert.equal(user.email, 'person@example.com')
  assert.equal(user.emailVerified instanceof Date, true)
  assert.equal(user.name, 'Person')
})

test('Google OAuth rejects unverified, missing, or malformed identity claims', () => {
  assert.throws(() => mapVerifiedGoogleProfile({ sub: 'sub', email: 'person@example.com', email_verified: false }), /GOOGLE_EMAIL_NOT_VERIFIED/)
  assert.throws(() => mapVerifiedGoogleProfile({ sub: 'sub', email: 'person@example.com' }), /GOOGLE_EMAIL_NOT_VERIFIED/)
  assert.throws(() => mapVerifiedGoogleProfile({ email: 'person@example.com', email_verified: true }), /GOOGLE_EMAIL_NOT_VERIFIED/)
  assert.throws(() => mapVerifiedGoogleProfile({ sub: 'sub', email: 'not-an-email', email_verified: true }), /GOOGLE_PROFILE_INVALID/)
})
