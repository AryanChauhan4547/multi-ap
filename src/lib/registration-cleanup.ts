import 'server-only'
import type { PrismaClient } from '@/generated/prisma/client'

/** Remove only the pending account still owned by this failed registration attempt. */
export async function cleanupFailedRegistration(db: PrismaClient, userId: string, email: string, storedToken: string) {
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`
    const account = await tx.user.findUnique({ where: { id: userId }, select: { email: true, emailVerified: true } })
    if (!account || account.email !== email || account.emailVerified) return
    const removed = await tx.verificationToken.deleteMany({ where: { identifier: email, token: storedToken } })
    // Rotation or successful verification invalidates the original attempt's ownership.
    if (removed.count !== 1) return
    await tx.user.deleteMany({ where: { id: userId, email, emailVerified: null } })
  })
}
