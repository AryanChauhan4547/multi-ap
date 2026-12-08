import { getPrisma } from './prisma.ts'
import type { ResearchMedia } from './research-media.ts'
import type { Prisma } from '@/generated/prisma/client'

const CACHE_TTL_HOURS = 24
const RESEARCH_MEDIA_PROVIDERS = new Set<ResearchMedia['provider']>([
  'Openverse',
  'Wikimedia Commons',
  'NASA',
  'The Met',
  'Art Institute of Chicago',
  'Brave Images',
  'Google Images',
])

function isResearchMedia(value: unknown): value is ResearchMedia {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false

  const media = value as Partial<ResearchMedia>
  return typeof media.id === 'string'
    && (media.kind === 'image' || media.kind === 'video')
    && typeof media.title === 'string'
    && typeof media.url === 'string'
    && typeof media.source === 'string'
    && typeof media.sourceLabel === 'string'
    && typeof media.provider === 'string'
    && RESEARCH_MEDIA_PROVIDERS.has(media.provider as ResearchMedia['provider'])
}

export async function getCachedImages(query: string): Promise<ResearchMedia[] | null> {
  const cleanQuery = query.trim().toLowerCase().slice(0, 140)
  const cached = await getPrisma().imageCache.findFirst({
    where: { query: cleanQuery, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' }
  })
  if (!cached) return null
  if (!Array.isArray(cached.imagesJson)) return null

  const images: ResearchMedia[] = []
  for (const image of cached.imagesJson) {
    if (!isResearchMedia(image)) return null
    images.push(image)
  }
  return images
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
      imagesJson: images as unknown as Prisma.InputJsonValue,
      provider,
      expiresAt: new Date(Date.now() + CACHE_TTL_HOURS * 3600 * 1000)
    },
    update: {
      imagesJson: images as unknown as Prisma.InputJsonValue,
      provider,
      expiresAt: new Date(Date.now() + CACHE_TTL_HOURS * 3600 * 1000)
    }
  })
}

export async function prefetchQueries(queries: string[], provider: string = 'google-cse'): Promise<void> {
  // Batch insert for pre-fetch
  const data = queries.map(q => ({
    query: q.trim().toLowerCase().slice(0, 140),
    imagesJson: [] as unknown as Prisma.InputJsonValue,
    provider,
    expiresAt: new Date(Date.now() + CACHE_TTL_HOURS * 3600 * 1000)
  }))
  await getPrisma().imageCache.createMany({ data, skipDuplicates: true })
}
