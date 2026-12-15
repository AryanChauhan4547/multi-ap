export type StoredRole = 'USER' | 'ADMIN' | 'SUPER_ADMIN'

export type AccessPrincipal = {
  email: string | null
  emailVerified: Date | null
  role: StoredRole
  isActive: boolean
  billingExempt: boolean
}

export function normalizeEmail(email: string | null | undefined): string | null {
  const normalized = email?.trim().toLowerCase()
  return normalized || null
}

export function isConfiguredOwnerEmail(
  email: string | null | undefined,
  configuredOwnerEmail = process.env.OWNER_EMAIL,
): boolean {
  const owner = normalizeEmail(configuredOwnerEmail)
  return Boolean(owner && normalizeEmail(email) === owner)
}

/**
 * Owner privileges require a configured owner address, a verified database
 * identity, and the matching persisted super-admin role. Missing config fails closed.
 */
export function isOwnerAccount(
  user: AccessPrincipal,
  configuredOwnerEmail = process.env.OWNER_EMAIL,
): boolean {
  const ownerEmail = normalizeEmail(configuredOwnerEmail)
  const userEmail = normalizeEmail(user.email)

  return Boolean(
    user.emailVerified &&
    user.role === 'SUPER_ADMIN' &&
    ownerEmail &&
    userEmail === ownerEmail,
  )
}

/** The platform administration surface is reserved for the configured owner. */
export function canAccessAdmin(
  user: AccessPrincipal,
  configuredOwnerEmail = process.env.OWNER_EMAIL,
): boolean {
  if (!user.isActive || !user.emailVerified) return false
  return isOwnerAccount(user, configuredOwnerEmail)
}

/** Platform billing exemption never masks real provider expenses. */
export function isPlatformBillingExempt(
  user: AccessPrincipal,
  configuredOwnerEmail = process.env.OWNER_EMAIL,
): boolean {
  return isOwnerAccount(user, configuredOwnerEmail)
}

export function hasFeatureEntitlement(featureEntitlements: unknown, feature: string): boolean {
  if (!featureEntitlements || typeof featureEntitlements !== 'object') return false
  const entitlements = featureEntitlements as { modelIds?: unknown; features?: unknown }
  return Array.isArray(entitlements.features) && entitlements.features.includes(feature)
}

export function isModelEntitled(featureEntitlements: unknown, modelKey: string): boolean {
  if (!featureEntitlements || typeof featureEntitlements !== 'object') return false
  const entitlements = featureEntitlements as { modelIds?: unknown }
  return Array.isArray(entitlements.modelIds) && entitlements.modelIds.includes(modelKey)
}

export function isChatModelEntitled(featureEntitlements: unknown, modelKey: string): boolean {
  return hasFeatureEntitlement(featureEntitlements, 'chat') && isModelEntitled(featureEntitlements, modelKey)
}


export type SubscriptionAccess = {
  status: 'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'CANCELED' | 'EXPIRED'
  trialEndsAt: Date | null
  currentPeriodEndsAt: Date | null
}

export function hasPlatformAccess(
  user: AccessPrincipal & { subscriptions?: SubscriptionAccess[]; ageConsentGiven?: boolean; hasAudioEntitlement?: boolean; hasAnimationEntitlement?: boolean },
  now = new Date(),
): boolean {
  if (isOwnerAccount(user)) return true

  return (user.subscriptions ?? []).some((subscription) => {
    if (subscription.status === 'TRIALING') {
      return Boolean(subscription.trialEndsAt && subscription.trialEndsAt > now)
    }
    if (subscription.status === 'ACTIVE') {
      return Boolean(subscription.currentPeriodEndsAt && subscription.currentPeriodEndsAt > now)
    }
    return false
  })
}

export function hasAgeConsent(user: AccessPrincipal & { ageConsentGiven?: boolean }): boolean {
  return Boolean(user.ageConsentGiven)
}

export function hasAdultVideoAccess(
  user: AccessPrincipal & {
    subscriptions?: Array<{ plan?: { featureEntitlements?: unknown } } & SubscriptionAccess>
  },
  now = new Date(),
): boolean {
  if (!hasPlatformAccess(user, now)) return false
  if (isOwnerAccount(user) || user.role === 'ADMIN') return true
  const entitlements = user.subscriptions?.[0]?.plan?.featureEntitlements
  return hasFeatureEntitlement(entitlements, 'adult-video')
}

export function hasAudioEntitlement(featureEntitlements: unknown): boolean {
  return hasFeatureEntitlement(featureEntitlements, 'audio')
}

export function isAudioModelEntitled(featureEntitlements: unknown, modelKey: string): boolean {
  return hasAudioEntitlement(featureEntitlements) && isModelEntitled(featureEntitlements, modelKey)
}

export function hasAnimationEntitlement(featureEntitlements: unknown): boolean {
  return hasFeatureEntitlement(featureEntitlements, 'animation')
}

export function isAnimationModelEntitled(featureEntitlements: unknown, modelKey: string): boolean {
  return hasAnimationEntitlement(featureEntitlements) && isModelEntitled(featureEntitlements, modelKey)
}
