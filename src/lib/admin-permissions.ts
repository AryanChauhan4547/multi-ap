import { isOwnerAccount, type AccessPrincipal } from './access-control.ts'

export type AdminPermission =
  | 'users.read'
  | 'users.write'
  | 'plans.read'
  | 'plans.write'
  | 'providers.read'
  | 'providers.write'
  | 'billing.read'
  | 'billing.write'
  | 'analytics.read'
  | 'credits.write'
  | 'guests.read'
  | 'guests.write'
  | 'notifications.write'
  | 'feature_flags.write'
  | 'security.write'
  | 'settings.write'
  | 'audit.read'
  | 'support.read'
  | 'support.write'
  | 'rbac.manage'

export const ADMIN_PERMISSIONS: readonly AdminPermission[] = [
  'users.read',
  'users.write',
  'plans.read',
  'plans.write',
  'providers.read',
  'providers.write',
  'billing.read',
  'billing.write',
  'analytics.read',
  'credits.write',
  'guests.read',
  'guests.write',
  'notifications.write',
  'feature_flags.write',
  'security.write',
  'settings.write',
  'audit.read',
  'support.read',
  'support.write',
  'rbac.manage',
]

/** Strictly reserved for the configured SUPER_ADMIN Owner; never delegatable to ADMIN. */
export const OWNER_ONLY_PERMISSIONS: ReadonlySet<AdminPermission> = new Set<AdminPermission>([
  'security.write',
  'settings.write',
  'rbac.manage',
])

export const DELEGATABLE_ADMIN_PERMISSIONS: readonly AdminPermission[] = ADMIN_PERMISSIONS.filter(
  (permission) => !OWNER_ONLY_PERMISSIONS.has(permission),
)

export const DEFAULT_DELEGATED_ADMIN_PERMISSIONS: readonly AdminPermission[] = [
  'users.read',
  'plans.read',
  'providers.read',
  'billing.read',
  'analytics.read',
  'guests.read',
  'audit.read',
  'support.read',
  'support.write',
]

export const PERMISSION_DESCRIPTIONS: Record<AdminPermission, string> = {
  'users.read': 'View user accounts, profiles, usage, and subscriptions',
  'users.write': 'Suspend/reactivate USER accounts and adjust account status',
  'plans.read': 'View subscription plans, coupons, and entitlements',
  'plans.write': 'Create and edit subscription plans and coupons',
  'providers.read': 'View AI providers, models, and health status',
  'providers.write': 'Verify models, update model pricing, and toggle model status',
  'billing.read': 'View billing records, webhooks, and revenue analytics',
  'billing.write': 'Manage subscriptions and manual access assignments',
  'analytics.read': 'Access platform usage analytics, cost reports, and system health',
  'credits.write': 'Grant or deduct monthly token credits and release stuck reservations',
  'guests.read': 'View guest mode policy and active anonymous sessions',
  'guests.write': 'Update guest mode limits and block/unblock guest sessions',
  'notifications.write': 'Publish platform announcements and targeted user notifications',
  'feature_flags.write': 'Toggle feature flags and configure rollout percentages',
  'security.write': 'Manage encrypted API credentials and security policies (Owner-only)',
  'settings.write': 'Modify global system settings (Owner-only)',
  'audit.read': 'View immutable audit logs and export audit trails',
  'support.read': 'View support tickets and customer messages',
  'support.write': 'Assign, reply to, and resolve support tickets',
  'rbac.manage': 'Configure delegated permissions for ADMIN accounts (Owner-only)',
}

export const PERMISSION_CATEGORIES: Record<string, AdminPermission[]> = {
  'User Management & RBAC': ['users.read', 'users.write', 'rbac.manage'],
  'Billing & Subscriptions': ['plans.read', 'plans.write', 'billing.read', 'billing.write'],
  'AI Providers & Usage': ['providers.read', 'providers.write', 'analytics.read', 'credits.write'],
  'Operations & Growth': ['guests.read', 'guests.write', 'notifications.write', 'feature_flags.write'],
  'Security & System': ['security.write', 'settings.write', 'audit.read'],
  'Support': ['support.read', 'support.write'],
}

export function sanitizeDelegatedPermissions(raw: unknown): AdminPermission[] {
  if (!Array.isArray(raw)) return []
  const allowed = new Set<string>(DELEGATABLE_ADMIN_PERMISSIONS)
  const seen = new Set<AdminPermission>()
  for (const item of raw) {
    if (typeof item === 'string' && allowed.has(item)) {
      seen.add(item as AdminPermission)
    }
  }
  return [...seen]
}

export function resolveAdminPermissions(
  user: AccessPrincipal,
  options?: {
    userGrant?: unknown
    roleDefaults?: unknown
    configuredOwnerEmail?: string
  },
): Set<AdminPermission> {
  if (!user.isActive || !user.emailVerified) return new Set()
  if (isOwnerAccount(user, options?.configuredOwnerEmail)) {
    return new Set(ADMIN_PERMISSIONS)
  }
  if (user.role !== 'ADMIN') {
    return new Set()
  }
  if (options?.userGrant !== undefined && options.userGrant !== null) {
    return new Set(sanitizeDelegatedPermissions(options.userGrant))
  }
  if (options?.roleDefaults !== undefined && options.roleDefaults !== null) {
    return new Set(sanitizeDelegatedPermissions(options.roleDefaults))
  }
  return new Set(DEFAULT_DELEGATED_ADMIN_PERMISSIONS)
}

export function hasAdminPermission(
  permissions: ReadonlySet<AdminPermission>,
  required: AdminPermission,
): boolean {
  return permissions.has(required)
}

export function canEnterAdminPanel(
  user: AccessPrincipal,
  configuredOwnerEmail = process.env.OWNER_EMAIL,
): boolean {
  if (!user.isActive || !user.emailVerified) return false
  if (isOwnerAccount(user, configuredOwnerEmail)) return true
  return user.role === 'ADMIN'
}
