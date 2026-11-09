import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import test from 'node:test'
import { decryptProviderCredential, encryptProviderCredential } from '../src/lib/providers/credential-crypto.ts'

const key = randomBytes(32).toString('base64')

test('provider credentials use randomized authenticated encryption at rest', () => {
  const secret = 'provider-api-key-for-encryption-test'
  const first = encryptProviderCredential(secret, key)
  const second = encryptProviderCredential(secret, key)
  assert.notEqual(first, second)
  assert.equal(first.includes(secret), false)
  assert.equal(decryptProviderCredential(first, key), secret)
})

test('provider credential decryption rejects wrong keys and tampered ciphertext', () => {
  const envelope = encryptProviderCredential('secret-provider-key', key)
  const wrongKey = randomBytes(32).toString('base64')
  assert.throws(() => decryptProviderCredential(envelope, wrongKey), /PROVIDER_CREDENTIAL_DECRYPT_FAILED/)
  const parts = envelope.split('.')
  const ciphertext = Buffer.from(parts[3], 'base64url')
  ciphertext[0] ^= 1
  parts[3] = ciphertext.toString('base64url')
  assert.throws(() => decryptProviderCredential(parts.join('.'), key), /PROVIDER_CREDENTIAL_DECRYPT_FAILED/)
})

test('provider credential encryption fails closed on malformed keys or envelopes', () => {
  assert.throws(() => encryptProviderCredential('secret-provider-key', 'not-a-key'), /PROVIDER_CREDENTIAL_ENCRYPTION_KEY_INVALID/)
  assert.throws(() => decryptProviderCredential('plaintext', key), /PROVIDER_CREDENTIAL_ENVELOPE_INVALID/)
  assert.throws(() => encryptProviderCredential('', key), /PROVIDER_CREDENTIAL_INVALID/)
})
