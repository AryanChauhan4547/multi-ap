import { createHash, createHmac, randomBytes } from 'node:crypto'

export function newGuestToken(): string {
  return randomBytes(32).toString('base64url')
}

export function hashGuestToken(token: string): string | null {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null
  return createHash('sha256').update(token).digest('hex')
}

export function guestIpDigest(identity: string, secret: string): string {
  if (secret.length < 32 || !identity.trim() || identity.length > 256) throw new Error('GUEST_SESSION_CONFIGURATION_INVALID')
  return createHmac('sha256', secret).update(`omniai-guest-ip:${identity.trim().toLowerCase()}`).digest('hex')
}
