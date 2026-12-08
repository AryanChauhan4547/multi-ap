import { timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { getPrisma } from '@/lib/prisma'
import { isAlwaysBlockedImage, webImage } from '@/lib/image-gallery'
import { canonicalizeImageUrl } from '@/lib/image-engine/dedup'
import { parseSafeDate, type DiscoveredImage } from '@/lib/image-engine/connectors'
import { ingestImageBatch } from '@/lib/image-engine/ingestion-worker'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function verifySecret(headerValue: string | null, expected: string | undefined): boolean {
  if (!headerValue || !expected) return false
  const token = headerValue.startsWith('Bearer ') ? headerValue.slice(7).trim() : headerValue.trim()
  const a = Buffer.from(token)
  const b = Buffer.from(expected.trim())
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

/**
 * Near-real-time webhook ingestion endpoint for authorized external event sources
 * (e.g., creator RSS-to-webhook relays, partner CMS publish hooks, or scheduled crawlers).
 */
export async function POST(request: Request) {
  const secret = process.env.IMAGE_WEBHOOK_SECRET || process.env.CRON_SECRET
  const authHeader = request.headers.get('authorization') || request.headers.get('x-webhook-secret')
  if (!secret || !verifySecret(authHeader, secret)) {
    return NextResponse.json({ error: 'Unauthorized webhook request.' }, { status: 401 })
  }

  let body: {
    sourceDomain?: string
    provider?: string
    items?: Array<{
      fullUrl?: string
      thumbUrl?: string
      sourceUrl?: string
      title?: string
      description?: string
      creatorName?: string
      category?: string
      tags?: string[]
      width?: number
      height?: number
      license?: string
      publishedAt?: string | number
      engagementScore?: number
    }>
  }

  try {
    body = (await request.json()) as typeof body
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 })
  }

  const rawItems = Array.isArray(body.items) ? body.items.slice(0, 100) : []
  if (rawItems.length === 0) {
    return NextResponse.json({ error: 'At least one image item is required.' }, { status: 400 })
  }

  const provider = (body.provider ?? 'Webhook').slice(0, 80)
  const discovered: DiscoveredImage[] = []

  for (const item of rawItems) {
    const fullUrl = webImage(item.fullUrl)
    if (!fullUrl) continue
    const sourceUrl = webImage(item.sourceUrl) ?? fullUrl
    const thumbUrl = webImage(item.thumbUrl) ?? fullUrl
    const title = (item.title ?? 'Published Image').trim().slice(0, 450)
    if (isAlwaysBlockedImage(title, fullUrl, sourceUrl)) continue

    let domain = body.sourceDomain?.trim().toLowerCase() ?? ''
    if (!domain) {
      try {
        domain = new URL(sourceUrl).hostname.replace(/^www\./i, '').toLowerCase()
      } catch {
        domain = 'web'
      }
    }

    const publishedAt = parseSafeDate(item.publishedAt)
    discovered.push({
      canonicalUrl: canonicalizeImageUrl(fullUrl),
      fullUrl,
      thumbUrl,
      sourceUrl,
      domain,
      title,
      description: item.description?.slice(0, 500),
      creatorName: item.creatorName?.slice(0, 180),
      subjectTags: Array.isArray(item.tags) ? item.tags.map((t) => String(t).toLowerCase()).slice(0, 12) : [],
      category: item.category?.slice(0, 64) || 'web',
      provider,
      width: Number(item.width) || 0,
      height: Number(item.height) || 0,
      license: item.license?.slice(0, 120),
      publishedAt,
      publishedAtVerified: Boolean(publishedAt),
      engagementScore: Math.max(0, Number(item.engagementScore) || 0),
      sourceCredibility: 0.85,
      isCleanPhoto: true,
      isAiGenerated: false,
      isNewsThumbnail: false,
      isAdult: false,
      matchesSubject: true,
      relevanceConfidence: 0.9,
    })
  }

  const db = getPrisma()
  const job = await db.imageIngestionJob.create({
    data: {
      jobType: 'webhook_event',
      targetKey: body.sourceDomain ?? provider,
      status: 'RUNNING',
      priority: 100,
      attempts: 1,
      startedAt: new Date(),
    },
  })

  try {
    const stats = await ingestImageBatch(discovered, {
      sourceDomain: body.sourceDomain,
      probeMissingDimensions: true,
      maxProbes: 5,
    })

    await db.imageIngestionJob.update({
      where: { id: job.id },
      data: {
        status: 'COMPLETED',
        imagesDiscovered: stats.discovered,
        imagesIndexed: stats.indexed,
        duplicatesRejected: stats.duplicatesRejected,
        completedAt: new Date(),
      },
    })

    return NextResponse.json({ ok: true, jobId: job.id, stats })
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Webhook ingestion failed'
    await db.imageIngestionJob.update({
      where: { id: job.id },
      data: { status: 'FAILED', errorMessage: msg.slice(0, 400), completedAt: new Date() },
    })
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
