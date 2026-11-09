import 'server-only'
import type { Prisma } from '@/generated/prisma/client'

/** Activate only the password belonging to the consumed signup link. Caller owns the transaction. */
export async function activateVerifiedRegistration(tx: Prisma.TransactionClient, email: string, token: string, now = new Date()) {
  await tx.$queryRaw`SELECT id FROM users WHERE email = ${email} FOR UPDATE`
  const verification = await tx.verificationToken.findUnique({
    where: { identifier_token: { identifier: email, token } },
  })
  // Legacy links cannot prove which password the mailbox owner chose. Require a fresh signup link.
  if (!verification || verification.expires <= now || !verification.pendingPasswordHash) throw new Error('INVALID_VERIFICATION')
  const consumed = await tx.verificationToken.deleteMany({ where: { identifier: email, token } })
  if (consumed.count !== 1) throw new Error('INVALID_VERIFICATION')
  const updated = await tx.user.updateMany({
    where: { email, emailVerified: null, isActive: true },
    data: { emailVerified: now, passwordHash: verification.pendingPasswordHash },
  })
  if (updated.count !== 1) throw new Error('INVALID_VERIFICATION')
}
