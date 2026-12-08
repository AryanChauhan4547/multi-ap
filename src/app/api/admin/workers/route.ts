import { NextResponse } from 'next/server'
import { jsonNoStore, requireAdminApi } from '@/lib/admin-auth'
import { getPrisma } from '@/lib/prisma'
import { getAIRouter } from '@/lib/ai-router'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const authz = await requireAdminApi({
    request,
    permission: 'analytics.read',
    isRead: true,
    rateLimitScope: 'admin-workers-read',
    rateLimitMax: 120,
  })
  if ('response' in authz) return authz.response

  const db = getPrisma()
  const router = getAIRouter()

  const workers = await router.workerRegistry.listWorkers()
  const models = await router.modelRegistry.listModels()
  const jobStats = await router.jobQueue.getJobStats()
  const recentJobs = await db.job.findMany({
    orderBy: { createdAt: 'desc' },
    take: 50,
  })

  const localCount = await db.job.count({ where: { type: { in: ['CHAT', 'IMAGE_GENERATION'] } } })
  const usageSummary = { localJobs: localCount, cloudJobs: 0, totalJobs: localCount }

  return jsonNoStore({ workers, models, jobStats, recentJobs, usageSummary })
}
