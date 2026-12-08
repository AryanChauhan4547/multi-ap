import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getPrisma } from '@/lib/prisma'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { validateManualSubscriptionAssignment } from '@/lib/subscription-policy'
import { canManageUserTarget } from '@/lib/user-admin-policy'
import { hasPendingBillingCheckout } from '@/lib/account-deletion-policy'
import { requireAdminApi } from '@/lib/admin-auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const assignmentSchema = z.object({
  planId: z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/),
  status: z.enum(['TRIALING', 'ACTIVE']),
  periodDays: z.number().int().min(1).max(366).optional(),
}).strict()

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { 'cache-control': 'no-store' } })
}

export async function PUT(request: Request, context: { params: Promise<{ userId: string }> }) {
  const authz = await requireAdminApi({
    request,
    permission: 'billing.write',
    isRead: false,
    rateLimitScope: 'admin-subscription-management',
    rateLimitMax: 30,
    rateLimitWindowSeconds: 3600,
  })
  if ('response' in authz) return authz.response
  const actor = authz.context.user
  const isOwner = authz.context.isOwner

  const { userId } = await context.params
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(userId)) return jsonError('User not found.', 404)
  const body = await readBoundedJsonRequest(request, 2048)
  if (!body.ok) return jsonError(body.reason === 'too_large' ? 'Subscription request is too large.' : 'Invalid subscription request.', body.reason === 'too_large' ? 413 : 400)
  const parsed = assignmentSchema.safeParse(body.value)
  if (!parsed.success) return jsonError('Choose a valid plan, access status, and duration.', 400)

  const db = getPrisma()
  try {
    const assigned = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${userId}, 0))::text`
      const [target, plan] = await Promise.all([
        tx.user.findUnique({
          where: { id: userId },
          select: { id: true, email: true, role: true, isActive: true, emailVerified: true, trialStartedAt: true, billingCheckoutExpiresAt: true },
        }),
        tx.subscriptionPlan.findUnique({
          where: { id: parsed.data.planId },
          select: { id: true, key: true, name: true, isActive: true, trialDays: true },
        }),
      ])
      if (!target) throw new Error('USER_NOT_FOUND')
      if (!canManageUserTarget(actor.id, target)) throw new Error('USER_PROTECTED')
      if (!isOwner && target.role !== 'USER') throw new Error('ADMIN_TARGET_PROTECTED')
      if (!plan) throw new Error('PLAN_NOT_FOUND')
      const policyError = validateManualSubscriptionAssignment(parsed.data, plan, target)
      if (policyError) throw new Error(`POLICY:${policyError}`)

      const now = new Date()
      if (hasPendingBillingCheckout(target.billingCheckoutExpiresAt, now)) throw new Error('CHECKOUT_PENDING')

      const externalSubscription = await tx.subscription.findFirst({
        where: { userId: target.id, paymentProvider: { not: null }, status: { in: ['ACTIVE', 'TRIALING', 'PAST_DUE'] } },
        select: { id: true },
      })
      if (externalSubscription) throw new Error('EXTERNAL_SUBSCRIPTION_ACTIVE')

      const periodDays = parsed.data.status === 'TRIALING' ? plan.trialDays : parsed.data.periodDays!
      const end = new Date(now.getTime() + periodDays * 24 * 60 * 60 * 1000)
      await tx.subscription.updateMany({
        where: { userId: target.id, status: { in: ['TRIALING', 'ACTIVE', 'PAST_DUE'] } },
        data: { status: 'CANCELED', cancelAtPeriodEnd: false, currentPeriodEndsAt: now },
      })
      const subscription = await tx.subscription.create({
        data: {
          userId: target.id,
          planId: plan.id,
          status: parsed.data.status,
          trialEndsAt: parsed.data.status === 'TRIALING' ? end : null,
          currentPeriodEndsAt: end,
        },
        select: { id: true, status: true, trialEndsAt: true, currentPeriodEndsAt: true },
      })
      if (parsed.data.status === 'TRIALING') {
        await tx.user.update({ where: { id: target.id }, data: { trialStartedAt: now } })
      }
      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'ADMIN_SUBSCRIPTION_ASSIGNED',
          targetType: 'subscription',
          targetId: subscription.id,
          metadata: {
            userId: target.id,
            planKey: plan.key,
            status: subscription.status,
            periodDays,
            manuallyGranted: true,
          },
        },
      })
      return { ...subscription, planName: plan.name }
    })
    return NextResponse.json({
      subscriptionId: assigned.id,
      status: assigned.status,
      planName: assigned.planName,
      trialEndsAt: assigned.trialEndsAt,
      currentPeriodEndsAt: assigned.currentPeriodEndsAt,
    }, { headers: { 'cache-control': 'no-store' } })
  } catch (error) {
    if (error instanceof Error && error.message === 'USER_NOT_FOUND') return jsonError('User not found.', 404)
    if (error instanceof Error && error.message === 'PLAN_NOT_FOUND') return jsonError('Plan not found.', 404)
    if (error instanceof Error && error.message === 'USER_PROTECTED') return jsonError('The configured owner, Super Admin, and your own account cannot receive a manual subscription here.', 403)
    if (error instanceof Error && error.message === 'ADMIN_TARGET_PROTECTED') return jsonError('Only the configured Super Admin Owner can modify subscriptions for admin accounts.', 403)
    if (error instanceof Error && error.message === 'CHECKOUT_PENDING') return jsonError('This user has a Stripe checkout in progress. Wait for it to finish or expire before granting manual access.', 409)
    if (error instanceof Error && error.message === 'EXTERNAL_SUBSCRIPTION_ACTIVE') return jsonError('This user has an active payment-provider subscription. Change or cancel it with the payment provider before granting manual access.', 409)
    if (error instanceof Error && error.message.startsWith('POLICY:')) return jsonError(error.message.slice('POLICY:'.length), 400)
    return jsonError('Could not assign the subscription.', 503)
  }
}
