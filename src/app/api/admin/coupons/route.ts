import { NextResponse } from 'next/server'
import { isOwnerAccount } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { getPrisma } from '@/lib/prisma'
import { consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { 'cache-control': 'no-store' } })
}

async function prepare(request: Request) {
  const user = await getCurrentUser()
  if (!user) return { response: jsonError('Authentication required.', 401) } as const
  if (!isOwnerAccount(user)) return { response: jsonError('Owner access required.', 403) } as const
  if (!isTrustedSameOrigin(request)) return { response: jsonError('Request origin rejected.', 403) } as const
  if (!(await consumeRateLimit('admin-coupons', user.id, 30, 3600))) return { response: jsonError('Coupon management limit reached.', 429) } as const

  const body = await readBoundedJsonRequest(request, 8192)
  if (!body.ok) return { response: jsonError(body.reason === 'too_large' ? 'Coupon request is too large.' : 'Invalid coupon request.', body.reason === 'too_large' ? 413 : 400) } as const
  return { user, coupon: body.value } as const
}

export async function GET(request: Request) {
  const prepared = await prepare(request)
  if ('response' in prepared) return prepared.response

  const url = new URL(request.url)
  const type = url.searchParams.get('type') ?? 'all'

  const db = getPrisma()

  // Note: coupons table may not exist yet - this is a placeholder for future implementation
  // In the meantime, return available subscription plans that can have coupons applied
  const plans = await db.subscriptionPlan.findMany({
    where: { isActive: true },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      key: true,
      name: true,
      currency: true,
      monthlyPriceMinor: true,
      yearlyPriceMinor: true,
      trialDays: true,
    },
  })

  return NextResponse.json({ plans, coupons: [] }, {
    headers: { 'cache-control': 'no-store' },
  })
}

export async function POST(request: Request) {
  const prepared = await prepare(request)
  if ('response' in prepared) return prepared.response

  const coupon = prepared.coupon as { type?: string; planId?: string; code?: string; discountPercentage?: number; discountAmount?: number; expiresAt?: string; maxUses?: number; perUserLimit?: number }
  const { type, planId, code, discountPercentage, discountAmount, expiresAt, maxUses, perUserLimit } = coupon

  const db = getPrisma()

  try {
    if (type === 'create' && planId && code) {
      // Create a new coupon for a plan
      const coupon = await db.coupon.create({
        data: {
          code,
          discountPercentage,
          discountAmount,
          expiresAt: expiresAt ? new Date(expiresAt) : null,
          maxUses: maxUses ?? null,
          perUserLimit: perUserLimit ?? null,
          subscriptionPlan: { connect: { id: planId } },
        },
        select: {
          id: true,
          code: true,
          discountPercentage: true,
          discountAmount: true,
          expiresAt: true,
          maxUses: true,
          perUserLimit: true,
          usedCount: true,
          subscriptionPlan: {
            select: { id: true, name: true, key: true },
          },
        },
      })
      return NextResponse.json(coupon, {
        headers: { 'cache-control': 'no-store' },
      })
    } else if (type === 'list' && planId) {
      // List coupons for a plan
      const coupons = await db.coupon.findMany({
        where: { subscriptionPlanId: planId },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          code: true,
          discountPercentage: true,
          discountAmount: true,
          expiresAt: true,
          maxUses: true,
          perUserLimit: true,
          usedCount: true,
        },
      })
      return NextResponse.json({ coupons }, {
        headers: { 'cache-control': 'no-store' },
      })
    } else {
      return jsonError('Invalid coupon operation.', 400)
    }
  } catch (error) {
    console.error('Coupon management error:', error)
    return jsonError('Could not manage coupons.', 503)
  }
}

export async function PUT(request: Request) {
  const prepared = await prepare(request)
  if ('response' in prepared) return prepared.response

  const coupon = prepared.coupon as { type?: string; couponId?: string; planId?: string; code?: string; discountPercentage?: number; discountAmount?: number; expiresAt?: string; maxUses?: number; perUserLimit?: number; isActive?: boolean }
  const { type, couponId, planId, code, discountPercentage, discountAmount, expiresAt, maxUses, perUserLimit, isActive } = coupon

  const db = getPrisma()

  try {
    if (type === 'update' && couponId) {
      const updateData: any = {}
      if (code !== undefined) updateData.code = code
      if (discountPercentage !== undefined) updateData.discountPercentage = discountPercentage
      if (discountAmount !== undefined) updateData.discountAmount = discountAmount
      if (expiresAt !== undefined) updateData.expiresAt = expiresAt ? new Date(expiresAt) : null
      if (maxUses !== undefined) updateData.maxUses = maxUses
      if (perUserLimit !== undefined) updateData.perUserLimit = perUserLimit
      if (isActive !== undefined) updateData.isActive = isActive

      const coupon = await db.coupon.update({
        where: { id: couponId },
        data: updateData,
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
          subscriptionPlan: {
            select: { id: true, name: true, key: true },
          },
        },
      })
      return NextResponse.json(coupon, {
        headers: { 'cache-control': 'no-store' },
      })
    } else if (type === 'delete' && couponId) {
      await db.coupon.delete({ where: { id: couponId } })
      return NextResponse.json({ success: true }, {
        headers: { 'cache-control': 'no-store' },
      })
    } else {
      return jsonError('Invalid coupon operation.', 400)
    }
  } catch (error) {
    console.error('Coupon management error:', error)
    return jsonError('Could not manage coupons.', 503)
  }
}