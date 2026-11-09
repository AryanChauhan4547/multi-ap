import 'server-only'
import type { Prisma } from '@/generated/prisma/client'
import { isConfiguredOwnerEmail, isOwnerAccount } from '@/lib/access-control'

export async function startConfiguredTrial(tx: Prisma.TransactionClient, userId: string) {
  // Serialize trial bootstrap with account changes and manual trial assignment.
  // The row lock is acquired before checking the one-time trial markers.
  await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`
  const user = await tx.user.findUnique({
    where: { id: userId },
    select: { email: true, emailVerified: true, role: true, isActive: true, billingExempt: true, trialStartedAt: true },
  })
  if (!user?.emailVerified || !user.isActive || user.trialStartedAt || isOwnerAccount(user) || isConfiguredOwnerEmail(user.email)) return null

  const previous = await tx.subscription.findFirst({ where: { userId } })
  if (previous) return null

  const plan = await tx.subscriptionPlan.findUnique({ where: { key: 'free-trial' } })
  if (!plan?.isActive || plan.trialDays < 1 || !plan.monthlyTokenAllowance || plan.monthlyTokenAllowance < BigInt(1)) return null

  const entitlements = plan.featureEntitlements as { modelIds?: unknown; features?: unknown }
  if (!Array.isArray(entitlements.modelIds) || entitlements.modelIds.length === 0) return null
  if (!Array.isArray(entitlements.features) || entitlements.features.length === 0) return null

  const now = new Date()
  const end = new Date(now.getTime() + plan.trialDays * 24 * 60 * 60 * 1000)
  const subscription = await tx.subscription.create({
    data: {
      userId,
      planId: plan.id,
      status: 'TRIALING',
      trialEndsAt: end,
      currentPeriodEndsAt: end,
    },
  })
  await tx.user.update({ where: { id: userId }, data: { trialStartedAt: now } })
  return subscription
}
