import { NextResponse } from 'next/server'
import { getPrisma } from '@/lib/prisma'
import { planInputSchema, validatePlanSemantics } from '@/lib/plan-input'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { getCurrentUser } from '@/lib/current-user'
import { isOwnerAccount } from '@/lib/access-control'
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

export async function PATCH(request: Request, context: { params: Promise<{ planId: string }> }) {
  const { planId } = await context.params
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(planId)) return jsonError('Plan not found.', 404)
  const user = await getCurrentUser()
  if (!user) return jsonError('Authentication required.', 401)
  if (!isOwnerAccount(user)) return jsonError('Owner access required.', 403)
  if (!isTrustedSameOrigin(request)) return jsonError('Request origin rejected.', 403)
  const rate = isRateLimitAllowed(await consumeRateLimit('admin-plans', user.id, 30, 3600))
  if (rate === 'limited') return jsonError('Plan management limit reached.', 429)
  if (rate === 'unavailable') return jsonError('Rate limiting is temporarily unavailable.', 503)

  const body = await readBoundedJsonRequest(request, MAX_BODY_BYTES)
  if (!body.ok) return jsonError(body.reason === 'too_large' ? 'Plan request is too large.' : 'Invalid plan request.', body.reason === 'too_large' ? 413 : 400)
  const parsed = planInputSchema.safeParse(body.value)
  if (!parsed.success) return jsonError('Provide valid plan details, prices, limits, and entitlements.', 400)
  const db = getPrisma()
  const [existing, operationalModels] = await Promise.all([
    db.subscriptionPlan.findUnique({ where: { id: planId }, select: { id: true, key: true } }),
    db.aIModel.findMany({ where: { status: 'OPERATIONAL', provider: { status: 'OPERATIONAL' } }, select: { providerModelId: true, provider: { select: { key: true } } } }),
  ])
  if (!existing) return jsonError('Plan not found.', 404)
  if (parsed.data.key !== existing.key) return jsonError('Plan keys cannot be changed after creation.', 400)
  const operationalKeys = new Set(operationalModels.map((model) => `${model.provider.key}:${model.providerModelId}`))
  const semanticError = validatePlanSemantics(parsed.data, operationalKeys)
  if (semanticError) return jsonError(semanticError, 400)

  try {
    await db.$transaction(async (tx) => {
      await tx.subscriptionPlan.update({
        where: { id: existing.id },
        data: {
          name: parsed.data.name,
          description: parsed.data.description,
          monthlyPriceMinor: parsed.data.monthlyPriceMinor,
          yearlyPriceMinor: parsed.data.yearlyPriceMinor,
          currency: parsed.data.currency,
          trialDays: parsed.data.trialDays,
          monthlyTokenAllowance: parsed.data.monthlyTokenAllowance === null ? null : BigInt(parsed.data.monthlyTokenAllowance),
          isActive: parsed.data.isActive,
          featureEntitlements: parsed.data.featureEntitlements,
        },
      })
      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: 'SUBSCRIPTION_PLAN_UPDATED',
          targetType: 'subscription_plan',
          targetId: existing.id,
          metadata: {
            key: existing.key,
            active: parsed.data.isActive,
            monthlyPriceMinor: parsed.data.monthlyPriceMinor,
            yearlyPriceMinor: parsed.data.yearlyPriceMinor,
            currency: parsed.data.currency,
            trialDays: parsed.data.trialDays,
            monthlyTokenAllowance: parsed.data.monthlyTokenAllowance,
            features: parsed.data.featureEntitlements.features,
            modelCount: parsed.data.featureEntitlements.modelIds.length,
          },
        },
      })
    })
  } catch {
    return jsonError('Could not update the subscription plan.', 503)
  }

  invalidatePlanCatalogCache()
  return NextResponse.json({ id: existing.id, key: existing.key, updated: true }, { headers: { 'cache-control': 'no-store' } })
}
