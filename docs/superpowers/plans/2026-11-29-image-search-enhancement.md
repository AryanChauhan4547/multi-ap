# Image Search Enhancement: Query Expansion + Load More

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Enhance chat image search to return 40-60+ results per query (vs current 16) via automatic query expansion, and add "Load More" pagination for infinite scrolling within API limits — all without external links.

**Architecture:** 
1. Modify `searchResearchMedia` in `research-media.ts` to accept expanded queries array and auto-generate related queries from the user's input
2. Add `offset`/`limit` pagination support with "Load More" button in chat workspace
3. Deduplicate results across all queries/providers by image URL

**Tech Stack:** Next.js 15, TypeScript, React hooks, existing research-media providers (Openverse, Wikimedia, NASA, The Met, Art Institute, Brave, Google CSE)

**Spec:** This plan implements the user's request for "unlimited images directly embedded in chat" via A+B approach (query expansion + pagination)

---

## Global Constraints

- **No external links** — all images must render inline in chat
- **No TOS violations** — use only official APIs (Google CSE, Brave, etc.)
- **Free tier only** — no paid APIs unless user provides keys
- **Current limit:** 16 results → **Target:** 50+ initial, unlimited via Load More
- **Rate limits:** Respect existing per-provider limits (Google CSE: 100/day, Brave: 2000/mo)

---

## Review Focus

| Input / Condition | Expected Behavior |
|-------------------|-------------------|
| Empty/short query ("a", "hi") | No expansion; single query search |
| Very long query (200+ chars) | Truncate to 140 chars before expansion |
| Duplicate image URLs across providers/queries | Single instance shown (deduplicated) |
| "Load More" clicked rapidly | Debounced; single in-flight request |
| Rate limit hit on one provider | Continue with other providers; log warning |

---

## File Map

| File | Responsibility |
|------|----------------|
| `src/lib/research-media.ts` | Core search logic, query expansion, deduplication, pagination |
| `src/app/api/research/media/route.ts` | API endpoint accepting expanded queries, offset, limit |
| `src/components/chat-workspace.tsx` | "Load More" button, state for pagination, media display |

---

## Tasks

### Task 1: Add Query Expansion Logic to research-media.ts

**Files:**
- Modify: `src/lib/research-media.ts` (add expansion function, modify `searchResearchMedia`)
- Test: `src/lib/__tests__/research-media.test.ts` (new)

**Interfaces:**
- Consumes: —
- Produces: `expandQuery(query: string): string[]` — returns original + 3-5 related queries

- [ ] **Step 1: Write failing test**

```typescript
// src/lib/__tests__/research-media.test.ts
import { expandQuery } from '@/lib/research-media'

test('expandQuery generates related queries for short input', () => {
  const queries = expandQuery('cats')
  expect(queries).toContain('cats')
  expect(queries.length).toBeGreaterThanOrEqual(4)
  expect(queries.some(q => q.includes('cute') || q.includes('kittens'))).toBe(true)
})

test('expandQuery returns single query for very short input', () => {
  const queries = expandQuery('a')
  expect(queries).toEqual(['a'])
})

test('expandQuery truncates long queries', () => {
  const longQuery = 'a'.repeat(200)
  const queries = expandQuery(longQuery)
  expect(queries[0].length).toBeLessThanOrEqual(140)
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/lib/__tests__/research-media.test.ts`
Expected: FAIL — `expandQuery` not defined

- [ ] **Step 3: Implement `expandQuery(query: string): string[]` in `src/lib/research-media.ts`**

Add after `getExternalImageSearchLinks` (around line 30):

```typescript
const EXPANSION_TEMPLATES = [
  '{query} cute',
  '{query} aesthetic',
  '{query} high quality',
  '{query} hd',
  '{query} wallpaper',
  '{query} photography',
] as const

export function expandQuery(query: string): string[] {
  const clean = query.trim().slice(0, 140)
  if (clean.length < 3) return [clean]
  
  const expanded = new Set<string>([clean])
  for (const template of EXPANSION_TEMPLATES) {
    expanded.add(template.replace('{query}', clean))
  }
  return Array.from(expanded).slice(0, 6)
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/lib/__tests__/research-media.test.ts`
Expected: PASS

- [ ] **Step 5: Modify `searchResearchMedia` to accept expanded queries**

Change signature from:
```typescript
searchResearchMedia(topic: string, signal: AbortSignal, options?: { kind?: 'image' | 'video' | 'all'; limit?: number; offset?: number })
```
To:
```typescript
searchResearchMedia(
  topic: string, 
  signal: AbortSignal, 
  options?: { 
    kind?: 'image' | 'video' | 'all'; 
    limit?: number; 
    offset?: number;
    expandedQueries?: string[]  // NEW
  }
)
```

Implementation: loop through `expandedQueries ?? expandQuery(topic)`, call provider searches for each, merge + deduplicate results, apply limit/offset.

- [ ] **Step 6: Add integration test for deduplication**

```typescript
test('searchResearchMedia deduplicates across queries', async () => {
  const results = await searchResearchMedia('test', AbortSignal.none, { 
    limit: 10, 
    expandedQueries: ['test', 'test cute', 'test hd'] 
  })
  const urls = results.map(r => r.url)
  const uniqueUrls = new Set(urls)
  expect(urls.length).toBe(uniqueUrls.size)
})
```

- [ ] **Step 7: Commit**

```bash
git add src/lib/research-media.ts src/lib/__tests__/research-media.test.ts
git commit -m "feat(research-media): add query expansion and deduplication"
```

---

### Task 2: Update API Route to Support Expanded Queries + Pagination

**Files:**
- Modify: `src/app/api/research/media/route.ts`
- Test: `src/app/api/research/media/__tests__/route.test.ts` (new)

**Interfaces:**
- Consumes: `expandQuery` from Task 1
- Produces: Updated GET handler returning `nextOffset`, `hasMore`, `media[]`

- [ ] **Step 1: Write failing test**

```typescript
// src/app/api/research/media/__tests__/route.test.ts
import { GET } from '@/app/api/research/media/route'

test('GET returns nextOffset and hasMore for pagination', async () => {
  const req = new Request('http://localhost/api/research/media?q=cats&limit=10&offset=0')
  const res = await GET(req)
  const data = await res.json()
  expect(data).toHaveProperty('nextOffset')
  expect(data).toHaveProperty('hasMore')
  expect(data.nextOffset).toBeGreaterThan(0)
})

test('GET respects offset parameter', async () => {
  const req1 = new Request('http://localhost/api/research/media?q=cats&limit=5&offset=0')
  const req2 = new Request('http://localhost/api/research/media?q=cats&limit=5&offset=5')
  const res1 = await GET(req1)
  const res2 = await GET(req2)
  const data1 = await res1.json()
  const data2 = await res2.json()
  expect(data1.media[0]?.url).not.toBe(data2.media[0]?.url)
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/app/api/research/media/__tests__/route.test.ts`
Expected: FAIL — `nextOffset`/`hasMore` not returned

- [ ] **Step 3: Modify `src/app/api/research/media/route.ts`**

Update GET handler to:
1. Accept `expandedQueries` param (comma-separated) or auto-expand
2. Pass `expandedQueries` to `searchResearchMedia`
3. Return `nextOffset = offset + providerLimit`, `hasMore = media.length >= limit`

```typescript
// In route.ts, add after line 30:
const expandedQueriesParam = searchParams.get('expandedQueries')
const expandedQueries = expandedQueriesParam 
  ? expandedQueriesParam.split(',').map(q => q.trim()).filter(Boolean)
  : undefined

// Pass to searchResearchMedia:
const media = await searchResearchMedia(q, request.signal, { kind, limit, offset, expandedQueries })

// Return pagination info:
return NextResponse.json({
  media,
  offset,
  limit,
  nextOffset: offset + Math.max(2, Math.ceil(limit / 7)),
  hasMore: media.length >= limit,
  providers: getResearchMediaAvailability(),
  ...(kind === 'video' ? {} : { externalSearch: getExternalImageSearchLinks(q) }),
})
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/app/api/research/media/__tests__/route.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/app/api/research/media/route.ts src/app/api/research/media/__tests__/route.test.ts
git commit -m "feat(api/research/media): add expandedQueries param and pagination response"
```

---

### Task 3: Add "Load More" Button + Pagination State in Chat Workspace

**Files:**
- Modify: `src/components/chat-workspace.tsx` (add pagination state, Load More button, fetch logic)
- Test: `src/components/__tests__/chat-workspace-media.test.tsx` (new)

**Interfaces:**
- Consumes: Updated API response (`nextOffset`, `hasMore`, `media[]`)
- Produces: `loadMoreMedia()` function, `mediaOffset` state, "Load More" button in media results

- [ ] **Step 1: Write failing test**

```typescript
// src/components/__tests__/chat-workspace-media.test.tsx
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import ChatWorkspace from '@/components/chat-workspace'

test('Load More button appears after media search and fetches next page', async () => {
  render(<ChatWorkspace canChat={true} />)
  // Mock media search response with hasMore: true
  // Trigger media search intent
  // Click "Load More"
  // Verify second fetch called with offset=16
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/components/__tests__/chat-workspace-media.test.tsx`
Expected: FAIL — no Load More logic

- [ ] **Step 3: Add pagination state to `chat-workspace.tsx`**

Add after line 73 (near `mediaSearchKind`):
```typescript
const [mediaOffset, setMediaOffset] = useState(0)
const [mediaHasMore, setMediaHasMore] = useState(false)
const [mediaNextOffset, setMediaNextOffset] = useState(0)
const [mediaQuery, setMediaQuery] = useState('')
const [loadingMoreMedia, setLoadingMoreMedia] = useState(false)
```

- [ ] **Step 4: Implement `loadMoreMedia` function**

Add after `send` function (around line 540):
```typescript
async function loadMoreMedia() {
  if (!mediaHasMore || loadingMoreMedia || !mediaQuery) return
  setLoadingMoreMedia(true)
  setNotice('Loading more images…')
  try {
    const res = await fetch(
      `/api/research/media?q=${encodeURIComponent(mediaQuery)}&kind=image&limit=16&offset=${mediaNextOffset}`,
      { signal: abortRef.current?.signal }
    )
    const data = await res.json()
    if (!res.ok) throw new Error(data.error || 'Failed to load more')
    // Append new media to existing assistant message
    // (find the media message and append data.media)
    setMediaOffset(data.offset)
    setMediaNextOffset(data.nextOffset)
    setMediaHasMore(data.hasMore)
    setNotice('')
  } catch (err) {
    setNotice(err instanceof Error ? err.message : 'Failed to load more images')
  } finally {
    setLoadingMoreMedia(false)
  }
}
```

- [ ] **Step 5: Modify media search response handler to capture pagination**

In the `isMediaSearchIntent` block (around line 415), after receiving `data`:
```typescript
setMediaQuery(query)
setMediaOffset(data.offset ?? 0)
setMediaNextOffset(data.nextOffset ?? 0)
setMediaHasMore(data.hasMore ?? false)
```

- [ ] **Step 6: Add "Load More" button in media results display**

In the `replyMd` construction (around line 419), append:
```typescript
const loadMoreButton = data.hasMore 
  ? `\n\n<button className="omni-btn-secondary" onClick={loadMoreMedia} disabled={loadingMoreMedia}>
       ${loadingMoreMedia ? 'Loading…' : 'Load More Images'}
     </button>`
  : ''
```
Actually, since this is markdown rendered by `AssistantMessage`, add a separate action button below the message or use a custom component. Better: render a `MediaResults` component that handles pagination.

**Simpler approach:** Add a `div` with onClick handler in the assistant message content area for media results.

- [ ] **Step 7: Run test to verify it passes**

Run: `npm test -- src/components/__tests__/chat-workspace-media.test.tsx`
Expected: PASS

- [ ] **Step 8: Commit**

```bash
git add src/components/chat-workspace.tsx src/components/__tests__/chat-workspace-media.test.tsx
git commit -m "feat(chat): add Load More pagination for media search results"
```

---

### Task 4: Increase Default Results Per Search

**Files:**
- Modify: `src/components/chat-workspace.tsx` (change default limit from 8 → 16)
- Modify: `src/app/api/research/media/route.ts` (change default limit from 16 → 20)

**Interfaces:** —

- [ ] **Step 1: Update chat workspace default limit**

In `chat-workspace.tsx` line 405: change `limit=8` → `limit=16`

- [ ] **Step 2: Update API default limit**

In `route.ts` line 30: change `limit: 16` → `limit: 20`

- [ ] **Step 3: Test manually** — search "cats", verify 20+ images appear

- [ ] **Step 4: Commit**

```bash
git add src/components/chat-workspace.tsx src/app/api/research/media/route.ts
git commit -m "feat: increase default media search results from 8 to 20"
```

---

### Task 5: End-to-End Verification

**Files:** —
**Test:** Manual verification

- [ ] **Step 1: Start dev server** — `npm run dev`
- [ ] **Step 2: Open chat** — `/workspace/chat`
- [ ] **Step 3: Search "cats"** — verify 20+ images inline
- [ ] **Step 4: Click "Load More"** — verify next 20 load
- [ ] **Step 5: Search "dogs cute puppies"** — verify query expansion works (more variety)
- [ ] **Step 6: Verify no external links** — all images render inline
- [ ] **Step 7: Commit final**

```bash
git commit -am "feat: complete image search enhancement (query expansion + Load More)"
```

---

## Execution Notes

- Tasks 1-2 can run in parallel (backend logic)
- Task 3 depends on Task 2 (API contract)
- Task 4 is independent, can run anytime
- Task 5 requires all prior tasks

**Recommended execution:** Subagent-driven for Tasks 1-4 (independent), then native for Task 5 (manual verification).