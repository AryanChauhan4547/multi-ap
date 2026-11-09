import { NextResponse } from 'next/server'
import { z } from 'zod'
import { isOwnerAccount } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { getPrisma } from '@/lib/prisma'
import { consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { canManageUserTarget } from '@/lib/user-admin-policy'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const updateSchema = z.object({
  role: z.enum(['USER', 'ADMIN']).optional(),
  isActive: z.boolean().optional(),
}).strict().refine((value) => value.role !== undefined || value.isActive !== undefined)

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { 'cache-control': 'no-store' } })
}

export async function PATCH(request: Request, context: { params: Promise<{ userId: string }> }) {
  const actor = await getCurrentUser()
  if (!actor) return jsonError('Authentication required.', 401)
  if (!isOwnerAccount(actor)) return jsonError('Owner access required.', 403)
  if (!isTrustedSameOrigin(request)) return jsonError('Request origin rejected.', 403)
  if (!(await consumeRateLimit('admin-user-management', actor.id, 120, 3600))) return jsonError('User-management limit reached.', 429)

  const { userId } = await context.params
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(userId)) return jsonError('User not found.', 404)
  const body = await readBoundedJsonRequest(request, 2048)
  if (!body.ok) return jsonError(body.reason === 'too_large' ? 'User update is too large.' : 'Invalid user update.', body.reason === 'too_large' ? 413 : 400)
  const parsed = updateSchema.safeParse(body.value)
  if (!parsed.success) return jsonError('Choose a valid user role or account status.', 400)

  const db = getPrisma()
  try {
    const updated = await db.$transaction(async (tx) => {
      // Serialize role changes with owner bootstrap and other account mutations.
      // The policy check must see the current committed role after acquiring
      // the same row lock that bootstrap uses for promotion.
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`
      const target = await tx.user.findUnique({ where: { id: userId }, select: { id: true, email: true, role: true, isActive: true } })
      if (!target) throw new Error('USER_NOT_FOUND')
      if (!canManageUserTarget(actor.id, target)) throw new Error('USER_PROTECTED')

      const nextRole = parsed.data.role ?? target.role
      const nextIsActive = parsed.data.isActive ?? target.isActive
      const update = await tx.user.update({
        where: { id: target.id },
        data: {
          ...(parsed.data.role !== undefined ? { role: parsed.data.role } : {}),
          ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
          sessionVersion: { increment: 1 },
        },
        select: { id: true, role: true, isActive: true },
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
          },
        },
      })
      return update
    })
    return NextResponse.json({ userId: updated.id, role: updated.role, isActive: updated.isActive }, { headers: { 'cache-control': 'no-store' } })
  } catch (error) {
    if (error instanceof Error && error.message === 'USER_NOT_FOUND') return jsonError('User not found.', 404)
    if (error instanceof Error && error.message === 'USER_PROTECTED') return jsonError('The configured owner, Super Admin, and your own account cannot be changed here.', 403)
    return jsonError('Could not update the user account.', 503)
  }
}
