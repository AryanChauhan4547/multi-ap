import { redirect } from 'next/navigation'
import { getAdminViewerContext } from '@/lib/admin-auth'
import { hasAdminPermission } from '@/lib/admin-permissions'
import { getPrisma } from '@/lib/prisma'
import { isTestFixturePlan } from '@/lib/plan-catalog'
import { AdminPlansClient } from '@/components/admin/admin-plans-client'

export const dynamic = 'force-dynamic'

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : []
}

export default async function AdminPlansPage() {
  const ctx = await getAdminViewerContext()
  if (!ctx) redirect('/auth/signin?callbackUrl=/admin/plans')
  if (!hasAdminPermission(ctx.permissions, 'plans.read')) redirect('/admin')

  const db = getPrisma()
  const [plans, operationalModels, coupons] = await Promise.all([
    db.subscriptionPlan.findMany({ orderBy: { createdAt: 'asc' } }),
    db.aIModel.findMany({
      where: { status: 'OPERATIONAL', provider: { status: 'OPERATIONAL' } },
      orderBy: [{ provider: { name: 'asc' } }, { displayName: 'asc' }],
      select: { providerModelId: true, displayName: true, provider: { select: { key: true, name: true } } },
    }),
    db.coupon.findMany({
      orderBy: [{ createdAt: 'desc' }],
      take: 100,
      select: {
        id: true,
        code: true,
        discountPercentage: true,
        discountAmount: true,
        expiresAt: true,
        maxUses: true,
        perUserLimit: true,
        usedCount: true,
        isActive: true,
        subscriptionPlan: { select: { id: true, key: true, name: true, currency: true } },
      },
    }),
  ])

  const planValues = plans
    .filter((plan) => !isTestFixturePlan(plan))
    .map((plan) => {
    const entitlements = plan.featureEntitlements as { features?: unknown; modelIds?: unknown }
    return {
      id: plan.id,
      key: plan.key,
      name: plan.name,
      description: plan.description,
      monthlyPriceMinor: plan.monthlyPriceMinor,
      yearlyPriceMinor: plan.yearlyPriceMinor,
      currency: plan.currency,
      trialDays: plan.trialDays,
      monthlyTokenAllowance: plan.monthlyTokenAllowance?.toString() ?? null,
      isActive: plan.isActive,
      features: stringArray(entitlements.features),
      modelIds: stringArray(entitlements.modelIds),
    }
  })

  const modelOptions = operationalModels.map((model) => ({
    key: `${model.provider.key}:${model.providerModelId}`,
    name: `${model.displayName} · ${model.provider.name}`,
  }))

  return (
    <AdminPlansClient
      plans={planValues}
      models={modelOptions}
      isOwner={ctx.isOwner}
      canWrite={hasAdminPermission(ctx.permissions, 'plans.write')}
      initialCoupons={coupons.map((c) => ({
        ...c,
        discountAmount: c.discountAmount?.toString() ?? null,
        expiresAt: c.expiresAt?.toISOString() ?? null,
      }))}
    />
  )
}
