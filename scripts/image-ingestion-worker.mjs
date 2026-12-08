#!/usr/bin/env node
/**
 * MAU Image Search — Persistent Background Ingestion & Source Audit Worker
 *
 * Modes:
 *   --once-daily      Run one full daily refresh (source audit + ingestion + creators + trending) and exit
 *   --once-ingest     Run one continuous ingestion + retry cycle and exit
 *   --once-creator    Sync monitored creators (e.g. Avneet Kaur) and exit
 *   --daemon          Run continuously on a priority-based schedule:
 *                       - Monitored creators: every 15 min
 *                       - High-priority sources & retry queue: every 30 min
 *                       - Full source-health audit & daily refresh: every 24 hours
 */
import {
  backfillMissingDimensions,
  retryFailedJobs,
  runContinuousIngestionCycle,
  runDailyRefreshJob,
  syncMonitoredCreator,
} from '../src/lib/image-engine/ingestion-worker.ts'
import { auditImageSources, syncSourceRegistryToDb } from '../src/lib/image-engine/source-registry.ts'
import { getPrisma } from '../src/lib/prisma.ts'

const args = new Set(process.argv.slice(2))

async function main() {
  if (args.has('--once-daily')) {
    console.log('[MAU Worker] Running full daily refresh (audit + ingestion + dimension backfill + creators + trending)...')
    const res = await runDailyRefreshJob()
    console.log(JSON.stringify(res, null, 2))
    process.exit(0)
  }

  if (args.has('--once-audit')) {
    console.log('[MAU Worker] Auditing configured image sources...')
    const res = await auditImageSources()
    console.log(JSON.stringify(res, null, 2))
    process.exit(0)
  }

  if (args.has('--once-ingest')) {
    console.log('[MAU Worker] Running continuous ingestion cycle + dimension backfill + failed job retries...')
    const ingest = await runContinuousIngestionCycle({ probeMissingDimensions: true })
    const backfill = await backfillMissingDimensions(60)
    const retries = await retryFailedJobs()
    console.log(JSON.stringify({ ingest, backfill, retries }, null, 2))
    process.exit(0)
  }

  if (args.has('--once-creator')) {
    const slugIdx = process.argv.indexOf('--slug')
    const slug = slugIdx > -1 && process.argv[slugIdx + 1] ? process.argv[slugIdx + 1] : 'avneet-kaur'
    console.log(`[MAU Worker] Syncing monitored creator: ${slug}...`)
    const res = await syncMonitoredCreator(slug)
    console.log(JSON.stringify(res, null, 2))
    process.exit(0)
  }

  // Default: persistent daemon mode
  console.log('[MAU Worker] Starting persistent priority-based image ingestion daemon...')
  await syncSourceRegistryToDb()

  // Initial bootstrap run
  await runDailyRefreshJob().catch((err) => console.error('[MAU Worker] Initial daily refresh error:', err))

  const CREATOR_INTERVAL_MS = 15 * 60 * 1000 // 15 min
  const INGEST_INTERVAL_MS = 30 * 60 * 1000 // 30 min
  const DAILY_INTERVAL_MS = 24 * 60 * 60 * 1000 // 24 hours

  let busy = false
  const runGuarded = async (label, fn) => {
    if (busy) return
    busy = true
    try {
      const started = Date.now()
      const res = await fn()
      console.log(`[MAU Worker] ${label} completed in ${Date.now() - started}ms`, JSON.stringify(res))
    } catch (err) {
      console.error(`[MAU Worker] ${label} failed:`, err)
    } finally {
      busy = false
    }
  }

  setInterval(() => {
    void runGuarded('creator_watch', async () => {
      const creators = await getPrisma().monitoredCreator.findMany({ where: { isActive: true } })
      const results = []
      for (const c of creators) {
        results.push(await syncMonitoredCreator(c.slug))
      }
      return results
    })
  }, CREATOR_INTERVAL_MS)

  setInterval(() => {
    void runGuarded('continuous_ingest', async () => {
      const ingest = await runContinuousIngestionCycle()
      const retries = await retryFailedJobs()
      return { ingest, retries }
    })
  }, INGEST_INTERVAL_MS)

  setInterval(() => {
    void runGuarded('daily_refresh', () => runDailyRefreshJob())
  }, DAILY_INTERVAL_MS)
}

main().catch((err) => {
  console.error('[MAU Worker] Fatal error:', err)
  process.exit(1)
})
