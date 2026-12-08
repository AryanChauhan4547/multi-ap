import { NextResponse } from 'next/server'
import { jsonNoStore, requireAdminApi } from '@/lib/admin-auth'
import { getAIRouter } from '@/lib/ai-router'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const authz = await requireAdminApi({
    request,
    permission: 'analytics.read',
    isRead: false,
    rateLimitScope: 'admin-job-cancel',
    rateLimitMax: 60,
  })
  if ('response' in authz) return authz.response

  const { id } = await ctx.params
  const router = getAIRouter()
  await router.jobQueue.cancelJob(id)
  return jsonNoStore({ success: true })
}
