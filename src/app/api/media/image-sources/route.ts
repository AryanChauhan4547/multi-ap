import { NextResponse } from 'next/server'
import { isTrustedSameOriginRead } from '@/lib/http-security'
import { getPrisma } from '@/lib/prisma'
import { getTruthfulSourceMetrics, syncSourceRegistryToDb } from '@/lib/image-engine/source-registry'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  if (!isTrustedSameOriginRead(request)) {
    return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  }

  const { searchParams } = new URL(request.url)
  const q = (searchParams.get('q') ?? '').trim().toLowerCase().slice(0, 100)
  const statusFilter = (searchParams.get('status') ?? '').trim().toUpperCase()
  const page = Math.max(1, Number(searchParams.get('page') ?? 1) || 1)
  const limit = Math.max(20, Math.min(200, Number(searchParams.get('limit') ?? 100) || 100))

  try {
    await syncSourceRegistryToDb()
    const db = getPrisma()
    const metrics = await getTruthfulSourceMetrics()

    const where = {
      ...(q
        ? {
            OR: [
              { domain: { contains: q, mode: 'insensitive' as const } },
              { name: { contains: q, mode: 'insensitive' as const } },
              { category: { contains: q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
      ...(statusFilter && ['ACTIVE', 'CONFIGURED', 'RATE_LIMITED', 'FAILING', 'UNSUPPORTED', 'AUTH_REQUIRED', 'BLOCKED'].includes(statusFilter)
        ? { status: statusFilter as 'ACTIVE' | 'CONFIGURED' | 'RATE_LIMITED' | 'FAILING' | 'UNSUPPORTED' | 'AUTH_REQUIRED' | 'BLOCKED' }
        : {}),
    }

    const [filteredCount, rows] = await Promise.all([
      db.imageSource.count({ where }),
      db.imageSource.findMany({
        where,
        orderBy: [{ status: 'asc' }, { uniqueImagesCount: 'desc' }, { domain: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          domain: true,
          name: true,
          category: true,
          connectorType: true,
          status: true,
          priority: true,
          authRequired: true,
          isVerified: true,
          uniqueImagesCount: true,
          lastCheckedAt: true,
          lastSuccessAt: true,
          lastPublishedAt: true,
          lastError: true,
        },
      }),
    ])

    const totalPages = Math.max(1, Math.ceil(filteredCount / limit))
    const safePage = Math.min(page, totalPages)

    return NextResponse.json(
      {
        // Truthful database-backed counts — NEVER fabricated
        totalSources: metrics.configuredSources,
        configuredSources: metrics.configuredSources,
        activeSources: metrics.activeSources,
        indexedSources: metrics.indexedSources,
        failingSources: metrics.failingSources,
        rateLimitedSources: metrics.rateLimitedSources,
        authRequiredSources: metrics.authRequiredSources,
        blockedSources: metrics.blockedSources,
        unsupportedSources: metrics.unsupportedSources,
        catalogDomainsCount: metrics.catalogDomainsCount,
        totalUniqueIndexedImages: metrics.totalUniqueIndexedImages,
        lastSuccessfulFetch: metrics.lastSuccessfulFetch,
        filteredCount,
        page: safePage,
        totalPages,
        items: rows.map((r) => ({
          domain: r.domain,
          name: r.name,
          category: r.category,
          connectorType: r.connectorType,
          status: r.status,
          priority: r.priority,
          authRequired: r.authRequired,
          isVerified: r.isVerified,
          uniqueImagesCount: r.uniqueImagesCount,
          lastCheckedAt: r.lastCheckedAt?.toISOString() ?? null,
          lastSuccessAt: r.lastSuccessAt?.toISOString() ?? null,
          lastPublishedAt: r.lastPublishedAt?.toISOString() ?? null,
          lastError: r.lastError,
        })),
      },
      { headers: { 'Cache-Control': 'private, max-age=30' } },
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load image sources.'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
