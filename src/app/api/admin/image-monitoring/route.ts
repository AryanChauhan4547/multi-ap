import { NextResponse } from 'next/server'
import { requireAdminDelegatedAccess, requireAdminDelegatedWriteAccess } from '@/lib/admin-guard'
import { getImageMonitoringDashboard } from '@/lib/image-engine/monitoring'
import { auditImageSources, syncSourceRegistryToDb } from '@/lib/image-engine/source-registry'
import { recheckTimedOutAuditBatch } from '@/lib/image-engine/audit-recheck'
import { runDomainVerificationBatch, seedDiscoveryQueue } from '@/lib/image-engine/domain-discovery'
import { getPrisma } from '@/lib/prisma'
import {
  addCustomMonitoredTopic,
  removeCustomMonitoredTopic,
  retryFailedJobs,
  runContinuousIngestionCycle,
  runDailyRefreshJob,
  syncMonitoredCreator,
} from '@/lib/image-engine/ingestion-worker'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const guard = await requireAdminDelegatedAccess(request, 'providers.read', 'admin-image-monitoring-read')
  if (!guard.ok) return guard.response

  const { searchParams } = new URL(request.url)
  if (searchParams.get('export') === 'verified') {
    const db = getPrisma()
    const verifiedRows = await db.domainAuditResult.findMany({
      where: { status: { in: ['ACTIVE_VERIFIED', 'ACTIVE'] } },
      orderBy: [{ qualifiedImageCount: 'desc' }, { domain: 'asc' }],
      select: { domain: true, qualifiedImageCount: true, sampleWidth: true, sampleHeight: true, lastVerifiedAt: true },
    })
    const body = verifiedRows.map((r) => r.domain).join('\n') + (verifiedRows.length > 0 ? '\n' : '')
    return new NextResponse(body, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Disposition': 'attachment; filename="verified-image-domains.txt"',
        'Cache-Control': 'no-store',
      },
    })
  }

  try {
    const payload = await getImageMonitoringDashboard()
    return NextResponse.json(payload, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load image monitoring metrics.'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const guard = await requireAdminDelegatedWriteAccess(request, 'providers.write', 'admin-image-monitoring-write')
  if (!guard.ok) return guard.response

  let body: { action?: string; domain?: string; creatorSlug?: string; topicName?: string }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 })
  }

  try {
    switch (body.action) {
      case 'run_audit': {
        const result = await auditImageSources({ onlyDomain: body.domain })
        return NextResponse.json({ ok: true, action: body.action, result })
      }
      case 'retry_source': {
        if (!body.domain) {
          return NextResponse.json({ error: 'domain is required for retry_source.' }, { status: 400 })
        }
        const audit = await auditImageSources({ onlyDomain: body.domain })
        const ingest = await runContinuousIngestionCycle({ onlyDomain: body.domain })
        return NextResponse.json({ ok: true, action: body.action, audit, ingest })
      }
      case 'retry_failed_jobs': {
        const result = await retryFailedJobs()
        return NextResponse.json({ ok: true, action: body.action, result })
      }
      case 'run_ingestion': {
        const result = await runContinuousIngestionCycle({ onlyDomain: body.domain })
        return NextResponse.json({ ok: true, action: body.action, result })
      }
      case 'run_daily_refresh': {
        const result = await runDailyRefreshJob()
        return NextResponse.json({ ok: true, action: body.action, result })
      }
      case 'sync_creator': {
        if (!body.creatorSlug) {
          return NextResponse.json({ error: 'creatorSlug is required for sync_creator.' }, { status: 400 })
        }
        const result = await syncMonitoredCreator(body.creatorSlug)
        return NextResponse.json({ ok: true, action: body.action, result })
      }
      case 'add_topic': {
        if (!body.topicName?.trim()) {
          return NextResponse.json({ error: 'topicName is required for add_topic.' }, { status: 400 })
        }
        const topic = await addCustomMonitoredTopic(body.topicName)
        return NextResponse.json({ ok: true, action: body.action, topic })
      }
      case 'remove_topic': {
        if (!body.creatorSlug) {
          return NextResponse.json({ error: 'creatorSlug is required for remove_topic.' }, { status: 400 })
        }
        await removeCustomMonitoredTopic(body.creatorSlug)
        return NextResponse.json({ ok: true, action: body.action })
      }
      case 'activate_curated_sources': {
        const synced = await syncSourceRegistryToDb()
        const ingest = await runContinuousIngestionCycle()
        return NextResponse.json({ ok: true, action: body.action, synced, ingest })
      }
      case 'retry_timed_out_batch': {
        const audit = await auditImageSources()
        const retried = await retryFailedJobs()
        const domainRecheck = await recheckTimedOutAuditBatch(40)
        return NextResponse.json({ ok: true, action: body.action, audit, retried, domainRecheck })
      }
      case 'verify_domains_batch': {
        const seeded = await seedDiscoveryQueue(1500)
        const verified = await runDomainVerificationBatch({ batchSize: 30, concurrency: 6 })
        return NextResponse.json({ ok: true, action: body.action, seeded, verified })
      }
      default:
        return NextResponse.json({ error: 'Unknown admin monitoring action.' }, { status: 400 })
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Action failed.'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
