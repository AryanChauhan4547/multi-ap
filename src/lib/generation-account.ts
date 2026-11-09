import 'server-only'
import type { Prisma } from '@/generated/prisma/client'
import { isOwnerAccount } from '@/lib/access-control'

export class GenerationAccountError extends Error {}

/** Call inside the reservation transaction, before reading entitlements or writing content. */
export async function lockGenerationAccount(tx: Prisma.TransactionClient, userId: string) {
  await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${userId}, 0))::text`
  const account = await tx.user.findUnique({
    where: { id: userId },
    select: { email: true, emailVerified: true, role: true, isActive: true, billingExempt: true },
  })
  if (!account?.isActive || !account.emailVerified) throw new GenerationAccountError('This account is no longer eligible to generate responses.')
  return { owner: isOwnerAccount(account) }
}
