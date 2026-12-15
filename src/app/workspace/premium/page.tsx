import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/current-user'
import { getPrisma } from '@/lib/prisma'
import {
  hasFeatureEntitlement,
  isChatModelEntitled,
  isModelEntitled,
  isOwnerAccount,
} from '@/lib/access-control'
import { isTestFixturePlan } from '@/lib/plan-catalog'
import { PremiumSubscriptionClient } from '@/components/premium-subscription-client'

export const dynamic = 'force-dynamic'

export default async function PremiumSubscriptionPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin?callbackUrl=/workspace/premium')

  const db = getPrisma()
  const [plans, activeSub, models] = await Promise.all([
    db.subscriptionPlan.findMany({
      where: { isActive: true },
      orderBy: { monthlyPriceMinor: 'asc' },
      select: {
        id: true,
        key: true,
        name: true,
        description: true,
        currency: true,
        monthlyPriceMinor: true,
        yearlyPriceMinor: true,
        trialDays: true,
        monthlyTokenAllowance: true,
        featureEntitlements: true,
      },
    }),
    db.subscription.findFirst({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        status: true,
        billingInterval: true,
        paymentProvider: true,
        currentPeriodEndsAt: true,
        cancelAtPeriodEnd: true,
        plan: { select: { id: true, key: true, name: true } },
      },
    }),
    db.aIModel.findMany({
      where: { status: 'OPERATIONAL', provider: { status: 'OPERATIONAL' } },
      orderBy: [{ provider: { name: 'asc' } }, { displayName: 'asc' }],
      select: {
        id: true,
        displayName: true,
        providerModelId: true,
        contextWindow: true,
        inputPricePerMTok: true,
        outputPricePerMTok: true,
        provider: { select: { key: true, name: true, costCurrency: true } },
      },
    }),
  ])

  const owner = isOwnerAccount(user)
  const entitlements = user.subscriptions[0]?.plan.featureEntitlements

  const serializedModels = models.map((m) => ({
    id: m.id,
    displayName: m.displayName,
    providerName: m.provider.name,
    providerKey: m.provider.key,
    providerModelId: m.providerModelId,
    contextWindow: m.contextWindow,
    inputPricePerMTok: m.inputPricePerMTok?.toString() ?? null,
    outputPricePerMTok: m.outputPricePerMTok?.toString() ?? null,
    currency: m.provider.costCurrency,
    entitled:
      owner ||
      isChatModelEntitled(entitlements, `${m.provider.key}:${m.providerModelId}`) ||
      (hasFeatureEntitlement(entitlements, 'image') &&
        isModelEntitled(entitlements, `${m.provider.key}:${m.providerModelId}`)),
  }))

  const tierOrder: Record<string, number> = { free: 0, plus: 1, pro: 2, ultra: 3 }
  const customerPlans = plans.filter((p) => !isTestFixturePlan(p))
  const orderedPlans = [...customerPlans].sort((a, b) => {
    const rankA = tierOrder[a.key] ?? 99
    const rankB = tierOrder[b.key] ?? 99
    if (rankA !== rankB) return rankA - rankB
    return (a.monthlyPriceMinor ?? Number.MAX_SAFE_INTEGER) - (b.monthlyPriceMinor ?? Number.MAX_SAFE_INTEGER)
  })

  const serializedPlans = orderedPlans.map((p) => ({
    id: p.id,
    key: p.key,
    name: p.name,
    description: p.description ?? null,
    currency: p.currency,
    monthlyPriceMinor: p.monthlyPriceMinor,
    yearlyPriceMinor: p.yearlyPriceMinor,
    trialDays: p.trialDays,
    monthlyTokenAllowance: p.monthlyTokenAllowance?.toString() ?? '0',
    featureEntitlements: p.featureEntitlements as { features?: string[]; modelIds?: string[] } | null,
  }))

  const serializedSub = activeSub
    ? {
        id: activeSub.id,
        status: activeSub.status,
        billingInterval: activeSub.billingInterval ?? 'MONTHLY',
        paymentProvider: activeSub.paymentProvider ?? 'RAZORPAY',
        currentPeriodEndsAt: activeSub.currentPeriodEndsAt?.toISOString() ?? null,
        cancelAtPeriodEnd: Boolean(activeSub.cancelAtPeriodEnd),
        planName: activeSub.plan.name,
        planId: activeSub.plan.id,
      }
    : null

  return (
    <PremiumSubscriptionClient
      plans={serializedPlans}
      models={serializedModels}
      currentSubscription={serializedSub}
      razorpayConfigured={Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET)}
    />
  )
}
