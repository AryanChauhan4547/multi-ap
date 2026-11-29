import { TRENDING_QUERIES } from './trending-queries.ts'
import { searchGoogleImagesUnlimited } from './google-images-pipeline.ts'
import { setCachedImages } from './image-cache.ts'

export async function prefetchAndStoreImages(): Promise<{ processed: number; cached: number; failed: number }> {
  let processed = 0, cached = 0, failed = 0
  const batchSize = 10

  for (let i = 0; i < TRENDING_QUERIES.length; i += batchSize) {
    const batch = TRENDING_QUERIES.slice(i, i + batchSize)
    await Promise.all(batch.map(async (query) => {
      processed++
      try {
        const images = await searchGoogleImagesUnlimited(query, new AbortController().signal, { limit: 50, useCache: false })
        if (images.length > 0) {
          await setCachedImages(query, images, 'prefetch')
          cached++
        }
      } catch {
        failed++
      }
    }))
    // Rate limit: small delay between batches
    await new Promise(r => setTimeout(r, 2000))
  }

  return { processed, cached, failed }
}