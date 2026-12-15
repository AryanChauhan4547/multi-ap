import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/current-user'
import { getPrisma } from '@/lib/prisma'
import { getCachedActivePlans, getCachedOperationalModels } from '@/lib/server-cache'
import {
  hasFeatureEntitlement,
  isChatModelEntitled,
  isModelEntitled,
  isOwnerAccount,
} from '@/lib/access-control'
import { isTestFixturePlan } from '@/lib/plan-catalog'
import { chatModelLabel, getModelControlCapabilities } from '@/lib/model-capabilities'
import { PremiumSubscriptionClient } from '@/components/premium-subscription-client'

export const dynamic = 'force-dynamic'

export default async function PremiumSubscriptionPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin?callbackUrl=/workspace/premium')

  const db = getPrisma()
  const [plans, activeSub, models] = await Promise.all([
    getCachedActivePlans(),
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
    getCachedOperationalModels(),
  ])

  const owner = isOwnerAccount(user)
  const hasSub = Boolean(user.subscriptions[0])
  const entitlements = user.subscriptions[0]?.plan.featureEntitlements

  const tierOrder: Record<string, number> = { free: 0, pro: 1, ultra: 2 }
  const customerPlans = plans.filter((p) => !isTestFixturePlan(p))
  const orderedPlans = [...customerPlans].sort((a, b) => {
    const rankA = tierOrder[a.key] ?? 99
    const rankB = tierOrder[b.key] ?? 99
    if (rankA !== rankB) return rankA - rankB
    return (a.monthlyPriceMinor ?? Number.MAX_SAFE_INTEGER) - (b.monthlyPriceMinor ?? Number.MAX_SAFE_INTEGER)
  })

  const freePlanSet = new Set(
    ((orderedPlans.find((p) => p.key === 'free')?.featureEntitlements as { modelIds?: string[] } | null)?.modelIds) ?? [],
  )
  const proPlanSet = new Set(
    ((orderedPlans.find((p) => p.key === 'pro')?.featureEntitlements as { modelIds?: string[] } | null)?.modelIds) ?? [],
  )

  const serializedModels = models.map((m) => {
    const compositeKey = `${m.provider.key}:${m.providerModelId}`
    const cap = m.capabilities && typeof m.capabilities === 'object' ? (m.capabilities as Record<string, unknown>) : null
    const isImage = cap?.imageGeneration === true
    const isReasoning = !isImage && getModelControlCapabilities(m.provider.key, m.providerModelId).supportsThinking
    const requiredTier: 'Free' | 'Pro' | 'Ultra' = freePlanSet.has(compositeKey)
      ? 'Free'
      : proPlanSet.has(compositeKey)
        ? 'Pro'
        : 'Ultra'
    return {
      id: m.id,
      displayName: chatModelLabel(m.displayName),
      providerName: m.provider.name,
      providerKey: m.provider.key,
      providerModelId: m.providerModelId,
      contextWindow: m.contextWindow,
      inputPricePerMTok: m.inputPricePerMTok?.toString() ?? null,
      outputPricePerMTok: m.outputPricePerMTok?.toString() ?? null,
      currency: m.provider.costCurrency,
      isImage,
      isReasoning,
      requiredTier,
      entitled:
        (!hasSub && owner) ||
        isChatModelEntitled(entitlements, compositeKey) ||
        (hasFeatureEntitlement(entitlements, 'image') && isModelEntitled(entitlements, compositeKey)),
    }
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
