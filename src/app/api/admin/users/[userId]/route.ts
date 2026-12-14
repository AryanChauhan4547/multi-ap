import { NextResponse } from 'next/server'
import { z } from 'zod'
import { compare } from 'bcryptjs'
import { isConfiguredOwnerEmail, isOwnerAccount } from '@/lib/access-control'
import { hasPendingBillingCheckout, hasUnsettledStripeSubscription } from '@/lib/account-deletion-policy'
import { requireAdminApi } from '@/lib/admin-auth'
import { recoverStaleChatRequests } from '@/lib/chat-recovery'
import { getPrisma } from '@/lib/prisma'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { canManageUserTarget } from '@/lib/user-admin-policy'
import { readUserTelemetryRecord, telemetryStoreKey } from '@/lib/user-telemetry'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const updateSchema = z.object({
  role: z.enum(['USER', 'ADMIN']).optional(),
  isActive: z.boolean().optional(),
  billingExempt: z.boolean().optional(),
}).strict().refine((value) => value.role !== undefined || value.isActive !== undefined || value.billingExempt !== undefined)

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { 'cache-control': 'no-store' } })
}

export async function GET(request: Request, context: { params: Promise<{ userId: string }> }) {
  const authz = await requireAdminApi({
    request,
    permission: 'users.read',
    isRead: true,
    rateLimitScope: 'admin-user-detail',
    rateLimitMax: 120,
  })
  if ('response' in authz) return authz.response

  const { userId } = await context.params
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(userId)) return jsonError('User not found.', 404)

  const db = getPrisma()
  const now = new Date()
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))

  const [target, usageMonth, activeReservations, creditAdjMonth, creditHistory, auditLogs, tickets, telemetry] = await Promise.all([
    db.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        emailVerified: true,
        role: true,
        isActive: true,
        billingExempt: true,
        sessionVersion: true,
        trialStartedAt: true,
        ageVerified: true,
        ageConsentGiven: true,
        createdAt: true,
        updatedAt: true,
        accounts: { select: { provider: true, type: true } },
        subscriptions: {
          orderBy: { createdAt: 'desc' },
          take: 10,
          select: {
            id: true,
            status: true,
            billingInterval: true,
            paymentProvider: true,
            trialEndsAt: true,
            currentPeriodEndsAt: true,
            cancelAtPeriodEnd: true,
            createdAt: true,
            plan: { select: { id: true, key: true, name: true, monthlyTokenAllowance: true } },
          },
        },
        adminPermissionGrant: { select: { permissions: true, note: true, updatedAt: true } },
        _count: {
          select: {
            conversations: true,
            usageRecords: true,
            comparisonRuns: true,
            experts: true,
            knowledgeBases: true,
            supportTickets: true,
          },
        },
      },
    }),
    db.usageRecord.aggregate({
      where: { userId, createdAt: { gte: monthStart } },
      _sum: { billableUnits: true, inputTokens: true, outputTokens: true, providerCost: true },
      _count: { _all: true },
    }),
    db.usageReservation.aggregate({
      where: { userId, expiresAt: { gt: now } },
      _sum: { reservedUnits: true },
      _count: { _all: true },
    }),
    db.creditAdjustment.aggregate({
      where: { userId, periodStart: monthStart },
      _sum: { deltaUnits: true },
    }),
    db.creditAdjustment.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 15,
      select: {
        id: true,
        deltaUnits: true,
        periodStart: true,
        reason: true,
        createdAt: true,
        actor: { select: { email: true } },
      },
    }),
    db.auditLog.findMany({
      where: { OR: [{ actorId: userId }, { targetId: userId }] },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: {
        id: true,
        action: true,
        targetType: true,
        targetId: true,
        metadata: true,
        createdAt: true,
        actor: { select: { email: true } },
      },
    }),
    db.supportTicket.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      take: 10,
      select: { id: true, subject: true, status: true, priority: true, updatedAt: true },
    }),
    readUserTelemetryRecord(db, userId),
  ])

  if (!target) return jsonError('User not found.', 404)

  return NextResponse.json({
    user: {
      ...target,
      emailVerified: target.emailVerified?.toISOString() ?? null,
      trialStartedAt: target.trialStartedAt?.toISOString() ?? null,
      createdAt: target.createdAt.toISOString(),
      updatedAt: target.updatedAt.toISOString(),
      subscriptions: target.subscriptions.map((s) => ({
        ...s,
        trialEndsAt: s.trialEndsAt?.toISOString() ?? null,
        currentPeriodEndsAt: s.currentPeriodEndsAt?.toISOString() ?? null,
        createdAt: s.createdAt.toISOString(),
        plan: {
          ...s.plan,
          monthlyTokenAllowance: s.plan.monthlyTokenAllowance?.toString() ?? null,
        },
      })),
      canManage: authz.context.isOwner
        ? canManageUserTarget(authz.context.user.id, target)
        : target.role === 'USER' && canManageUserTarget(authz.context.user.id, target),
    },
    usage: {
      monthStart: monthStart.toISOString(),
      requests: usageMonth._count._all,
      billableUnits: (usageMonth._sum.billableUnits ?? BigInt(0)).toString(),
      inputTokens: (usageMonth._sum.inputTokens ?? BigInt(0)).toString(),
      outputTokens: (usageMonth._sum.outputTokens ?? BigInt(0)).toString(),
      providerCost: usageMonth._sum.providerCost?.toString() ?? '0',
      activeReservations: activeReservations._count._all,
      reservedUnits: (activeReservations._sum.reservedUnits ?? BigInt(0)).toString(),
      creditAdjustmentsMonth: (creditAdjMonth._sum.deltaUnits ?? BigInt(0)).toString(),
    },
    creditHistory: creditHistory.map((c) => ({
      id: c.id,
      deltaUnits: c.deltaUnits.toString(),
      periodStart: c.periodStart.toISOString(),
      reason: c.reason,
      createdAt: c.createdAt.toISOString(),
      actorEmail: c.actor?.email ?? 'System',
    })),
    auditLogs: auditLogs.map((l) => ({
      id: l.id,
      action: l.action,
      targetType: l.targetType,
      targetId: l.targetId,
      metadata: l.metadata,
      createdAt: l.createdAt.toISOString(),
      actorEmail: l.actor?.email ?? 'System',
    })),
    tickets: tickets.map((t) => ({
      ...t,
      updatedAt: t.updatedAt.toISOString(),
    })),
    telemetry,
  }, { headers: { 'cache-control': 'no-store' } })
}

export async function PATCH(request: Request, context: { params: Promise<{ userId: string }> }) {
  const body = await readBoundedJsonRequest(request, 2048)
  if (!body.ok) return jsonError(body.reason === 'too_large' ? 'User update is too large.' : 'Invalid user update.', body.reason === 'too_large' ? 413 : 400)
  const parsed = updateSchema.safeParse(body.value)
  if (!parsed.success) return jsonError('Choose a valid user role, billing exemption, or account status.', 400)

  const requiredPermission = parsed.data.role !== undefined || parsed.data.billingExempt !== undefined
    ? 'users.roles'
    : 'users.write'

  // Role and billingExempt changes are strictly Owner-only; status suspension uses users.write
  const authz = await requireAdminApi({
    request,
    permission: requiredPermission === 'users.roles' ? 'rbac.manage' : 'users.write',
    isRead: false,
    rateLimitScope: 'admin-user-management',
    rateLimitMax: 120,
  })
  if ('response' in authz) return authz.response
  const actor = authz.context.user
  const actorIsOwner = authz.context.isOwner && isOwnerAccount(actor)

  if ((parsed.data.role !== undefined || parsed.data.billingExempt !== undefined) && !actorIsOwner) {
    return jsonError('Only the configured Super Admin Owner can change roles or billing exemptions.', 403)
  }

  const { userId } = await context.params
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(userId)) return jsonError('User not found.', 404)

  const db = getPrisma()
  try {
    const updated = await db.$transaction(async (tx) => {
      // Serialize role changes with owner bootstrap and other account mutations.
      // The policy check must see the current committed role after acquiring
      // the same row lock that bootstrap uses for promotion.
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`
      const target = await tx.user.findUnique({ where: { id: userId }, select: { id: true, email: true, role: true, isActive: true, billingExempt: true } })
      if (!target) throw new Error('USER_NOT_FOUND')
      if (!canManageUserTarget(actor.id, target)) throw new Error('USER_PROTECTED')
      if (!actorIsOwner && target.role !== 'USER') throw new Error('USER_PROTECTED')

      const nextRole = parsed.data.role ?? target.role
      const nextIsActive = parsed.data.isActive ?? target.isActive
      const nextBillingExempt = parsed.data.billingExempt ?? target.billingExempt
      const update = await tx.user.update({
        where: { id: target.id },
        data: {
          ...(parsed.data.role !== undefined ? { role: parsed.data.role } : {}),
          ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
          ...(parsed.data.billingExempt !== undefined ? { billingExempt: parsed.data.billingExempt } : {}),
          sessionVersion: { increment: 1 },
        },
        select: { id: true, role: true, isActive: true, billingExempt: true },
      })
      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'ADMIN_USER_UPDATED',
          targetType: 'user',
          targetId: target.id,
          metadata: {
            previousRole: target.role,
            nextRole,
            previousIsActive: target.isActive,
            nextIsActive,
            previousBillingExempt: target.billingExempt,
            nextBillingExempt,
          },
        },
      })
      return update
    })
    return NextResponse.json({ userId: updated.id, role: updated.role, isActive: updated.isActive, billingExempt: updated.billingExempt }, { headers: { 'cache-control': 'no-store' } })
  } catch (error) {
    if (error instanceof Error && error.message === 'USER_NOT_FOUND') return jsonError('User not found.', 404)
    if (error instanceof Error && error.message === 'USER_PROTECTED') return jsonError('The configured owner, Super Admin, and your own account cannot be changed here.', 403)
    return jsonError('Could not update the user account.', 503)
  }
}

const removeAccountSchema = z.object({
  mode: z.enum(['deactivate', 'delete']),
  direct: z.boolean().optional(),
  confirmIdentifier: z.string().trim().max(200).optional(),
  password: z.string().max(200).optional(),
  confirmPhrase: z.string().trim().max(64).optional(),
  reason: z.string().trim().max(300).optional(),
}).strict()

export async function DELETE(request: Request, context: { params: Promise<{ userId: string }> }) {
  const authz = await requireAdminApi({
    request,
    permission: 'rbac.manage',
    isRead: false,
    rateLimitScope: 'admin-user-removal',
    rateLimitMax: 20,
  })
  if ('response' in authz) return authz.response
  const actor = authz.context.user
  const actorIsOwner = authz.context.isOwner && isOwnerAccount(actor)
  if (!actorIsOwner) {
    return jsonError('Only the configured Super Admin Owner can deactivate or delete accounts.', 403)
  }

  const body = await readBoundedJsonRequest(request, 2048)
  if (!body.ok) return jsonError(body.reason === 'too_large' ? 'Removal request is too large.' : 'Invalid removal request.', body.reason === 'too_large' ? 413 : 400)
  const parsed = removeAccountSchema.safeParse(body.value)
  if (!parsed.success) return jsonError('Provide removal mode and explicit account confirmation.', 400)

  const { userId } = await context.params
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(userId)) return jsonError('User not found.', 404)

  const db = getPrisma()
  const actorRecord = await db.user.findUnique({
    where: { id: actor.id },
    select: { id: true, passwordHash: true },
  })
  if (!actorRecord) return jsonError('Owner account not found.', 401)

  const isDirectOwnerAction = parsed.data.direct === true

  if (actorRecord.passwordHash) {
    if (parsed.data.password) {
      const passwordValid = await compare(parsed.data.password, actorRecord.passwordHash)
      if (!passwordValid) {
        return jsonError('Owner password verification failed.', 401)
      }
    } else if (!isDirectOwnerAction) {
      return jsonError('Reauthentication with your owner password is required for account removal.', 401)
    }
  } else if (!isDirectOwnerAction) {
    const expectedPhrase = parsed.data.mode === 'delete' ? 'DELETE ACCOUNT' : 'DEACTIVATE ACCOUNT'
    if (parsed.data.confirmPhrase !== expectedPhrase) {
      return jsonError(`Type "${expectedPhrase}" to confirm.`, 400)
    }
  }

  try {
    if (parsed.data.mode === 'delete') {
      await recoverStaleChatRequests(db, userId)
    }

    const result = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${userId}, 0))::text`

      const target = await tx.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          role: true,
          isActive: true,
          billingCheckoutExpiresAt: true,
        },
      })
      if (!target) throw new Error('USER_NOT_FOUND')
      if (!canManageUserTarget(actor.id, target) || target.role === 'SUPER_ADMIN' || isConfiguredOwnerEmail(target.email)) {
        throw new Error('USER_PROTECTED')
      }

      if (parsed.data.confirmIdentifier && parsed.data.confirmIdentifier.trim().length > 0) {
        const expectedIdentifier = (target.email ?? target.id).trim().toLowerCase()
        if (parsed.data.confirmIdentifier.trim().toLowerCase() !== expectedIdentifier) {
          throw new Error('CONFIRMATION_MISMATCH')
        }
      } else if (!isDirectOwnerAction) {
        throw new Error('CONFIRMATION_MISMATCH')
      }

      const now = new Date()
      if (parsed.data.mode === 'deactivate') {
        await Promise.all([
          tx.session.deleteMany({ where: { userId: target.id } }),
          tx.passwordResetToken.deleteMany({ where: { userId: target.id } }),
          tx.accountDeletionToken.deleteMany({ where: { userId: target.id } }),
        ])
        await tx.user.update({
          where: { id: target.id },
          data: {
            isActive: false,
            sessionVersion: { increment: 1 },
          },
        })
        await tx.auditLog.create({
          data: {
            actorId: actor.id,
            action: 'ADMIN_USER_DEACTIVATED',
            targetType: 'user',
            targetId: target.id,
            metadata: {
              reason: parsed.data.reason || null,
              retainedRecords: true,
            },
          },
        })
        return { mode: 'deactivate' as const, userId: target.id }
      }

      if (hasPendingBillingCheckout(target.billingCheckoutExpiresAt, now)) {
        throw new Error('STRIPE_CHECKOUT_PENDING')
      }
      const activeChat = await tx.usageReservation.findFirst({
        where: { userId: target.id, expiresAt: { gt: now } },
        select: { requestId: true },
      })
      if (activeChat) throw new Error('CHAT_REQUEST_ACTIVE')

      const subscriptions = await tx.subscription.findMany({
        where: { userId: target.id },
        select: { paymentProvider: true, status: true, cancelAtPeriodEnd: true },
      })
      if (hasUnsettledStripeSubscription(subscriptions)) {
        throw new Error('STRIPE_SUBSCRIPTION_ACTIVE')
      }

      const retainedUsage = await tx.usageRecord.count({ where: { userId: target.id } })

      await Promise.all([
        tx.session.deleteMany({ where: { userId: target.id } }),
        tx.account.deleteMany({ where: { userId: target.id } }),
        ...(target.email ? [tx.verificationToken.deleteMany({ where: { identifier: target.email } })] : []),
        tx.passwordResetToken.deleteMany({ where: { userId: target.id } }),
        tx.accountDeletionToken.deleteMany({ where: { userId: target.id } }),
        tx.usageReservation.deleteMany({ where: { userId: target.id } }),
        tx.conversation.deleteMany({ where: { userId: target.id } }),
        tx.comparisonRun.deleteMany({ where: { userId: target.id } }),
        tx.expert.deleteMany({ where: { userId: target.id } }),
        tx.knowledgeBase.deleteMany({ where: { userId: target.id } }),
        tx.adminPermissionGrant.deleteMany({ where: { userId: target.id } }),
        tx.subscription.deleteMany({ where: { userId: target.id } }),
        tx.systemSetting.deleteMany({ where: { key: { in: [telemetryStoreKey(target.id), `memory:user:${target.id}`] } } }),
      ])

      await tx.user.update({
        where: { id: target.id },
        data: {
          name: null,
          email: null,
          emailVerified: null,
          image: null,
          passwordHash: null,
          role: 'USER',
          isActive: false,
          billingExempt: false,
          sessionVersion: { increment: 1 },
        },
      })

      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'ADMIN_USER_DELETED',
          targetType: 'user',
          targetId: target.id,
          metadata: {
            personalDataRemoved: true,
            retainedUsageRecordCount: retainedUsage,
            reason: parsed.data.reason || null,
          },
        },
      })

      return { mode: 'delete' as const, userId: target.id, retainedUsageRecordCount: retainedUsage }
    }, { isolationLevel: 'Serializable' })

    return NextResponse.json({
      ok: true,
      ...result,
      message: result.mode === 'deactivate'
        ? 'Account deactivated and active sessions revoked.'
        : 'Account personal data removed, sessions revoked, and immutable billing/audit records preserved.',
    }, { headers: { 'cache-control': 'no-store' } })
  } catch (error) {
    if (error instanceof Error && error.message === 'USER_NOT_FOUND') return jsonError('User not found.', 404)
    if (error instanceof Error && error.message === 'USER_PROTECTED') return jsonError('The configured owner, Super Admin, and your own account cannot be removed.', 403)
    if (error instanceof Error && error.message === 'CONFIRMATION_MISMATCH') return jsonError('Account confirmation does not match the target account email or ID.', 400)
    if (error instanceof Error && error.message === 'STRIPE_SUBSCRIPTION_ACTIVE') return jsonError('Cancel the user\'s active Stripe subscription before deleting this account.', 409)
    if (error instanceof Error && error.message === 'STRIPE_CHECKOUT_PENDING') return jsonError('Wait for the user\'s pending Stripe checkout to expire before deleting this account.', 409)
    if (error instanceof Error && error.message === 'CHAT_REQUEST_ACTIVE') return jsonError('Wait for active AI requests to finish before deleting this account.', 409)
    return jsonError('Could not process account removal.', 503)
  }
}
