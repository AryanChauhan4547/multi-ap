import { getPrisma } from './prisma.ts'
import type { ResearchMedia } from './research-media.ts'

const CACHE_TTL_HOURS = 24

export async function getCachedImages(query: string): Promise<ResearchMedia[] | null> {
  const cleanQuery = query.trim().toLowerCase().slice(0, 140)
  const cached = await getPrisma().imageCache.findFirst({
    where: { query: cleanQuery, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' }
  })
  if (!cached) return null
  return cached.imagesJson as ResearchMedia[]
}

export async function setCachedImages(
  query: string,
  images: ResearchMedia[],
  provider: string
): Promise<void> {
  const cleanQuery = query.trim().toLowerCase().slice(0, 140)
  await getPrisma().imageCache.upsert({
    where: { query: cleanQuery },
    create: {
      query: cleanQuery,
      imagesJson: images,
      provider,
      expiresAt: new Date(Date.now() + CACHE_TTL_HOURS * 3600 * 1000)
    },
    update: {
      imagesJson: images,
      provider,
      expiresAt: new Date(Date.now() + CACHE_TTL_HOURS * 3600 * 1000)
    }
  })
}

export async function prefetchQueries(queries: string[], provider: string = 'google-cse'): Promise<void> {
  // Batch insert for pre-fetch
  const data = queries.map(q => ({
    query: q.trim().toLowerCase().slice(0, 140),
    imagesJson: [],
    provider,
    expiresAt: new Date(Date.now() + CACHE_TTL_HOURS * 3600 * 1000)
  }))
  await getPrisma().imageCache.createMany({ data, skipDuplicates: true })
}