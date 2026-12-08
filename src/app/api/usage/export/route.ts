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

function escapeCsv(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return ''
  const str = String(value)
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export async function GET(request: Request) {
  if (!isTrustedSameOriginRead(request)) return jsonError('Request origin rejected.', 403)

  const user = await getCurrentUser()
  if (!user) return jsonError('Authentication required.', 401)
  if (!hasPlatformAccess(user)) return jsonError('An active subscription or trial is required.', 402)

  const url = new URL(request.url)
  const dateFrom = url.searchParams.get('dateFrom')
  const dateTo = url.searchParams.get('dateTo')
  const modelId = url.searchParams.get('modelId')
  const providerKey = url.searchParams.get('providerKey')
  const projectId = url.searchParams.get('projectId')
  const success = url.searchParams.get('success')

  const db = getPrisma()

  // Build where clause (same as history)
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
  if (success !== null) where.success = success === 'true'

  // Fetch bounded records for export to keep CSV generation fast
  const MAX_EXPORT_RECORDS = 5000
  const records = await db.usageRecord.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: MAX_EXPORT_RECORDS,
    select: {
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
      model: { select: { displayName: true, provider: { select: { key: true, name: true } } } },
    },
  })

  // Build CSV
  const headers = [
    'Request ID',
    'Feature',
    'Date (UTC)',
    'Model ID',
    'Model Name',
    'Provider',
    'Provider Model ID',
    'Input Tokens',
    'Output Tokens',
    'Cached Input Tokens',
    'Reasoning Tokens',
    'Estimated',
    'Billable Units',
    'Provider Cost',
    'Cost Currency',
    'Billing Exempt',
    'Latency (ms)',
    'Success',
    'Conversation ID',
    'Conversation Title',
    'Project ID',
  ]

  const lines: string[] = [headers.join(',')]
  for (const r of records) {
    lines.push([
      r.requestId,
      USAGE_FEATURES[usageFeature(r.requestId)],
      r.createdAt.toISOString(),
      r.modelId ?? '',
      r.model?.displayName ?? r.providerModelId ?? '',
      r.model?.provider.name ?? r.providerKey,
      r.providerModelId,
      r.inputTokens?.toString() ?? '',
      r.outputTokens?.toString() ?? '',
      r.cachedInputTokens?.toString() ?? '',
      r.reasoningTokens?.toString() ?? '',
      r.tokenCountsEstimated ? 'true' : 'false',
      r.billableUnits.toString(),
      r.providerCost?.toString() ?? '',
      r.providerCostCurrency ?? '',
      r.platformBillingExempt ? 'true' : 'false',
      r.latencyMs?.toString() ?? '',
      r.success ? 'true' : 'false',
      '',
      '',
      '',
    ].map(escapeCsv).join(','))
  }

  const csv = lines.join('\n')

  const filename = `usage-export-${new Date().toISOString().slice(0, 10)}.csv`

  return new NextResponse(csv, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${filename}"`,
      'cache-control': 'no-store',
    },
  })
}