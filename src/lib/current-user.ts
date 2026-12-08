import 'server-only'
import { cache } from 'react'
import { auth } from '@/lib/auth'
import { getPrisma } from '@/lib/prisma'

export const getCurrentUser = cache(async function getCurrentUser() {
  const session = await auth()
  const userId = session?.user?.id
  if (!userId || !process.env.DATABASE_URL) return null

  const now = new Date()
  const user = await getPrisma().user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      emailVerified: true,
      role: true,
      isActive: true,
      billingExempt: true,
      ageConsentGiven: true,
      subscriptions: {
        where: {
          plan: { isActive: true },
          OR: [
            { status: 'TRIALING', trialEndsAt: { gt: now } },
            { status: 'ACTIVE', currentPeriodEndsAt: { gt: now } },
          ],
        },
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: { status: true, trialEndsAt: true, currentPeriodEndsAt: true, plan: { select: { key: true, monthlyTokenAllowance: true, featureEntitlements: true } } },
      },
    },
  })

  if (!user?.isActive || !user.emailVerified) return null
  return user
})
