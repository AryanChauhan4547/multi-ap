import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

const VERSION = 'v1'

function parseKey(key: string): Buffer {
  const decoded = Buffer.from(key, 'base64')
  if (decoded.length !== 32 || decoded.toString('base64') !== key) {
    throw new Error('PROVIDER_CREDENTIAL_ENCRYPTION_KEY_INVALID')
  }
  return decoded
}

export function encryptProviderCredential(plaintext: string, encodedKey: string): string {
  if (!plaintext || plaintext.length > 4096) throw new Error('PROVIDER_CREDENTIAL_INVALID')
  const key = parseKey(encodedKey)
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return [VERSION, iv.toString('base64url'), tag.toString('base64url'), ciphertext.toString('base64url')].join('.')
}

export function decryptProviderCredential(envelope: string, encodedKey: string): string {
  const [version, ivText, tagText, ciphertextText, extra] = envelope.split('.')
  if (version !== VERSION || !ivText || !tagText || ciphertextText === undefined || extra !== undefined) {
    throw new Error('PROVIDER_CREDENTIAL_ENVELOPE_INVALID')
  }
  const iv = Buffer.from(ivText, 'base64url')
  const tag = Buffer.from(tagText, 'base64url')
  const ciphertext = Buffer.from(ciphertextText, 'base64url')
  if (iv.length !== 12 || tag.length !== 16 || ciphertext.length < 1 || ciphertext.length > 4096) {
    throw new Error('PROVIDER_CREDENTIAL_ENVELOPE_INVALID')
  }
  const decipher = createDecipheriv('aes-256-gcm', parseKey(encodedKey), iv)
  decipher.setAuthTag(tag)
  try {
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8')
  } catch {
    throw new Error('PROVIDER_CREDENTIAL_DECRYPT_FAILED')
  }
}
