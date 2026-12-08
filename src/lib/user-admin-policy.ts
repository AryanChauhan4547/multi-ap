import { isConfiguredOwnerEmail } from './access-control.ts'

export type ManagedUserRole = 'USER' | 'ADMIN' | 'SUPER_ADMIN'

export type UserAdminTarget = {
  id: string
  email: string | null
  role: ManagedUserRole
}

export function canManageUserTarget(
  actorId: string,
  target: UserAdminTarget,
  configuredOwnerEmail?: string,
): boolean {
  if (actorId === target.id) return false
  if (target.role === 'SUPER_ADMIN') return false
  if (isConfiguredOwnerEmail(target.email, configuredOwnerEmail)) return false
  return true
}

export function canAdjustTargetCredits(
  actor: { id: string; email: string | null; role: ManagedUserRole; emailVerified: Date | string | null },
  target: UserAdminTarget & { isActive: boolean },
  configuredOwnerEmail?: string,
): { allowed: true } | { allowed: false; status: 403 | 409; error: string } {
  if (!target.isActive) {
    return { allowed: false, status: 409, error: 'Cannot adjust credits for a suspended account.' }
  }
  const actorIsOwner =
    Boolean(actor.emailVerified) &&
    actor.role === 'SUPER_ADMIN' &&
    isConfiguredOwnerEmail(actor.email, configuredOwnerEmail)
  if (actorIsOwner) {
    return { allowed: true }
  }
  if (actor.role !== 'ADMIN' || !actor.emailVerified ||
      !canManageUserTarget(actor.id, target, configuredOwnerEmail) || target.role !== 'USER') {
    return { allowed: false, status: 403, error: 'Delegated admins can only adjust credits for standard user accounts.' }
  }
  return { allowed: true }
}
