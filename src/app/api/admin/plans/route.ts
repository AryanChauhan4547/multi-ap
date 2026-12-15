import { NextResponse } from 'next/server'
import { isOwnerAccount } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { getPrisma } from '@/lib/prisma'
import { planInputSchema, validatePlanSemantics } from '@/lib/plan-input'
import type { PlanInput } from '@/lib/plan-input'
import { isRateLimitAllowed } from '@/lib/admin-auth'
import { consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { invalidatePlanCatalogCache } from '@/lib/server-cache'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_BODY_BYTES = 16_000

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { 'cache-control': 'no-store' } })
}

async function prepare(request: Request) {
  const user = await getCurrentUser()
  if (!user) return { response: jsonError('Authentication required.', 401) } as const
  if (!isOwnerAccount(user)) return { response: jsonError('Owner access required.', 403) } as const
  if (!isTrustedSameOrigin(request)) return { response: jsonError('Request origin rejected.', 403) } as const
  const rate = isRateLimitAllowed(await consumeRateLimit('admin-plans', user.id, 30, 3600))
  if (rate === 'limited') return { response: jsonError('Plan management limit reached.', 429) } as const
  if (rate === 'unavailable') return { response: jsonError('Rate limiting is temporarily unavailable.', 503) } as const

  const body = await readBoundedJsonRequest(request, MAX_BODY_BYTES)
  if (!body.ok) return { response: jsonError(body.reason === 'too_large' ? 'Plan request is too large.' : 'Invalid plan request.', body.reason === 'too_large' ? 413 : 400) } as const
  const parsed = planInputSchema.safeParse(body.value)
  if (!parsed.success) return { response: jsonError('Provide valid plan details, prices, limits, and entitlements.', 400) } as const

  const operationalModels = await getPrisma().aIModel.findMany({
    where: { status: 'OPERATIONAL', provider: { status: 'OPERATIONAL' } },
    select: { providerModelId: true, provider: { select: { key: true } } },
  })
  const operationalKeys = new Set(operationalModels.map((model) => `${model.provider.key}:${model.providerModelId}`))
  const semanticError = validatePlanSemantics(parsed.data, operationalKeys)
  if (semanticError) return { response: jsonError(semanticError, 400) } as const
  return { user, plan: parsed.data } as const
}

function planData(input: PlanInput) {
  return {
    name: input.name,
    description: input.description,
    monthlyPriceMinor: input.monthlyPriceMinor,
    yearlyPriceMinor: input.yearlyPriceMinor,
    currency: input.currency,
    trialDays: input.trialDays,
    monthlyTokenAllowance: input.monthlyTokenAllowance === null ? null : BigInt(input.monthlyTokenAllowance),
    isActive: input.isActive,
    featureEntitlements: input.featureEntitlements,
  }
}

export async function POST(request: Request) {
  const prepared = await prepare(request)
  if ('response' in prepared) return prepared.response
  const db = getPrisma()

  try {
    if (await db.subscriptionPlan.findUnique({ where: { key: prepared.plan.key }, select: { id: true } })) {
      return jsonError('A plan with this key already exists.', 409)
    }
    const created = await db.$transaction(async (tx) => {
      const plan = await tx.subscriptionPlan.create({ data: { key: prepared.plan.key, ...planData(prepared.plan) } })
      await tx.auditLog.create({
        data: {
          actorId: prepared.user.id,
          action: 'SUBSCRIPTION_PLAN_CREATED',
          targetType: 'subscription_plan',
          targetId: plan.id,
          metadata: {
            key: plan.key,
            active: plan.isActive,
            monthlyPriceMinor: plan.monthlyPriceMinor,
            yearlyPriceMinor: plan.yearlyPriceMinor,
            currency: plan.currency,
            trialDays: plan.trialDays,
            monthlyTokenAllowance: prepared.plan.monthlyTokenAllowance,
            features: prepared.plan.featureEntitlements.features,
            modelCount: prepared.plan.featureEntitlements.modelIds.length,
          },
        },
      })
      return plan
    })
    invalidatePlanCatalogCache()
    return NextResponse.json({ id: created.id, key: created.key }, { status: 201, headers: { 'cache-control': 'no-store' } })
  } catch {
    return jsonError('Could not create the subscription plan.', 503)
  }
}
