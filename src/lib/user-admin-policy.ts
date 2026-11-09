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
