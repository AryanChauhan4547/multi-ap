import fs from 'node:fs'
import path from 'node:path'
import { getPrisma } from '../prisma.ts'
import { getVerifiedActiveDomains } from './active-domains-pool.ts'
import {
  DEFAULT_VERIFICATION_THRESHOLDS,
  persistDomainVerificationResult,
  verifyImageDomain,
  type VerificationThresholds,
} from './domain-verifier.ts'

const ACTIVE_CSV_FILE = path.join(process.cwd(), 'data', 'source-audit', 'active-sources.csv')

// Additional curated open-access photography, museum, university, science & design domains
const SEED_PUBLIC_COLLECTION_DOMAINS: Array<{ domain: string; source: string; priority: number }> = [
  { domain: 'commons.wikimedia.org', source: 'wikimedia', priority: 95 },
  { domain: 'images.nasa.gov', source: 'nasa', priority: 95 },
  { domain: 'esahubble.org', source: 'esa', priority: 92 },
  { domain: 'webbtelescope.org', source: 'nasa_webb', priority: 92 },
  { domain: 'metmuseum.org', source: 'museum', priority: 90 },
  { domain: 'nga.gov', source: 'museum', priority: 90 },
  { domain: 'clevelandart.org', source: 'museum', priority: 90 },
  { domain: 'artic.edu', source: 'museum', priority: 90 },
  { domain: 'si.edu', source: 'museum', priority: 90 },
  { domain: 'loc.gov', source: 'gov_archive', priority: 90 },
  { domain: 'archives.gov', source: 'gov_archive', priority: 88 },
  { domain: 'digitalcollections.nypl.org', source: 'library', priority: 88 },
  { domain: 'unsplash.com', source: 'photography', priority: 90 },
  { domain: 'pexels.com', source: 'photography', priority: 90 },
  { domain: 'pixabay.com', source: 'photography', priority: 90 },
  { domain: 'stocksnap.io', source: 'photography', priority: 85 },
  { domain: 'kaboompics.com', source: 'photography', priority: 85 },
  { domain: 'picjumbo.com', source: 'photography', priority: 85 },
  { domain: 'burst.shopify.com', source: 'photography', priority: 85 },
  { domain: 'foodiesfeed.com', source: 'photography', priority: 85 },
  { domain: 'archdaily.com', source: 'architecture', priority: 85 },
  { domain: 'dezeen.com', source: 'architecture', priority: 85 },
  { domain: 'designboom.com', source: 'design', priority: 85 },
  { domain: 'motortrend.com', source: 'automotive', priority: 82 },
  { domain: 'caranddriver.com', source: 'automotive', priority: 82 },
  { domain: 'space.com', source: 'science', priority: 82 },
  { domain: 'esa.int', source: 'science', priority: 85 },
]

export interface DomainDiscoveryMetrics {
  targetVerifiedDomains: number
  totalDiscoveredDomains: number
  totalVerifiedDomains: number
  activeLowVolumeDomains: number
  totalRejectedDomains: number
  awaitingVerification: number
  remainingTo30k: number
}

/**
 * Seeds `source_discovery_queue` from:
 * 1. Curated public collections,
 * 2. Newly discovered domains in `indexed_images`,
 * 3. Candidate domains from `data/source-audit/active-sources.csv` (or `.txt`),
 * up to `maxSeed` new entries per call.
 */
export async function seedDiscoveryQueue(maxSeed = 2000): Promise<{ queued: number }> {
  const db = getPrisma()
  const candidates: Array<{ domain: string; discoverySource: string; priority: number }> = []
  const seen = new Set<string>()

  const add = (raw: string, discoverySource: string, priority: number) => {
    const clean = raw.trim().toLowerCase().replace(/^www\./, '')
    if (!clean || !clean.includes('.') || seen.has(clean)) return
    seen.add(clean)
    candidates.push({ domain: clean, discoverySource, priority })
  }

  for (const c of SEED_PUBLIC_COLLECTION_DOMAINS) {
    add(c.domain, c.source, c.priority)
  }

  // Expand from already indexed images (Wikimedia / Openverse / Flickr / Bing)
  const indexedDomains = await db.indexedImage.findMany({
    distinct: ['domain'],
    select: { domain: true },
    take: 500,
  })
  for (const row of indexedDomains) {
    add(row.domain, 'indexed_expansion', 80)
  }

  // Pull from active-sources.csv (ordered by imageCount) or active-sources.txt
  if (fs.existsSync(ACTIVE_CSV_FILE)) {
    const lines = fs.readFileSync(ACTIVE_CSV_FILE, 'utf8').split(/\r?\n/).slice(1)
    for (const line of lines) {
      if (!line) continue
      const c1 = line.indexOf(',')
      const c2 = line.indexOf(',', c1 + 1)
      const domain = c1 > 0 ? line.slice(0, c1) : line
      const imgCount = c2 > c1 ? Number(line.slice(c1 + 1, c2)) || 1 : 1
      const priority = Math.min(89, 50 + Math.floor(Math.log2(Math.max(1, imgCount)) * 4))
      add(domain, 'tranco_active_candidate', priority)
      if (candidates.length >= maxSeed) break
    }
  } else {
    for (const d of getVerifiedActiveDomains().slice(0, maxSeed)) {
      add(d, 'tranco_active_candidate', 60)
    }
  }

  if (candidates.length === 0) return { queued: 0 }

  // Insert only domains not already in domain_audit_results or source_discovery_queue
  const existingAudited = new Set(
    (
      await db.domainAuditResult.findMany({
        where: { domain: { in: candidates.map((c) => c.domain) } },
        select: { domain: true },
      })
    ).map((r) => r.domain),
  )

  const toCreate = candidates.filter((c) => !existingAudited.has(c.domain))
  if (toCreate.length === 0) return { queued: 0 }

  const res = await db.sourceDiscoveryQueue.createMany({
    data: toCreate.map((c) => ({
      domain: c.domain,
      discoverySource: c.discoverySource,
      priority: c.priority,
      status: 'QUEUED',
      nextAttemptAt: new Date(),
    })),
    skipDuplicates: true,
  })

  return { queued: res.count }
}

/**
 * Processes a batch of queued domains through genuine image verification
 * (DNS -> SSRF -> robots -> HTTPS -> binary image signature + >=300x200 + >=10KB).
 */
export async function runDomainVerificationBatch(options?: {
  batchSize?: number
  concurrency?: number
  thresholds?: VerificationThresholds
}): Promise<{
  processed: number
  verified: number
  lowVolume: number
  rejected: number
}> {
  const db = getPrisma()
  const batchSize = Math.max(1, Math.min(100, options?.batchSize ?? 25))
  const concurrency = Math.max(1, Math.min(12, options?.concurrency ?? 6))
  const thresholds = options?.thresholds ?? DEFAULT_VERIFICATION_THRESHOLDS

  let queued = await db.sourceDiscoveryQueue.findMany({
    where: {
      status: 'QUEUED',
      OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: new Date() } }],
    },
    orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
    take: batchSize,
  })

  if (queued.length === 0) {
    await seedDiscoveryQueue(1500)
    queued = await db.sourceDiscoveryQueue.findMany({
      where: { status: 'QUEUED' },
      orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
      take: batchSize,
    })
  }

  let verified = 0
  let lowVolume = 0
  let rejected = 0
  let cursor = 0

  async function worker() {
    while (true) {
      const idx = cursor++
      if (idx >= queued.length) return
      const item = queued[idx]

      await db.sourceDiscoveryQueue.update({
        where: { id: item.id },
        data: { status: 'PROCESSING', attempts: { increment: 1 } },
      })

      const result = await verifyImageDomain(item.domain, thresholds)
      await persistDomainVerificationResult(result, item.discoverySource)

      if (result.status === 'ACTIVE_VERIFIED') verified++
      else if (result.status === 'ACTIVE_LOW_VOLUME') lowVolume++
      else rejected++
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, queued.length) }, () => worker()))

  return {
    processed: queued.length,
    verified,
    lowVolume,
    rejected,
  }
}

export async function getDomainDiscoveryMetrics(): Promise<DomainDiscoveryMetrics> {
  const db = getPrisma()
  const [totalAudited, verifiedCount, lowVolCount, queuedCount] = await Promise.all([
    db.domainAuditResult.count(),
    db.domainAuditResult.count({ where: { status: { in: ['ACTIVE_VERIFIED', 'ACTIVE'] } } }),
    db.domainAuditResult.count({ where: { status: 'ACTIVE_LOW_VOLUME' } }),
    db.sourceDiscoveryQueue.count({ where: { status: 'QUEUED' } }),
  ])

  const totalRejectedDomains = Math.max(0, totalAudited - verifiedCount - lowVolCount)
  return {
    targetVerifiedDomains: 30_000,
    totalDiscoveredDomains: totalAudited + queuedCount,
    totalVerifiedDomains: verifiedCount,
    activeLowVolumeDomains: lowVolCount,
    totalRejectedDomains,
    awaitingVerification: queuedCount,
    remainingTo30k: Math.max(0, 30_000 - verifiedCount),
  }
}
