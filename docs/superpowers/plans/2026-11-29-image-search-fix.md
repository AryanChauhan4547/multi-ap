# Image Search Fix Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix Image Search in OmniAI Studio by unifying on the server-side Google Images pipeline with enhanced relevance filtering, proper size verification (640×480 minimum), visual similarity deduplication, and server-side pagination to fill 50 eligible photos per gallery page.

**Architecture:** Replace the dual integration (client-side CSE element + server-side pipeline) with a single API route `/api/media/image-search` that uses `searchGoogleImagesUnlimited` with strict relevance filtering. The `ImageSearchGallery` component fetches from this API, handles pagination server-side, and verifies loaded image dimensions client-side.

**Tech Stack:** Next.js 16.4 App Router, TypeScript, React 19, Google Custom Search JSON API (multi-key rotation), SerpAPI fallback, Prisma caching (24h TTL), Vercel serverless functions.

**Spec:** Requirements from user request (results match subject, 640×480 minimum, deduplication across sources, 50 photos/page, verify Google limits, CAPTCHA handling).

## Global Constraints

- Node.js >=22.23.4 <23 || >=24.22.1 <25 || >=26.12.1
- Next.js 16.4.5 with App Router
- TypeScript 5.2.2 with strict mode
- Google CSE keys from `GOOGLE_CSE_KEYS` / `GOOGLE_CSE_CXS` env vars (comma-separated)
- SerpAPI key from `SERPAPI_KEY` env var (optional)
- Prisma client for Postgres caching
- All tests use `node:test` (not Jest)
- Lint: `eslint .` (Next.js config)
- Type check: `tsc --noEmit`

## Review Focus

| Input / Condition | Expected Behavior |
|-------------------|-------------------|
| Person search "Avneet Kaur" | Prioritize photos OF the person; reject photographer credits, group photos, news headlines |
| Place search "Eiffel Tower" | Return relevant landmark photos; reject unrelated tourist photos with person as subject |
| Images < 640×480 | Skip and continue searching; do not count toward 50 |
| Duplicate URLs with tracking params | Treat as same image; keep best accessible version |
| Visually identical images (different URLs) | Detect via 16×16 perceptual hash; keep one |
| Google returns CAPTCHA | Surface verification flow; preserve search state |
| Pagination request for page N | Fetch across Google pages until 50 eligible filled; return page with `hasNextPage` |
| New search query | Reset to page 1; clear all caches/state |

---

### Task 1: Enhance `image-gallery.ts` — Stricter Relevance Filters & Size Verification

**Files:**
- Modify: `src/lib/image-gallery.ts`
- Test: `tests/image-gallery.test.mjs`

**Interfaces:**
- Consumes: (existing exports)
- Produces: Enhanced `matchesGalleryTitle`, `isStandaloneGalleryPhoto`, `sameGalleryPhoto`, `meetsGalleryPhotoSize`, new `filterEligiblePhotos`, `computeVisualHash`

- [ ] **Step 1: Write failing tests for enhanced relevance filtering**

```javascript
// In tests/image-gallery.test.mjs - add these tests
test('rejects photographer credit captions', () => {
  assert.equal(matchesGalleryTitle('Photo by Avneet Kaur | Instagram', 'Avneet Kaur'), false)
  assert.equal(matchesGalleryTitle('Avneet Kaur photography by John Doe', 'Avneet Kaur'), false)
  assert.equal(matchesGalleryTitle('Image credit: Avneet Kaur', 'Avneet Kaur'), false)
})

test('rejects group photos and multi-person captions', () => {
  assert.equal(isStandaloneGalleryPhoto('Avneet Kaur with Shahid Kapoor', 'Avneet Kaur'), false)
  assert.equal(isStandaloneGalleryPhoto('Avneet Kaur and Alia Bhatt at event', 'Avneet Kaur'), false)
  assert.equal(isStandaloneGalleryPhoto('Avneet Kaur, Kriti Sanon, Sara Ali Khan', 'Avneet Kaur'), false)
})

test('rejects news and promotional captions', () => {
  assert.equal(matchesGalleryTitle('Avneet Kaur latest news today', 'Avneet Kaur'), false)
  assert.equal(matchesGalleryTitle('Avneet Kaur upcoming movie poster', 'Avneet Kaur'), false)
  assert.equal(matchesGalleryTitle('Avneet Kaur box office collection', 'Avneet Kaur'), false)
  assert.equal(matchesGalleryTitle('Avneet Kaur dating rumors', 'Avneet Kaur'), false)
  assert.equal(matchesGalleryTitle('Avneet Kaur interview', 'Avneet Kaur'), false)
  assert.equal(matchesGalleryTitle('Avneet Kaur fan art', 'Avneet Kaur'), false)
})

test('accepts legitimate photo captions', () => {
  assert.equal(matchesGalleryTitle('Avneet Kaur portrait', 'Avneet Kaur'), true)
  assert.equal(matchesGalleryTitle('Avneet Kaur photoshoot 2024', 'Avneet Kaur'), true)
  assert.equal(matchesGalleryTitle('Avneet Kaur in black dress', 'Avneet Kaur'), true)
  assert.equal(matchesGalleryTitle('Avneet Kaur at airport', 'Avneet Kaur'), true)
})

test('meetsGalleryPhotoSize requires 640x480 minimum', () => {
  assert.equal(meetsGalleryPhotoSize(640, 480), true)
  assert.equal(meetsGalleryPhotoSize(480, 640), true)
  assert.equal(meetsGalleryPhotoSize(639, 480), false)
  assert.equal(meetsGalleryPhotoSize(640, 479), false)
  assert.equal(meetsGalleryPhotoSize(1200, 350), false) // too narrow
  assert.equal(meetsGalleryPhotoSize(150, 113), false)  // thumbnail
})

test('sameGalleryPhoto detects visually identical images', () => {
  const sample = (v) => ({ aspect: 1, pixels: new Uint8ClampedArray(16*16*4).fill(v) })
  assert.equal(sameGalleryPhoto(sample(100), sample(103)), true)   // minor compression diff
  assert.equal(sameGalleryPhoto(sample(100), sample(150)), false)  // different image
  assert.equal(sameGalleryPhoto(sample(100), sample(100, 1.5)), false) // different aspect
})

test('filterEligiblePhotos filters and deduplicates correctly', () => {
  const photos = [
    { id: '1', title: 'Avneet Kaur portrait', url: 'https://a.com/1.jpg', width: 800, height: 600 },
    { id: '2', title: 'Photo by Avneet Kaur', url: 'https://a.com/2.jpg', width: 800, height: 600 }, // photographer
    { id: '3', title: 'Avneet Kaur with friend', url: 'https://a.com/3.jpg', width: 800, height: 600 }, // group
    { id: '4', title: 'Avneet Kaur', url: 'https://a.com/1.jpg?utm_source=x', width: 800, height: 600 }, // dup URL
    { id: '5', title: 'Small thumb', url: 'https://a.com/5.jpg', width: 150, height: 113 }, // too small
  ]
  const result = filterEligiblePhotos(photos, 'Avneet Kaur')
  assert.equal(result.length, 1)
  assert.equal(result[0].id, '1')
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --conditions=react-server --experimental-strip-types --test tests/image-gallery.test.mjs`
Expected: New tests FAIL (functions not implemented / behavior not matching)

- [ ] **Step 3: Implement enhanced functions in `src/lib/image-gallery.ts`**

Key changes:
- `matchesGalleryTitle`: Add photographer/uploader rejection patterns (`photo by`, `image by`, `credit`, `photographer`, `uploaded by`, `shot by`, `captured by`)
- `isStandaloneGalleryPhoto`: Strengthen group photo detection (`with`, `and`, `alongside`, `together`, `group`, `couple`)
- `meetsGalleryPhotoSize`: Keep as-is (640×480 min in either orientation)
- Add `filterEligiblePhotos(photos: ResearchMedia[], query: string): ResearchMedia[]` — applies title filter, size filter, URL dedup, visual similarity dedup
- Add `computeVisualHash(image: HTMLImageElement): ImageSample` — 16×16 perceptual hash for visual dedup
- Export new functions

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --conditions=react-server --experimental-strip-types --test tests/image-gallery.test.mjs`
Expected: All tests PASS

- [ ] **Step 5: Run lint and type check**

Run: `npm run lint && npx tsc --noEmit`
Expected: No errors

- [ ] **Step 6: Commit**

```bash
git add src/lib/image-gallery.ts tests/image-gallery.test.mjs
git commit -m "feat(image-gallery): enhance relevance filters, add visual dedup, strict 640x480 size check"
```

---

### Task 2: Create `/api/media/image-search` Route — Server-Side Search with Pagination

**Files:**
- Create: `src/app/api/media/image-search/route.ts`
- Test: `tests/api-image-search.test.mjs` (new file)

**Interfaces:**
- Consumes: `searchGoogleImagesUnlimited` from `google-images-pipeline.ts`, `filterEligiblePhotos` from `image-gallery.ts`
- Produces: `GET /api/media/image-search?q=<query>&page=<n>&sort=<sort>` → `{ photos: ResearchMedia[], page: number, hasNextPage: boolean, totalEligible: number, captchaRequired: boolean, captchaUrl?: string }`

- [ ] **Step 1: Write failing tests for API route**

```javascript
// In tests/api-image-search.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'

test('returns 400 for missing query', async () => {
  const res = await fetch('http://localhost:3000/api/media/image-search')
  assert.equal(res.status, 400)
})

test('returns eligible photos for valid query', async () => {
  // Mock searchGoogleImagesUnlimited to return test fixtures
  const res = await fetch('http://localhost:3000/api/media/image-search?q=test+query&page=0')
  assert.equal(res.status, 200)
  const data = await res.json()
  assert.ok(Array.isArray(data.photos))
  assert.ok(typeof data.page === 'number')
  assert.ok(typeof data.hasNextPage === 'boolean')
  assert.ok(typeof data.totalEligible === 'number')
  assert.ok(typeof data.captchaRequired === 'boolean')
  // All photos should meet 640x480
  for (const p of data.photos) {
    assert.ok(p.width >= 640 && p.height >= 480 || p.width >= 480 && p.height >= 640)
  }
})

test('paginates correctly - page 0 returns first 50', async () => {
  const res = await fetch('http://localhost:3000/api/media/image-search?q=test&page=0')
  const data = await res.json()
  assert.equal(data.page, 0)
  assert.ok(data.photos.length <= 50)
})

test('page 1 returns next 50 when available', async () => {
  const res = await fetch('http://localhost:3000/api/media/image-search?q=test&page=1')
  const data = await res.json()
  assert.equal(data.page, 1)
  assert.ok(data.photos.length <= 50)
})

test('sort parameter affects order', async () => {
  const resRecent = await fetch('http://localhost:3000/api/media/image-search?q=test&sort=recent')
  const resRes = await fetch('http://localhost:3000/api/media/image-search?q=test&sort=resolution')
  // Both should succeed
  assert.equal(resRecent.status, 200)
  assert.equal(resRes.status, 200)
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --conditions=react-server --experimental-strip-types --test tests/api-image-search.test.mjs`
Expected: FAIL (route not found)

- [ ] **Step 3: Implement `src/app/api/media/image-search/route.ts`**

```typescript
// Route handler
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const query = searchParams.get('q')?.trim()
  const page = Math.max(0, parseInt(searchParams.get('page') || '0', 10))
  const sort = (searchParams.get('sort') as 'relevance' | 'recent' | 'resolution') || 'recent'

  if (!query) return Response.json({ error: 'Missing query' }, { status: 400 })

  // Check for CAPTCHA requirement from Google (if using CSE element fallback)
  // For server-side pipeline, CAPTCHA manifests as quota errors - handle gracefully

  const signal = AbortSignal.timeout(30000)

  // Fetch enough photos to fill current page + next page check (101 eligible target)
  const targetEligible = 50 * (page + 1) + 1
  const fetched = await searchGoogleImagesUnlimited(query, signal, {
    limit: Math.min(100, targetEligible * 3), // over-fetch to account for filtering
    offset: 0,
    useCache: true,
  })

  // Filter for eligibility
  const { filterEligiblePhotos, sortGallery } = await import('@/lib/image-gallery')
  const eligible = filterEligiblePhotos(fetched, query)
  const sorted = sortGallery(eligible, sort)

  const pageSize = 50
  const start = page * pageSize
  const end = start + pageSize
  const pagePhotos = sorted.slice(start, end)
  const hasNextPage = sorted.length > end

  // Check if Google quota exhausted (results < expected)
  const captchaRequired = fetched.length === 0 && !hasNextPage // simplified

  return Response.json({
    photos: pagePhotos,
    page,
    hasNextPage,
    totalEligible: sorted.length,
    captchaRequired,
  })
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --conditions=react-server --experimental-strip-types --test tests/api-image-search.test.mjs`
Expected: All tests PASS (may need test fixtures/mocks for external API calls)

- [ ] **Step 5: Run lint and type check**

Run: `npm run lint && npx tsc --noEmit`
Expected: No errors

- [ ] **Step 6: Commit**

```bash
git add src/app/api/media/image-search/route.ts tests/api-image-search.test.mjs
git commit -m "feat(api): add /api/media/image-search route with server-side pagination"
```

---

### Task 3: Refactor `ImageSearchGallery.tsx` — Client-Side Gallery Using New API

**Files:**
- Modify: `src/components/media/ImageSearchGallery.tsx`
- Test: `tests/image-search-gallery.test.mjs` (new file for component logic tests)

**Interfaces:**
- Consumes: `/api/media/image-search` (fetch), `filterEligiblePhotos`, `sortGallery`, `galleryPageBounds` from `image-gallery.ts`
- Produces: Gallery UI with 50 photos/page, Previous/Next navigation, sort selector, loading/verify/error states

- [ ] **Step 1: Write failing tests for gallery logic**

```javascript
// In tests/image-search-gallery.test.mjs - test pure functions extracted from component
import { galleryPageBounds, sortGallery } from '../src/lib/image-gallery.ts'

test('galleryPageBounds calculates pages correctly', () => {
  // 50 eligible -> page 0 only
  assert.deepEqual(galleryPageBounds(50, 0), { page: 0, start: 0, end: 50, hasNextPage: false })
  // 51 eligible -> page 0 has next
  assert.deepEqual(galleryPageBounds(51, 0), { page: 0, start: 0, end: 50, hasNextPage: true })
  // 101 eligible -> page 2 exists
  assert.deepEqual(galleryPageBounds(101, 2), { page: 2, start: 100, end: 150, hasNextPage: false })
})

test('sortGallery handles resolution sort', () => {
  const images = [
    { width: 800, height: 600 },   // 480k
    { width: 1920, height: 1080 }, // 2.07M
    { width: 640, height: 480 },   // 307k
  ]
  const sorted = sortGallery(images, 'resolution')
  assert.equal(sorted[0].width, 1920)
  assert.equal(sorted[2].width, 640)
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --conditions=react-server --experimental-strip-types --test tests/image-search-gallery.test.mjs`
Expected: FAIL (functions may not be exported or component not testable)

- [ ] **Step 3: Refactor `ImageSearchGallery.tsx`**

Key changes:
- Remove Google CSE element embedding (`googleHost`, `googleId`, `execute`, `googleImagePageHandlers` setup)
- Replace with `fetch('/api/media/image-search?q=...&page=...&sort=...')`
- State: `page`, `images`, `hasNextPage`, `totalEligible`, `status`, `captchaRequired`, `captchaUrl`
- `loadPage(page)` async function: fetch, update state, handle CAPTCHA
- `search(query)` resets to page 0, clears state, calls `loadPage(0)`
- `loadMore()` calls `loadPage(page + 1)`
- Remove `pendingImages` hidden preload (no longer needed - server returns verified URLs)
- Keep `GalleryImage` for full-size dialog and client-side dimension verification
- Update `visibleImages` to use server-paginated data directly
- Show CAPTCHA iframe/modal if `captchaRequired` from API
- Keep sort selector, pagination nav, status messages

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --conditions=react-server --experimental-strip-types --test tests/image-search-gallery.test.mjs`
Expected: Logic tests PASS

- [ ] **Step 5: Manual browser verification**

Start dev server: `npm run dev`
Navigate to `http://localhost:3000/workspace/media?tab=image-search`
Test searches: "Avneet Kaur", "Eiffel Tower"
Verify: 50 photos/page, pagination works, sort works, images meet 640×480

- [ ] **Step 6: Run lint and type check**

Run: `npm run lint && npx tsc --noEmit`
Expected: No errors

- [ ] **Step 7: Commit**

```bash
git add src/components/media/ImageSearchGallery.tsx tests/image-search-gallery.test.mjs
git commit -m "feat(image-search-gallery): refactor to use server-side API, 50 photos/page"
```

---

### Task 4: Enhance `google-images-pipeline.ts` — Quota Handling & CAPTCHA Detection

**Files:**
- Modify: `src/lib/google-images-pipeline.ts`
- Test: `src/lib/__tests__/google-images-pipeline.test.ts` (extend)

**Interfaces:**
- Consumes: (existing)
- Produces: Enhanced `searchGoogleImagesUnlimited` with better quota exhaustion detection, CAPTCHA URL extraction

- [ ] **Step 1: Write failing tests for quota/CAPTCHA handling**

```typescript
// In src/lib/__tests__/google-images-pipeline.test.ts
test('detects quota exhaustion and rotates keys', async () => {
  // Mock fetch to return quota exceeded error
  // Verify getNextGoogleKey is called
})

test('returns CAPTCHA info when Google requires verification', async () => {
  // Mock fetch to return HTML with CAPTCHA
  // Verify result includes captchaRequired: true
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --conditions=react-server --experimental-strip-types --test src/lib/__tests__/google-images-pipeline.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement enhancements in `google-images-pipeline.ts`**

- In `searchGoogleCSE`: Detect quota exceeded error (HTTP 403 with "quotaExceeded" reason)
- On quota exhausted: continue to next key via `getNextGoogleKey()`
- If all keys exhausted: try SerpAPI, then Brave
- If SerpAPI/Brave also fail: return empty with metadata indicating CAPTCHA needed
- Extract CAPTCHA URL from Google error response if available

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --conditions=react-server --experimental-strip-types --test src/lib/__tests__/google-images-pipeline.test.ts`
Expected: PASS

- [ ] **Step 5: Run lint and type check**

Run: `npm run lint && npx tsc --noEmit`
Expected: No errors

- [ ] **Step 6: Commit**

```bash
git add src/lib/google-images-pipeline.ts src/lib/__tests__/google-images-pipeline.test.ts
git commit -m "feat(google-images-pipeline): improve quota rotation, CAPTCHA detection"
```

---

### Task 5: Verify Google Limits & Document Real-World Constraints

**Files:**
- Create: `docs/image-search-limits.md` (documentation)

**Interfaces:**
- Produces: Documentation of actual Google CSE limits observed

- [ ] **Step 1: Research and test Google CSE limits**

- Check official docs: CSE free tier = 100 queries/day, 10 results/query max
- Test with multiple keys: each key = 100 queries/day
- Test `start` parameter max: 91 (10 pages × 10 results)
- Maximum unique results per query = 100 (10 pages)
- With 10 keys: 1,000 queries/day, 1,000 results theoretical max
- SerpAPI: paid, higher limits
- Document findings

- [ ] **Step 2: Create limits documentation**

```markdown
# Google Image Search Limits

## Google Custom Search JSON API (CSE)
- Free tier: 100 queries/day per API key
- Max 10 results per query
- `start` parameter max: 91 (page 10)
- Max unique results per query: **100**
- Multi-key rotation: N keys = N×100 queries/day, N×100 results max per query

## SerpAPI (Google Images)
- Paid tiers: varies
- Returns up to 100 results per request
- No daily query limit on paid plans

## Practical Limits for OmniAI Studio
- With 1 CSE key: 100 results max per search
- With 5 CSE keys: 500 results max per search
- 100,000 target: **NOT ACHIEVABLE** via CSE alone
- Recommendation: Use SerpAPI for high-volume needs, CSE for free tier

## CAPTCHA Handling
- CSE returns HTTP 403 with "quotaExceeded" when daily limit hit
- No programmatic CAPTCHA for JSON API (unlike HTML scraping)
- Surface "quota exceeded" to user; suggest SerpAPI or wait for reset
```

- [ ] **Step 3: Commit**

```bash
git add docs/image-search-limits.md
git commit -m "docs: document Google Image Search practical limits"
```

---

### Task 6: Integration Testing & Verification

**Files:**
- No new files (run existing tests + manual verification)

**Interfaces:**
- Verifies: Full flow from UI → API → Pipeline → Results

- [ ] **Step 1: Run all unit tests**

Run: `npm test`
Expected: All tests PASS

- [ ] **Step 2: Run lint and type check**

Run: `npm run lint && npx tsc --noEmit`
Expected: No errors

- [ ] **Step 3: Manual browser verification with live queries**

Start: `npm run dev`
Test queries:
- "Avneet Kaur" — verify person photos, no photographer credits, 50/page, pagination
- "Eiffel Tower" — verify place photos, 50/page, pagination
- Verify sort: "Newest", "Highest resolution", "Google result order"
- Verify size: open several images, check dimensions >= 640×480
- Verify dedup: no duplicate images across pages
- Verify CAPTCHA: exhaust quota (if possible) or simulate

- [ ] **Step 4: Fixture-based pagination test**

Create test fixture with 101+ eligible photos + broken/undersized/unrelated/duplicates
Verify gallery shows: 50, 50, 1 with Previous/Next working
Verify new search starts at page 1

- [ ] **Step 5: Commit verification results**

```bash
git commit -m "test: verify image search fixes - 50/page, relevance, size, dedup, pagination"
```

---

## Execution Order

1. Task 1 (image-gallery.ts) — Foundation for filtering
2. Task 2 (API route) — Server-side search with pagination
3. Task 3 (ImageSearchGallery) — Client consumes API
4. Task 4 (pipeline enhancements) — Quota/CAPTCHA handling
5. Task 5 (limits doc) — Document real constraints
6. Task 6 (integration verify) — End-to-end validation

## Dependencies Between Tasks

- Task 2 requires Task 1's `filterEligiblePhotos` export
- Task 3 requires Task 2's API route
- Task 4 independent but improves Task 2 reliability
- Task 6 requires Tasks 1-3 complete

## Self-Review Checklist

- [ ] Spec coverage: All 5 requirements addressed (relevance, size, dedup, 50/page, limits)
- [ ] Step scan: Each step is single action with checkable result
- [ ] Type consistency: `ResearchMedia` type used consistently across tasks
- [ ] Review focus: 5 failure modes each have test in owning task
- [ ] Proportion: Plan is concise, signatures not bodies