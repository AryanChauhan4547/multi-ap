export type GoogleAccountProfile = {
  id: string
  name: string | null
  email: string
  image: string | null
  emailVerified: Date
}

export function mapVerifiedGoogleProfile(profile: unknown): GoogleAccountProfile {
  if (!profile || typeof profile !== 'object') throw new Error('GOOGLE_PROFILE_INVALID')
  const value = profile as Record<string, unknown>
  if (typeof value.sub !== 'string' || !value.sub || value.email_verified !== true || typeof value.email !== 'string') {
    throw new Error('GOOGLE_EMAIL_NOT_VERIFIED')
  }
  const email = value.email.trim().toLowerCase()
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('GOOGLE_PROFILE_INVALID')

  return {
    id: value.sub,
    name: typeof value.name === 'string' ? value.name : null,
    email,
    image: typeof value.picture === 'string' ? value.picture : null,
    emailVerified: new Date(),
  }
}
