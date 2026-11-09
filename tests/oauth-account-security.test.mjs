import assert from 'node:assert/strict'
import test from 'node:test'
import { omitPersistedOAuthTokens } from '../src/lib/oauth-account-security.ts'

test('OAuth account links retain identity fields but do not persist bearer credentials', () => {
  const account = {
    userId: 'user-1',
    type: 'oauth',
    provider: 'google',
    providerAccountId: 'google-subject',
    access_token: 'access-secret',
    refresh_token: 'refresh-secret',
    id_token: 'identity-secret',
    scope: 'openid email profile',
  }
  const stored = omitPersistedOAuthTokens(account)
  assert.equal(stored.userId, account.userId)
  assert.equal(stored.provider, account.provider)
  assert.equal(stored.providerAccountId, account.providerAccountId)
  assert.equal(stored.access_token, null)
  assert.equal(stored.refresh_token, null)
  assert.equal(stored.id_token, null)
  assert.equal(stored.scope, account.scope)
})
