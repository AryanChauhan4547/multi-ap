import 'server-only'
import type { Prisma } from '@/generated/prisma/client'
import { normalizeEmail } from '@/lib/access-control'

/** Promote only the verified, active configured owner when no other Super Admin exists. */
export async function promoteConfiguredOwnerIfFirst(
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<boolean> {
  const configuredOwnerEmail = normalizeEmail(process.env.OWNER_EMAIL)
  if (!configuredOwnerEmail) return false

  const account = await tx.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, emailVerified: true, isActive: true, role: true },
  })
  if (
    !account?.isActive ||
    !account.emailVerified ||
    normalizeEmail(account.email) !== configuredOwnerEmail
  ) return false

  // Match the CLI bootstrap lock so concurrent signup and operator bootstrap cannot race.
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended('omniai-owner-bootstrap', 0))`

  const lockedAccount = await tx.user.findUnique({
    where: { id: account.id },
    select: { id: true, email: true, emailVerified: true, isActive: true, role: true },
  })
  if (
    !lockedAccount?.isActive ||
    !lockedAccount.emailVerified ||
    normalizeEmail(lockedAccount.email) !== configuredOwnerEmail ||
    lockedAccount.role === 'SUPER_ADMIN'
  ) return false

  const existingSuperAdmin = await tx.user.findFirst({
    where: { role: 'SUPER_ADMIN', id: { not: lockedAccount.id } },
    select: { id: true },
  })
  if (existingSuperAdmin) return false

  await tx.user.update({
    where: { id: lockedAccount.id },
    data: { role: 'SUPER_ADMIN', billingExempt: true },
  })
  await tx.auditLog.create({
    data: {
      actorId: lockedAccount.id,
      action: 'OWNER_BOOTSTRAPPED',
      targetType: 'user',
      targetId: lockedAccount.id,
      metadata: { configuredOwnerEmail },
    },
  })
  return true
}
