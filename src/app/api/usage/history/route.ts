import { USAGE_FEATURES, usageFeature, usageFeatureFilter, type UsageFeature } from '@/lib/usage-features'
import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/current-user'
import { hasPlatformAccess } from '@/lib/access-control'
import { getPrisma } from '@/lib/prisma'
import { isTrustedSameOriginRead } from '@/lib/http-security'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { 'cache-control': 'no-store' } })
}

export async function GET(request: Request) {
  if (!isTrustedSameOriginRead(request)) return jsonError('Request origin rejected.', 403)

  const user = await getCurrentUser()
  if (!user) return jsonError('Authentication required.', 401)
  if (!hasPlatformAccess(user)) return jsonError('An active subscription or trial is required.', 402)

  const url = new URL(request.url)
  const page = Math.max(1, parseInt(url.searchParams.get('page') ?? '1', 10))
  const pageSize = Math.min(100, Math.max(1, parseInt(url.searchParams.get('pageSize') ?? '20', 10)))
  const sort = url.searchParams.get('sort') ?? 'createdAt'
  const order = url.searchParams.get('order') === 'asc' ? 'asc' : 'desc'

  // Filters
  const dateFrom = url.searchParams.get('dateFrom')
  const dateTo = url.searchParams.get('dateTo')
  const modelId = url.searchParams.get('modelId')
  const providerKey = url.searchParams.get('providerKey')
  const projectId = url.searchParams.get('projectId')
  const success = url.searchParams.get('success')
  const minTokens = url.searchParams.get('minTokens')
  const maxTokens = url.searchParams.get('maxTokens')

  const db = getPrisma()

  // Build where clause
  const where: Record<string, unknown> = { userId: user.id }
  const feature = url.searchParams.get('feature')
  if (feature && Object.prototype.hasOwnProperty.call(USAGE_FEATURES, feature)) Object.assign(where, usageFeatureFilter(feature as UsageFeature))


  if (dateFrom || dateTo) {
    where.createdAt = {}
    if (dateFrom) where.createdAt = { ...where.createdAt as object, gte: new Date(dateFrom) }
    if (dateTo) where.createdAt = { ...where.createdAt as object, lte: new Date(dateTo) }
  }
  if (modelId) where.modelId = modelId
  if (providerKey) where.providerKey = providerKey
  if (projectId) return jsonError('Project usage filtering is not available for historical records.', 400)

  if (success !== null) {
    where.success = success === 'true'
  }

  if (minTokens || maxTokens) {
    where.billableUnits = {}
    if (minTokens) where.billableUnits = { ...where.billableUnits as object, gte: BigInt(minTokens) }
    if (maxTokens) where.billableUnits = { ...where.billableUnits as object, lte: BigInt(maxTokens) }
  }

  // Valid sort fields
  const validSortFields = ['createdAt', 'billableUnits', 'inputTokens', 'outputTokens', 'providerCost', 'latencyMs', 'modelId', 'providerKey']
  const sortField = validSortFields.includes(sort) ? sort : 'createdAt'

  const [records, total] = await Promise.all([
    db.usageRecord.findMany({
      where,
      orderBy: { [sortField]: order },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        requestId: true,
        modelId: true,
        providerKey: true,
        providerModelId: true,
        inputTokens: true,
        outputTokens: true,
        cachedInputTokens: true,
        reasoningTokens: true,
        tokenCountsEstimated: true,
        providerCost: true,
        providerCostCurrency: true,
        billableUnits: true,
        platformBillingExempt: true,
        latencyMs: true,
        success: true,
        createdAt: true,
      },
    }),
    db.usageRecord.count({ where }),
  ])

  // Determine feature type for each record
  const recordsWithFeature = records.map(r => {
    return {
      ...r,
      inputTokens: r.inputTokens?.toString() ?? null,
      outputTokens: r.outputTokens?.toString() ?? null,
      cachedInputTokens: r.cachedInputTokens?.toString() ?? null,
      reasoningTokens: r.reasoningTokens?.toString() ?? null,
      billableUnits: r.billableUnits.toString(),
      providerCost: r.providerCost?.toString() ?? null,
      feature: usageFeature(r.requestId),
      conversationTitle: null,
      projectId: null,
      modelName: r.providerModelId,
      providerName: r.providerKey,
    }
  })

  return NextResponse.json({
    records: recordsWithFeature,
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    },
  }, { headers: { 'cache-control': 'no-store' } })
}