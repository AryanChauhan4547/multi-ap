import { NextResponse } from 'next/server'
import { jsonNoStore, requireAdminApi } from '@/lib/admin-auth'
import { getPrisma } from '@/lib/prisma'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const authz = await requireAdminApi({
    request,
    permission: 'analytics.read',
    isRead: false,
    rateLimitScope: 'admin-job-retry',
    rateLimitMax: 60,
  })
  if ('response' in authz) return authz.response

  const { id } = await ctx.params
  const db = getPrisma()
  const job = await db.job.findUnique({ where: { id } })
  if (!job) return NextResponse.json({ error: 'Job not found.' }, { status: 404 })
  if (job.status !== 'FAILED' && job.status !== 'CANCELLED') {
    return NextResponse.json({ error: 'Job is not retryable.' }, { status: 400 })
  }
  await db.job.update({
    where: { id },
    data: {
      status: 'QUEUED',
      error: null,
      claimedBy: null,
      claimedAt: null,
      startedAt: null,
      completedAt: null,
    },
  })
  return jsonNoStore({ success: true })
}
