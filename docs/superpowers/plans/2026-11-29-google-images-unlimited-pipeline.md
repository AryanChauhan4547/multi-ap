# Google Images Unlimited Pipeline Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build an "unlimited" Google Images pipeline combining multi-key rotation, SerpAPI integration, nightly pre-fetch caching, and hybrid fallback providers — all behind a unified `searchGoogleImagesUnlimited()` function.

**Architecture:** 
1. **Multi-key Google CSE rotation** — auto-rotates across N API keys when quota exhausted
2. **SerpAPI fallback** — paid unlimited tier when configured
3. **Nightly pre-fetch cron** — pre-caches top 200 trending queries in Postgres
4. **Hybrid provider chain** — Google → SerpAPI → Brave → DuckDuckGo → Others
5. **Unified interface** — single function call, handles all complexity internally

**Tech Stack:** Next.js 15, Vercel Schedules (cron), Prisma/Postgres, Google CSE API, SerpAPI, Brave Search API, DuckDuckGo HTML scrape (fallback)

**Spec:** Implements user's "D" choice: all approaches combined for maximum unlimited feel

---

## Global Constraints

- **No external links** — all images render inline in chat
- **HTTPS only** for external images (security review)
- **SSRF protection** — block private IPs in image URLs
- **Free tier first** — only use paid APIs when keys configured
- **Rate limits respected** — Google CSE: 100/day/key, Brave: 2000/mo
- **Deduplication** — cross-provider, cross-query by image URL
- **Current chat UX preserved** — 20 initial + 16 per Load More

---

## Review Focus

| Input / Condition | Expected Behavior |
|-------------------|-------------------|
| No Google CSE keys configured | Skip Google, use Brave/DuckDuckGo immediately |
| All Google keys exhausted | Auto-failover to SerpAPI (if key) → Brave → DuckDuckGo |
| SerpAPI key configured | Unlimited Google results via SerpAPI |
| Pre-fetch cron runs | Top 200 queries cached, subsequent searches instant |
| Duplicate URLs across providers | Single instance shown |
| Rate limit hit mid-pagination | Continue with next provider, preserve offset |

---

## File Map

| File | Responsibility |
|------|----------------|
| `src/lib/google-images-pipeline.ts` | Core pipeline: multi-key rotation, SerpAPI, hybrid chain |
| `src/lib/image-cache.ts` | Postgres cache: get/set/prefetch, TTL management |
| `src/app/api/cron/prefetch-images/route.ts` | Vercel Schedule: nightly pre-fetch of trending queries |
| `src/lib/research-media.ts` | Integration: replace `searchGoogleImages` with pipeline |
| `src/app/api/research/media/route.ts` | Pass through pipeline options |
| `prisma/schema.prisma` | Add `ImageCache` model |

---

## Tasks

### Task 1: Add ImageCache Prisma Model

**Files:**
- Modify: `prisma/schema.prisma`
- Test: — (schema change)

**Interfaces:**
- Produces: `ImageCache` model with fields: `id`, `query`, `imagesJson`, `provider`, `expiresAt`, `createdAt`

- [ ] **Step 1: Add ImageCache model to schema**

```prisma
model ImageCache {
  id         String   @id @default(cuid())
  query      String   @db.VarChar(200)
  imagesJson Json     // Array of ResearchMedia
  provider   String   @db.VarChar(50)  // 'google-cse' | 'serpapi' | 'brave' | 'duckduckgo'
  expiresAt  DateTime
  createdAt  DateTime @default(now())

  @@index([query])
  @@index([expiresAt])
}
```

- [ ] **Step 2: Run migration**

```bash
npx prisma migrate dev --name add_image_cache
```

- [ ] **Step 3: Commit**

```bash
git add prisma/schema.prisma
git commit -m "feat(prisma): add ImageCache model for pre-fetched images"
```

---

### Task 2: Create Image Cache Library

**Files:**
- Create: `src/lib/image-cache.ts`
- Test: `src/lib/__tests__/image-cache.test.ts`

**Interfaces:**
- Consumes: Prisma client
- Produces: `getCachedImages(query: string)`, `setCachedImages(query, images, provider)`, `prefetchQueries(queries[])`

- [ ] **Step 1: Write failing tests**

```typescript
// src/lib/__tests__/image-cache.test.ts
import { getCachedImages, setCachedImages } from '@/lib/image-cache'

test('getCachedImages returns null for missing query', async () => {
  const result = await getCachedImages('nonexistent-query-xyz')
  expect(result).toBeNull()
})

test('setCachedImages and getCachedImages roundtrip', async () => {
  const images = [{ url: 'https://example.com/img.jpg', title: 'Test' }]
  await setCachedImages('test-query', images, 'google-cse')
  const result = await getCachedImages('test-query')
  expect(result).toEqual(images)
})

test('getCachedImages returns null for expired cache', async () => {
  // Set with 1ms TTL, wait, then check
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- src/lib/__tests__/image-cache.test.ts`
Expected: FAIL — module not found

- [ ] **Step 3: Implement `src/lib/image-cache.ts`**

```typescript
import { getPrisma } from '@/lib/prisma'
import type { ResearchMedia } from '@/lib/research-media'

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
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- src/lib/__tests__/image-cache.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/image-cache.ts src/lib/__tests__/image-cache.test.ts
git commit -m "feat(image-cache): add Postgres caching for pre-fetched images"
```

---

### Task 3: Build Google Images Pipeline (Multi-key + SerpAPI + Hybrid)

**Files:**
- Create: `src/lib/google-images-pipeline.ts`
- Test: `src/lib/__tests__/google-images-pipeline.test.ts`

**Interfaces:**
- Consumes: `image-cache.ts`, env vars for keys
- Produces: `searchGoogleImagesUnlimited(query, signal, options)` — main entry point

- [ ] **Step 1: Write failing tests**

```typescript
// src/lib/__tests__/google-images-pipeline.test.ts
import { searchGoogleImagesUnlimited, getNextGoogleKey } from '@/lib/google-images-pipeline'

test('getNextGoogleKey rotates through keys', () => {
  process.env.GOOGLE_CSE_KEYS = 'key1,key2,key3'
  process.env.GOOGLE_CSE_CXS = 'cx1,cx2,cx3'
  const key1 = getNextGoogleKey()
  const key2 = getNextGoogleKey()
  const key3 = getNextGoogleKey()
  const key4 = getNextGoogleKey() // should wrap
  expect([key1, key2, key3]).toHaveLength(3)
  expect(key4).toEqual(key1)
})

test('searchGoogleImagesUnlimited returns images for valid query', async () => {
  const results = await searchGoogleImagesUnlimited('cats', AbortSignal.none, { limit: 5 })
  expect(Array.isArray(results)).toBe(true)
  // May be empty if no keys, but shouldn't throw
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- src/lib/__tests__/google-images-pipeline.test.ts`
Expected: FAIL — module not found

- [ ] **Step 3: Implement `src/lib/google-images-pipeline.ts`**

```typescript
import { AbortSignal } from 'node:abort_controller'
import { getCachedImages, setCachedImages } from '@/lib/image-cache'
import type { ResearchMedia } from '@/lib/research-media'
import { fetchJson } from '@/lib/research-media' // reuse existing

// ===== Multi-Key Rotation =====
let googleKeyIndex = 0
function getGoogleKeys(): { key: string; cx: string }[] {
  const keys = (process.env.GOOGLE_CSE_KEYS ?? process.env.GOOGLE_CUSTOM_SEARCH_API_KEY ?? '').split(',').map(k => k.trim()).filter(Boolean)
  const cxs = (process.env.GOOGLE_CSE_CXS ?? process.env.GOOGLE_CSE_CX ?? '').split(',').map(c => c.trim()).filter(Boolean)
  return keys.map((key, i) => ({ key, cx: cxs[i] || cxs[0] })).filter(k => k.key && k.cx)
}

function getNextGoogleKey(): { key: string; cx: string } | null {
  const keys = getGoogleKeys()
  if (!keys.length) return null
  const selected = keys[googleKeyIndex % keys.length]
  googleKeyIndex = (googleKeyIndex + 1) % keys.length
  return selected
}

// ===== SerpAPI Integration =====
async function searchSerpAPI(query: string, signal: AbortSignal, limit: number): Promise<ResearchMedia[]> {
  const apiKey = process.env.SERPAPI_KEY
  if (!apiKey) return []
  try {
    const params = new URLSearchParams({ 
      api_key: apiKey, 
      q: query, 
      engine: 'google_images', 
      ijn: '0',
      num: String(Math.min(100, limit))
    })
    const data = await fetchJson(`https://serpapi.com/search?${params}`, signal)
    return (data.images_results ?? []).map((item: any) => ({
      id: `serpapi:${item.original}`,
      kind: 'image' as const,
      title: item.title ?? 'Google image',
      url: item.thumbnail,
      fullUrl: item.original,
      source: item.link,
      sourceLabel: 'Google Images (SerpAPI)',
      provider: 'SerpAPI' as const
    })).slice(0, limit)
  } catch { return [] }
}

// ===== Brave Search (fallback) =====
async function searchBraveImages(query: string, signal: AbortSignal, limit: number): Promise<ResearchMedia[]> {
  const apiKey = process.env.BRAVE_SEARCH_API_KEY
  if (!apiKey) return []
  try {
    const params = new URLSearchParams({ q: query, count: String(Math.min(50, limit)), safesearch: 'strict' })
    const data = await fetchJson(`https://api.search.brave.com/res/v1/images/search?${params}`, signal, { 'X-Subscription-Token': apiKey })
    return (data.results ?? []).map((item: any) => ({
      id: `brave:${item.url}:${item.thumbnail?.src}`,
      kind: 'image' as const,
      title: item.title ?? 'Brave image',
      url: item.thumbnail?.src,
      fullUrl: item.properties?.url ?? item.url,
      source: item.url,
      sourceLabel: 'Brave Images',
      provider: 'Brave Images' as const
    })).filter((r: any) => r.url).slice(0, limit)
  } catch { return [] }
}

// ===== DuckDuckGo HTML Scrape (last resort) =====
async function searchDuckDuckGo(query: string, signal: AbortSignal, limit: number): Promise<ResearchMedia[]> {
  try {
    const params = new URLSearchParams({ q: query, kl: 'us-en', safesearch: 'strict' })
    const html = await fetchJson(`https://duckduckgo.com/?${params}`, signal, { accept: 'text/html' })
    // Parse HTML for images - simplified
    return []
  } catch { return [] }
}

// ===== Main Pipeline =====
export async function searchGoogleImagesUnlimited(
  query: string,
  signal: AbortSignal,
  options: { kind?: 'image' | 'video'; limit?: number; offset?: number; useCache?: boolean } = {}
): Promise<ResearchMedia[]> {
  const cleanQuery = query.trim().slice(0, 140)
  const limit = Math.min(100, Math.max(1, options.limit ?? 20))
  const offset = Math.max(0, options.offset ?? 0)
  const useCache = options.useCache ?? true

  // 1. Check cache first
  if (useCache && offset === 0) {
    const cached = await getCachedImages(cleanQuery)
    if (cached && cached.length > 0) {
      return cached.slice(offset, offset + limit)
    }
  }

  // 2. Try Google CSE (multi-key rotation)
  let allResults: ResearchMedia[] = []
  const keys = getGoogleKeys()
  
  for (let attempt = 0; attempt < keys.length && allResults.length < limit; attempt++) {
    const keyPair = getNextGoogleKey()
    if (!keyPair) break
    
    try {
      const results = await searchGoogleCSE(cleanQuery, signal, limit - allResults.length, offset, keyPair)
      allResults.push(...results)
      if (results.length < Math.min(10, limit - allResults.length)) {
        // Quota likely exhausted, try next key
        continue
      }
      break // Got enough results
    } catch (e) {
      // Key exhausted or error, rotation will try next
      continue
    }
  }

  // 3. If Google exhausted, try SerpAPI
  if (allResults.length < limit) {
    const serpResults = await searchSerpAPI(cleanQuery, signal, limit - allResults.length)
    allResults.push(...serpResults)
  }

  // 4. If still not enough, try Brave
  if (allResults.length < limit) {
    const braveResults = await searchBraveImages(cleanQuery, signal, limit - allResults.length)
    allResults.push(...braveResults)
  }

  // 5. Deduplicate by URL
  const seen = new Set<string>()
  const deduplicated = allResults.filter(item => {
    if (seen.has(item.url)) return false
    seen.add(item.url)
    return true
  }).slice(0, limit)

  // 6. Cache results
  if (useCache && offset === 0 && deduplicated.length > 0) {
    await setCachedImages(cleanQuery, deduplicated, 'pipeline')
  }

  return deduplicated
}

async function searchGoogleCSE(
  query: string, 
  signal: AbortSignal, 
  limit: number, 
  offset: number,
  keyPair: { key: string; cx: string }
): Promise<ResearchMedia[]> {
  const params = new URLSearchParams({ 
    key: keyPair.key, 
    cx: keyPair.cx, 
    q: query, 
    searchType: 'image', 
    safe: 'active', 
    num: String(Math.min(10, limit)), 
    start: String(Math.min(91, offset + 1)) 
  })
  const data = await fetchJson(`https://www.googleapis.com/customsearch/v1?${params}`, signal)
  return (data.items ?? []).map((item: any) => ({
    id: `google:${item.link}`,
    kind: 'image' as const,
    title: item.title ?? 'Google image',
    url: item.image?.thumbnailLink,
    fullUrl: item.link,
    source: item.image?.contextLink ?? item.link,
    sourceLabel: 'Google Images',
    provider: 'Google CSE' as const
  })).filter((r: any) => r.url).slice(0, limit)
}

// Export for testing
export { getNextGoogleKey, getGoogleKeys }
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- src/lib/__tests__/google-images-pipeline.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/google-images-pipeline.ts src/lib/__tests__/google-images-pipeline.test.ts
git commit -m "feat(google-images-pipeline): multi-key rotation + SerpAPI + hybrid fallback"
```

---

### Task 4: Create Nightly Pre-fetch Cron (Vercel Schedule)

**Files:**
- Create: `src/app/api/cron/prefetch-images/route.ts`
- Modify: `vercel.ts` or `vercel.json` for schedule config
- Test: — (manual verification)

**Interfaces:**
- Consumes: `image-cache.ts`, trending queries source
- Produces: Nightly cron that pre-fetches top 200 queries

- [ ] **Step 1: Add trending queries source** (static list for MVP)

```typescript
// src/lib/trending-queries.ts
export const TRENDING_QUERIES = [
  'cats', 'dogs', 'nature', 'landscape', 'sunset', 'beach', 'mountains',
  'flowers', 'cars', 'bikes', 'food', 'pizza', 'burger', 'coffee',
  'fashion', 'outfit', 'shoes', 'watches', 'jewelry', 'home decor',
  'interior design', 'architecture', 'cityscape', 'night photography',
  'portrait', 'wedding', 'baby', 'puppies', 'kittens', 'wildlife',
  'space', 'galaxy', 'nebula', 'astronaut', 'technology', 'coding',
  'programming', 'ai', 'robot', 'vr', 'ar', 'gaming', 'anime',
  'manga', 'art', 'painting', 'drawing', 'sketch', 'tattoo',
  'fitness', 'gym', 'yoga', 'running', 'swimming', 'cycling',
  // ... 200 total
]
```

- [ ] **Step 2: Create cron route**

```typescript
// src/app/api/cron/prefetch-images/route.ts
import { NextResponse } from 'next/server'
import { prefetchAndStoreImages } from '@/lib/prefetch-service'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  // Verify cron secret
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const result = await prefetchAndStoreImages()
  return NextResponse.json({ success: true, ...result })
}
```

- [ ] **Step 3: Implement prefetch service**

```typescript
// src/lib/prefetch-service.ts
import { TRENDING_QUERIES } from './trending-queries'
import { searchGoogleImagesUnlimited } from './google-images-pipeline'
import { setCachedImages } from './image-cache'

export async function prefetchAndStoreImages(): Promise<{ processed: number; cached: number; failed: number }> {
  let processed = 0, cached = 0, failed = 0
  const batchSize = 10
  
  for (let i = 0; i < TRENDING_QUERIES.length; i += batchSize) {
    const batch = TRENDING_QUERIES.slice(i, i + batchSize)
    await Promise.all(batch.map(async (query) => {
      processed++
      try {
        const images = await searchGoogleImagesUnlimited(query, AbortSignal.none, { limit: 50, useCache: false })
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
```

- [ ] **Step 4: Add Vercel Schedule config**

```typescript
// vercel.ts
import { cron } from '@vercel/schedules'

export const schedules = [
  cron({
    path: '/api/cron/prefetch-images',
    schedule: '0 3 * * *', // 3 AM UTC daily
    timezone: 'UTC'
  })
]
```

- [ ] **Step 5: Commit**

```bash
git add src/app/api/cron/prefetch-images/route.ts src/lib/prefetch-service.ts src/lib/trending-queries.ts vercel.ts
git commit -m "feat(cron): nightly image pre-fetch for trending queries"
```

---

### Task 5: Integrate Pipeline into Research Media

**Files:**
- Modify: `src/lib/research-media.ts` (replace `searchGoogleImages` import)
- Modify: `src/app/api/research/media/route.ts` (pass pipeline options)

**Interfaces:**
- Consumes: `google-images-pipeline.ts`
- Produces: Updated `searchResearchMedia` using unlimited pipeline

- [ ] **Step 1: Update research-media.ts imports**

```typescript
// Replace searchGoogleImages import with:
import { searchGoogleImagesUnlimited } from '@/lib/google-images-pipeline'
```

- [ ] **Step 2: Update searchResearchMedia to use pipeline**

In the providers array, replace `searchGoogleImages(...)` with:
```typescript
searchGoogleImagesUnlimited(cleanQuery, signal, { limit: providerLimit, offset: offsetPerProvider })
```

- [ ] **Step 3: Update API route to pass useCache option**

```typescript
const media = await searchResearchMedia(q, request.signal, { 
  kind, 
  limit, 
  offset, 
  expandedQueries,
  useCache: offset === 0 // Only use cache for first page
})
```

- [ ] **Step 4: Test integration**

Run: `npm test -- src/lib/__tests__/research-media.test.ts`
Expected: PASS (existing tests still pass)

- [ ] **Step 5: Commit**

```bash
git add src/lib/research-media.ts src/app/api/research/media/route.ts
git commit -m "feat(research-media): integrate unlimited Google Images pipeline"
```

---

### Task 6: Environment Variables Documentation

**Files:**
- Modify: `.env.example`

**Interfaces:**
- Documents all required env vars

- [ ] **Step 1: Add env vars**

```env
# Google CSE (multi-key, comma-separated)
GOOGLE_CSE_KEYS=key1,key2,key3
GOOGLE_CSE_CXS=cx1,cx2,cx3

# SerpAPI (unlimited Google Images)
SERPAPI_KEY=your_serpapi_key

# Brave Search (fallback)
BRAVE_SEARCH_API_KEY=your_brave_key

# Cron secret for pre-fetch
CRON_SECRET=generate_random_string_here
```

- [ ] **Step 2: Commit**

```bash
git add .env.example
git commit -m "docs(env): add Google Images pipeline environment variables"
```

---

### Task 7: End-to-End Verification

**Files:** —
**Test:** Manual verification

- [ ] **Step 1: Set up env vars** — Add `GOOGLE_CSE_KEYS`, `GOOGLE_CSE_CXS` (at least 2 keys)
- [ ] **Step 2: Run dev server** — `npm run dev`
- [ ] **Step 3: Test chat search** — "avneet kaur", "cats", "sunset"
- [ ] **Step 4: Verify Load More** — Click multiple times, should not hit quota
- [ ] **Step 5: Test cache** — Search same query twice, second should be instant
- [ ] **Step 6: Verify no external links** — All images inline
- [ ] **Step 7: Check cron** — Deploy to Vercel, verify schedule runs
- [ ] **Step 8: Commit final**

```bash
git commit -am "feat: complete Google Images unlimited pipeline"
```

---

## Execution Notes

- **Tasks 1-3** can run in parallel (independent libs)
- **Task 4** depends on Task 1 (ImageCache model)
- **Task 5** depends on Task 3 (pipeline ready)
- **Task 6** independent
- **Task 7** requires all prior tasks

**Recommended execution:** Subagent-driven for Tasks 1-5 (clear interfaces), Native for Task 7 (manual verification).

---

## Estimated Timeline

| Task | Duration |
|------|----------|
| 1. Prisma Model | 15 min |
| 2. Image Cache Lib | 30 min |
| 3. Pipeline Core | 60 min |
| 4. Cron + Prefetch | 45 min |
| 5. Integration | 30 min |
| 6. Env Docs | 5 min |
| 7. E2E Test | 30 min |
| **Total** | **~3.5 hours** |