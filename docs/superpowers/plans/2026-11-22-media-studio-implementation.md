# Media Studio Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a comprehensive Media Studio workspace section at `/workspace/media` with Video Search (age-gated), Audio Generation (MP3 download + streaming), Animation Generation (4K/60fps), and integration of existing Video/Image Studios.

**Architecture:** Approach B — New Media Studio section with tabbed navigation. Each tab is a self-contained feature with its own API routes, providers, and UI components. Shared infrastructure: age verification, media provider registry, access control.

**Tech Stack:** Next.js 15 App Router, React 19, TypeScript, Tailwind CSS, Prisma/PostgreSQL, SSE for streaming, wavesurfer.js for audio visualization, hls.js for streaming.

**Spec:** `docs/superpowers/specs/2026-11-22-media-studio-design.md`

---

## Global Constraints

- Framework: Next.js 15 App Router, React 19, TypeScript strict mode
- Styling: Tailwind CSS, existing design tokens (`--primary`, `--border`, `--sidebar`, `--background`, `--foreground`, `--text-primary`, `--text-secondary`, `--text-tertiary`)
- Auth: NextAuth.js, existing `getCurrentUser()`, `isOwnerAccount()`, `hasFeatureEntitlement()`, `hasPlatformAccess()`
- Database: Prisma + PostgreSQL, extend existing `User`, `AIModel`, `Provider` models
- Providers: Extend `image-providers.ts` pattern (`src/lib/media-providers/`)
- Streaming: SSE with `ReadableStream` + `eventData()` helper (existing pattern in `/api/video/generate/route.ts`)
- Rate limiting: Existing `consumeRateLimit(key, userId, limit, windowSeconds)`
- Age verification: New `ageVerified`/`ageConsentGiven` fields on User, consent modal, audit log table
- UI Components: Use existing `Button`, `Input`, `card` classes, Heroicons, `@heroicons/react/24/outline`
- Copy: Exact strings from spec for user-facing text

---

## Review Focus

| Input Class / Failure Mode | Expected Behavior | Pinned to Task |
|----------------------------|-------------------|----------------|
| Unauthenticated user accesses `/workspace/media` | Redirect to `/auth/signin?callbackUrl=/workspace/media` | Task 1 |
| Normal user searches explicit content | Mature/adult results hidden; "18+ Content Hidden" banner shown; clicking opens AgeGateModal | Task 3 |
| Owner/Admin searches explicit content | Consent modal once per session; then full access with `safeSearch=off` | Task 3 |
| User without audio entitlement calls `/api/media/audio/generate` | 403 "Your plan does not include audio generation" | Task 5 |
| Audio generation returns HLS manifest | AudioPlayer renders waveform, plays stream, downloads MP3 | Task 7 |
| Animation generation requests 4K/60fps | Provider receives correct params; result plays at requested quality | Task 9 |
| Age verification consent recorded | Audit log entry created with userId, action, purpose, ipHash, userAgent | Task 2 |
| Tab switch preserves state | Each tab maintains its own prompt, results, history independently | Task 1 |

---

## File Structure Map

```
src/
├── app/workspace/media/
│   ├── page.tsx                      [Task 1]
│   ├── MediaStudioClient.tsx         [Task 1]
│   ├── layout.tsx                    [Task 1]
│   ├── video-search/
│   │   ├── page.tsx                  [Task 3]
│   │   └── VideoSearchClient.tsx     [Task 3]
│   ├── video-gen/                    [Task 11]
│   ├── audio-gen/
│   │   ├── page.tsx                  [Task 5]
│   │   ├── AudioStudioClient.tsx     [Task 5]
│   │   └── AudioPlayer.tsx           [Task 7]
│   ├── animation-gen/
│   │   ├── page.tsx                  [Task 9]
│   │   └── AnimationStudioClient.tsx [Task 9]
│   └── image-gen/                    [Task 11]
├── components/media/
│   ├── MediaStudioTabs.tsx           [Task 1]
│   ├── AgeGateModal.tsx              [Task 2]
│   ├── AgeGateBanner.tsx             [Task 3]
│   └── MediaProviderSelector.tsx     [Task 1]
├── lib/
│   ├── media-providers/
│   │   ├── index.ts                  [Task 4]
│   │   ├── video-search.ts           [Task 3]
│   │   ├── audio-generation.ts       [Task 5]
│   │   ├── animation-generation.ts   [Task 9]
│   │   └── types.ts                  [Task 4]
│   ├── age-verification.ts           [Task 2]
│   └── access-control.ts             [Task 4, 5, 9] (modify)
├── app/api/media/
│   ├── video-search/route.ts         [Task 3]
│   ├── audio/generate/route.ts       [Task 5]
│   ├── animation/generate/route.ts   [Task 9]
│   └── age-verify/route.ts           [Task 2]
├── app/api/models/route.ts           [Task 4] (modify)
└── prisma/schema.prisma              [Task 2] (modify)
```

---

### Task 1: Media Studio Shell & Navigation

**Files:**
- Create: `src/app/workspace/media/layout.tsx`
- Create: `src/app/workspace/media/page.tsx`
- Create: `src/app/workspace/media/MediaStudioClient.tsx`
- Create: `src/components/media/MediaStudioTabs.tsx`
- Create: `src/components/media/MediaProviderSelector.tsx`
- Modify: `src/components/app-sidebar.tsx:30-44` (add Media Studio to navigation)

**Interfaces:**
- Consumes: `getCurrentUser()`, `hasPlatformAccess()`, `isOwnerAccount()` from `lib/current-user.ts` and `lib/access-control.ts`
- Produces: `MediaStudioClient` component with tab state, `MediaStudioTabs` component, `MediaProviderSelector` component

- [ ] **Step 1: Write failing test for MediaStudioClient tab switching**

```typescript
// tests/components/media/MediaStudioClient.test.tsx
import { render, screen, fireEvent } from '@testing-library/react'
import { MediaStudioClient } from '@/app/workspace/media/MediaStudioClient'

test('renders all five tabs and switches active tab on click', () => {
  render(<MediaStudioClient initialModels={[]} canVideo={true} canAudio={true} canAnimation={true} canImage={true} />)
  expect(screen.getByText('Video Search')).toBeInTheDocument()
  expect(screen.getByText('Video Gen')).toBeInTheDocument()
  expect(screen.getByText('Audio Gen')).toBeInTheDocument()
  expect(screen.getByText('Animation Gen')).toBeInTheDocument()
  expect(screen.getByText('Image Gen')).toBeInTheDocument()
  
  fireEvent.click(screen.getByText('Audio Gen'))
  expect(screen.getByText('Audio Gen').parentElement).toHaveClass('border-primary') // active tab style
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/components/media/MediaStudioClient.test.tsx`
Expected: FAIL - components don't exist yet

- [ ] **Step 3: Implement `src/app/workspace/media/layout.tsx`**

```tsx
// src/app/workspace/media/layout.tsx
import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/current-user'
import { hasPlatformAccess, isOwnerAccount } from '@/lib/access-control'

export const dynamic = 'force-dynamic'

export default async function MediaLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin?callbackUrl=/workspace/media')
  
  const canVideo = isOwnerAccount(user) || (hasPlatformAccess(user) && hasFeatureEntitlement(user.subscriptions[0]?.plan.featureEntitlements, 'video'))
  const canAudio = isOwnerAccount(user) || (hasPlatformAccess(user) && hasFeatureEntitlement(user.subscriptions[0]?.plan.featureEntitlements, 'audio'))
  const canAnimation = isOwnerAccount(user) || (hasPlatformAccess(user) && hasFeatureEntitlement(user.subscriptions[0]?.plan.featureEntitlements, 'animation'))
  const canImage = isOwnerAccount(user) || (hasPlatformAccess(user) && hasFeatureEntitlement(user.subscriptions[0]?.plan.featureEntitlements, 'image'))
  
  return (
    <MediaStudioClientProvider
      initialCanVideo={canVideo}
      initialCanAudio={canAudio}
      initialCanAnimation={canAnimation}
      initialCanImage={canImage}
      viewer={{ name: user.name, email: user.email, role: user.role, isOwner: isOwnerAccount(user) }}
    >
      {children}
    </MediaStudioClientProvider>
  )
}
```

- [ ] **Step 4: Implement `src/app/workspace/media/page.tsx`**

```tsx
// src/app/workspace/media/page.tsx
import { getPrisma } from '@/lib/prisma'
import { isImageProviderConfigured } from '@/lib/image-providers'
import { isModelEntitled } from '@/lib/access-control'
import MediaStudioClient from './MediaStudioClient'
import { redirect } from 'next/navigation'
import { hasFeatureEntitlement, hasPlatformAccess, isOwnerAccount } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'

export const dynamic = 'force-dynamic'

export default async function MediaPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin?callbackUrl=/workspace/media')
  
  const canVideo = isOwnerAccount(user) || (hasPlatformAccess(user) && hasFeatureEntitlement(user.subscriptions[0]?.plan.featureEntitlements, 'video'))
  const canAudio = isOwnerAccount(user) || (hasPlatformAccess(user) && hasFeatureEntitlement(user.subscriptions[0]?.plan.featureEntitlements, 'audio'))
  const canAnimation = isOwnerAccount(user) || (hasPlatformAccess(user) && hasFeatureEntitlement(user.subscriptions[0]?.plan.featureEntitlements, 'animation'))
  const canImage = isOwnerAccount(user) || (hasPlatformAccess(user) && hasFeatureEntitlement(user.subscriptions[0]?.plan.featureEntitlements, 'image'))
  
  // Load models for each type
  const [videoModels, audioModels, animationModels, imageModels] = await Promise.all([
    canVideo ? getPrisma().aIModel.findMany({
      where: { status: 'OPERATIONAL', provider: { status: 'OPERATIONAL' }, capabilities: { path: ['videoGeneration'], equals: true } },
      select: { id: true, displayName: true, providerModelId: true, capabilities: true, provider: { select: { key: true, name: true, costCurrency: true } } },
    }) : Promise.resolve([]),
    canAudio ? getPrisma().aIModel.findMany({
      where: { status: 'OPERATIONAL', provider: { status: 'OPERATIONAL' }, capabilities: { path: ['audioGeneration'], equals: true } },
      select: { id: true, displayName: true, providerModelId: true, capabilities: true, provider: { select: { key: true, name: true, costCurrency: true } } },
    }) : Promise.resolve([]),
    canAnimation ? getPrisma().aIModel.findMany({
      where: { status: 'OPERATIONAL', provider: { status: 'OPERATIONAL' }, capabilities: { path: ['animationGeneration'], equals: true } },
      select: { id: true, displayName: true, providerModelId: true, capabilities: true, provider: { select: { key: true, name: true, costCurrency: true } } },
    }) : Promise.resolve([]),
    canImage ? getPrisma().aIModel.findMany({
      where: { status: 'OPERATIONAL', provider: { status: 'OPERATIONAL' }, capabilities: { path: ['imageGeneration'], equals: true } },
      select: { id: true, displayName: true, providerModelId: true, capabilities: true, provider: { select: { key: true, name: true, costCurrency: true } } },
    }) : Promise.resolve([]),
  ])
  
  const filterConfigured = async (models: typeof videoModels) => {
    const available = await Promise.all(models.map(async model =>
      await isImageProviderConfigured(model.provider.key) && (isOwnerAccount(user) || isModelEntitled(user.subscriptions[0]?.plan.featureEntitlements, `${model.provider.key}:${model.providerModelId}`)) ? model : null))
    return available.filter((m): m is NonNullable<typeof m> => m !== null)
  }
  
  const initialModels = {
    video: await filterConfigured(videoModels),
    audio: await filterConfigured(audioModels),
    animation: await filterConfigured(animationModels),
    image: await filterConfigured(imageModels),
  }
  
  return <MediaStudioClient initialModels={initialModels} canVideo={canVideo} canAudio={canAudio} canAnimation={canAnimation} canImage={canImage} />
}
```

- [ ] **Step 5: Implement `src/app/workspace/media/MediaStudioClient.tsx`**

Client component with:
- Tab state management (`useState<MediaTab>`)
- Props: `initialModels`, `canVideo`, `canAudio`, `canAnimation`, `canImage`
- Renders `MediaStudioTabs` + active tab panel
- Lazy loads tab content with `React.lazy` + `Suspense`

- [ ] **Step 6: Implement `src/components/media/MediaStudioTabs.tsx`**

Tab bar component:
- Props: `activeTab`, `onTabChange`, `canVideo`, `canAudio`, `canAnimation`, `canImage`
- Renders 5 tabs with icons (FilmIcon, FilmIcon, MusicNoteIcon, SparklesIcon, PhotoIcon)
- Disabled tabs show lock icon + tooltip
- Horizontal scroll on mobile, keyboard navigation (arrow keys)

- [ ] **Step 7: Implement `src/components/media/MediaProviderSelector.tsx`**

Reusable model/provider dropdown:
- Props: `models`, `value`, `onChange`, `disabled`, `placeholder`
- Groups by provider, shows provider name + model displayName
- Capability badges (streaming, max duration, resolution)

- [ ] **Step 8: Modify `src/components/app-sidebar.tsx:30-44`**

Add to `navigation` array:
```typescript
{ label: 'Media Studio', href: '/workspace/media', icon: FilmIcon, section: 'Workspace' },
```
(Position after Video Studio, before Image Studio)

- [ ] **Step 9: Run test to verify it passes**

Run: `npm test -- tests/components/media/MediaStudioClient.test.tsx`
Expected: PASS

- [ ] **Step 10: Commit**

```bash
git add src/app/workspace/media/ src/components/media/MediaStudioTabs.tsx src/components/media/MediaProviderSelector.tsx src/components/app-sidebar.tsx
git commit -m "feat(media): add Media Studio shell with tabbed navigation"
```

---

### Task 2: Age Verification System

**Files:**
- Create: `src/lib/age-verification.ts`
- Create: `src/app/api/media/age-verify/route.ts`
- Create: `src/components/media/AgeGateModal.tsx`
- Create: `src/components/media/AgeGateBanner.tsx`
- Modify: `prisma/schema.prisma` (add User fields + AgeVerificationAudit model)

**Interfaces:**
- Consumes: `getPrisma()`, `getCurrentUser()`, `hasPlatformAccess()`
- Produces: `verifyAgeConsent(userId, purpose, ipHash, userAgent)`, `hasAgeConsent(user)`, `recordAgeAudit(userId, action, purpose, ipHash, userAgent)`, `AgeGateModal` component, `AgeGateBanner` component

- [ ] **Step 1: Write failing test for age verification logic**

```typescript
// tests/lib/age-verification.test.ts
import { verifyAgeConsent, hasAgeConsent, recordAgeAudit } from '@/lib/age-verification'
import { getPrisma } from '@/lib/prisma'

test('verifyAgeConsent sets user fields and creates audit log', async () => {
  const userId = 'test-user-1'
  const prisma = getPrisma()
  
  // Clean slate
  await prisma.user.update({ where: { id: userId }, data: { ageConsentGiven: false, ageConsentAt: null, ageConsentPurpose: null, ageConsentIpHash: null } })
  await prisma.ageVerificationAudit.deleteMany({ where: { userId } })
  
  await verifyAgeConsent(userId, 'research', 'ip-hash-123', 'test-agent')
  
  const user = await prisma.user.findUnique({ where: { id: userId } })
  expect(user?.ageConsentGiven).toBe(true)
  expect(user?.ageConsentPurpose).toBe('research')
  expect(user?.ageConsentIpHash).toBe('ip-hash-123')
  
  const audits = await prisma.ageVerificationAudit.findMany({ where: { userId } })
  expect(audits).toHaveLength(1)
  expect(audits[0].action).toBe('consent_given')
  expect(audits[0].purpose).toBe('research')
})

test('hasAgeConsent returns true only when consent given', async () => {
  const userId = 'test-user-2'
  const prisma = getPrisma()
  await prisma.user.update({ where: { id: userId }, data: { ageConsentGiven: true, ageConsentPurpose: 'research' } })
  const user = await prisma.user.findUnique({ where: { id: userId } })
  expect(hasAgeConsent(user!)).toBe(true)
  
  await prisma.user.update({ where: { id: userId }, data: { ageConsentGiven: false } })
  const user2 = await prisma.user.findUnique({ where: { id: userId } })
  expect(hasAgeConsent(user2!)).toBe(false)
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/lib/age-verification.test.ts`
Expected: FAIL - functions don't exist

- [ ] **Step 3: Modify `prisma/schema.prisma`**

Add to `model User`:
```prisma
ageVerified       Boolean   @default(false)
ageVerifiedAt     DateTime?
ageConsentGiven   Boolean   @default(false)
ageConsentAt      DateTime?
ageConsentPurpose String?   // 'research' | 'educational' | 'personal'
ageConsentIpHash  String?
```

Add new model:
```prisma
model AgeVerificationAudit {
  id        String   @id @default(cuid())
  userId    String
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  action    String   // 'consent_given' | 'consent_revoked' | 'attempted_access'
  purpose   String?
  ipHash    String?
  userAgent String?
  createdAt DateTime @default(now())
  
  @@index([userId])
  @@index([createdAt])
}
```

Run: `npx prisma migrate dev --name add_age_verification`

- [ ] **Step 4: Implement `src/lib/age-verification.ts`**

```typescript
// src/lib/age-verification.ts
import { getPrisma } from '@/lib/prisma'
import { AccessPrincipal } from '@/lib/access-control'

export interface AgeConsentData {
  purpose: 'research' | 'educational' | 'personal'
  ipHash: string
  userAgent: string
}

export async function verifyAgeConsent(userId: string, data: AgeConsentData) {
  const prisma = getPrisma()
  const now = new Date()
  
  await prisma.$transaction([
    prisma.user.update({
      where: { id: userId },
      data: {
        ageVerified: true,
        ageVerifiedAt: now,
        ageConsentGiven: true,
        ageConsentAt: now,
        ageConsentPurpose: data.purpose,
        ageConsentIpHash: data.ipHash,
      },
    }),
    prisma.ageVerificationAudit.create({
      data: {
        userId,
        action: 'consent_given',
        purpose: data.purpose,
        ipHash: data.ipHash,
        userAgent: data.userAgent,
      },
    }),
  ])
}

export function hasAgeConsent(user: AccessPrincipal & { ageConsentGiven?: boolean }): boolean {
  return Boolean(user.ageConsentGiven)
}

export async function recordAgeAudit(userId: string, action: 'attempted_access' | 'consent_revoked', purpose?: string, ipHash?: string, userAgent?: string) {
  const prisma = getPrisma()
  await prisma.ageVerificationAudit.create({
    data: { userId, action, purpose, ipHash, userAgent },
  })
}

export function getClientIpHash(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')
  const ip = forwarded?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown'
  // Simple hash for audit (not cryptographic)
  let hash = 0
  for (let i = 0; i < ip.length; i++) {
    hash = ((hash << 5) - hash) + ip.charCodeAt(i)
    hash |= 0
  }
  return Math.abs(hash).toString(16)
}
```

- [ ] **Step 5: Implement `src/app/api/media/age-verify/route.ts`**

```typescript
// src/app/api/media/age-verify/route.ts
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { hasPlatformAccess } from '@/lib/access-control'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { verifyAgeConsent, getClientIpHash } from '@/lib/age-verification'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const verifySchema = z.object({
  purpose: z.enum(['research', 'educational', 'personal']),
  confirm: z.literal(true), // Explicit "I am 18+" confirmation
}).strict()

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!hasPlatformAccess(user)) return NextResponse.json({ error: 'Active subscription required.' }, { status: 402 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  
  const rateLimitResult = await consumeRateLimit('age-verify', user.id, 5, 60)
  if (!rateLimitResult) return NextResponse.json({ error: 'Too many attempts. Try again later.' }, { status: 429 })
  
  const body = await readBoundedJsonRequest(request, 2000)
  if (!body.ok) return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  
  const parsed = verifySchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid verification data.' }, { status: 400 })
  
  if (!parsed.data.confirm) return NextResponse.json({ error: 'Age confirmation required.' }, { status: 400 })
  
  const ipHash = getClientIpHash(request)
  const userAgent = request.headers.get('user-agent') || 'unknown'
  
  await verifyAgeConsent(user.id, {
    purpose: parsed.data.purpose,
    ipHash,
    userAgent,
  })
  
  return NextResponse.json({ success: true, message: 'Age verification recorded.' })
}
```

- [ ] **Step 6: Implement `src/components/media/AgeGateModal.tsx`**

Client component:
- Props: `open`, `onClose`, `onVerify`
- Renders modal with:
  - Title: "Age Verification Required"
  - Purpose selector (radio): Research / Educational / Personal
  - Checkbox: "I confirm I am 18 years or older"
  - Button: "Verify & Continue" (disabled until checkbox checked)
  - Calls `onVerify(purpose)` on submit
- Uses existing `Button`, `Input` components, Heroicons

- [ ] **Step 7: Implement `src/components/media/AgeGateBanner.tsx`**

Inline banner component:
- Props: `rating` ('mature' | 'adult'), `onVerifyClick`
- Renders amber/red banner with warning icon
- Text: "18+ Content Hidden — This result is rated {rating}. Click to verify age and view."
- Button: "Verify Age" → calls `onVerifyClick`

- [ ] **Step 8: Run test to verify it passes**

Run: `npm test -- tests/lib/age-verification.test.ts`
Expected: PASS

- [ ] **Step 9: Commit**

```bash
git add prisma/schema.prisma src/lib/age-verification.ts src/app/api/media/age-verify/ src/components/media/AgeGateModal.tsx src/components/media/AgeGateBanner.tsx
git commit -m "feat(media): add age verification system with audit logging"
```

---

### Task 3: Video Search Tab with Age Gate

**Files:**
- Create: `src/app/workspace/media/video-search/page.tsx`
- Create: `src/app/workspace/media/video-search/VideoSearchClient.tsx`
- Create: `src/lib/media-providers/video-search.ts`
- Create: `src/app/api/media/video-search/route.ts`
- Modify: `src/lib/media-providers/types.ts` (add video search types)

**Interfaces:**
- Consumes: `AgeGateBanner`, `AgeGateModal`, `verifyAgeConsent`, `hasAgeConsent`, `MediaProviderSelector`
- Produces: `VideoSearchClient` component, `/api/media/video-search` endpoint, video search providers (YouTube, Vimeo, Dailymotion)

- [ ] **Step 1: Write failing test for video search API**

```typescript
// tests/api/media/video-search.test.ts
import { POST } from '@/app/api/media/video-search/route'
import { getPrisma } from '@/lib/prisma'

test('returns filtered results for normal user with safeSearch=moderate', async () => {
  // Mock provider responses, test safeSearch filtering
  const request = new Request('http://localhost/api/media/video-search', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'origin': 'http://localhost' },
    body: JSON.stringify({ query: 'test', safeSearch: 'moderate' }),
  })
  const response = await POST(request)
  const data = await response.json()
  expect(response.status).toBe(200)
  expect(data.results.every((r: any) => r.contentRating !== 'adult')).toBe(true)
})

test('returns all results for owner with safeSearch=off', async () => {
  // Mock owner user, test safeSearch=off
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/api/media/video-search.test.ts`
Expected: FAIL

- [ ] **Step 3: Add types to `src/lib/media-providers/types.ts`**

```typescript
// src/lib/media-providers/types.ts
export interface VideoSearchRequest {
  query: string
  safeSearch?: 'strict' | 'moderate' | 'off'
  maxResults?: number
  duration?: 'short' | 'medium' | 'long'
  quality?: 'any' | 'hd' | '4k'
  source?: 'youtube' | 'vimeo' | 'dailymotion' | 'all'
  pageToken?: string
}

export interface VideoSearchResult {
  id: string
  title: string
  description: string
  thumbnailUrl: string
  videoUrl: string
  embedUrl?: string
  duration: number
  viewCount: number
  publishedAt: string
  channelTitle: string
  channelUrl: string
  contentRating: 'general' | 'mature' | 'adult'
  source: string
}

export interface VideoSearchProvider {
  key: string
  name: string
  search(request: VideoSearchRequest): Promise<{ results: VideoSearchResult[]; nextPageToken?: string }>
}
```

- [ ] **Step 4: Implement `src/lib/media-providers/video-search.ts`**

Providers: YouTube (via YouTube Data API v3), Vimeo, Dailymotion
- Normalize responses to `VideoSearchResult`
- Map provider-specific content ratings to `general|mature|adult`
- Support pagination via `pageToken`

- [ ] **Step 5: Implement `src/app/api/media/video-search/route.ts`**

```typescript
// POST handler
// - Auth + rate limit (30/min)
// - Determine safeSearch default: 'moderate' for normal users, 'off' for owner/admin with age consent
// - Call provider.search()
// - Filter results by contentRating if safeSearch !== 'off'
// - Return { results, nextPageToken }
```

- [ ] **Step 6: Implement `src/app/workspace/media/video-search/page.tsx`**

Server component: auth check, load initial models (optional), render `VideoSearchClient`

- [ ] **Step 7: Implement `src/app/workspace/media/video-search/VideoSearchClient.tsx`**

Client component with:
- Search form: query input, filter chips (source, duration, quality, safeSearch toggle for owner)
- Results grid: video cards with thumbnail, title, channel, duration, views, contentRating badge
- AgeGateBanner on mature/adult results for users without consent
- Click result → inline player (YouTube embed, Vimeo player) or external link
- Pagination (load more)
- Local history in localStorage

- [ ] **Step 8: Run test to verify it passes**

Run: `npm test -- tests/api/media/video-search.test.ts`
Expected: PASS

- [ ] **Step 9: Commit**

```bash
git add src/app/workspace/media/video-search/ src/lib/media-providers/video-search.ts src/app/api/media/video-search/ src/lib/media-providers/types.ts
git commit -m "feat(media): add video search tab with age-gated results"
```

---

### Task 4: Media Provider Registry & Model API Extensions

**Files:**
- Create: `src/lib/media-providers/index.ts`
- Create: `src/lib/media-providers/types.ts` (extend)
- Modify: `src/app/api/models/route.ts` (add `type=audio`, `type=animation`)

**Interfaces:**
- Consumes: Video search, audio generation, animation generation provider modules
- Produces: `getMediaProvider(key)`, `listMediaProviders()`, `listModelsByType(type)` functions

- [ ] **Step 1: Write failing test for model API extensions**

```typescript
// tests/api/models.test.ts
test('GET /api/models?type=audio returns audio models', async () => {
  const response = await GET(new Request('http://localhost/api/models?type=audio'))
  expect(response.status).toBe(200)
  const data = await response.json()
  expect(data.models.every((m: any) => m.capabilities?.audioGeneration)).toBe(true)
})

test('GET /api/models?type=animation returns animation models', async () => {
  // similar
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/api/models.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `src/lib/media-providers/index.ts`**

```typescript
// Registry pattern like image-providers.ts
export async function getMediaProvider(key: string) { ... }
export function listMediaProviders() { ... }
export function listModelsByType(type: 'video' | 'audio' | 'animation' | 'image' | 'video-search') { ... }
```

- [ ] **Step 4: Modify `src/app/api/models/route.ts`**

Add handling for `type=audio` and `type=animation` query params:
- Filter `AIModel` where `capabilities.audioGeneration == true` or `capabilities.animationGeneration == true`
- Include provider info, capabilities

- [ ] **Step 5: Run test to verify it passes**

Run: `npm test -- tests/api/models.test.ts`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/lib/media-providers/index.ts src/lib/media-providers/types.ts src/app/api/models/route.ts
git commit -m "feat(media): add media provider registry and extend models API"
```

---

### Task 5: Audio Generation Tab & API

**Files:**
- Create: `src/app/workspace/media/audio-gen/page.tsx`
- Create: `src/app/workspace/media/audio-gen/AudioStudioClient.tsx`
- Create: `src/lib/media-providers/audio-generation.ts`
- Create: `src/app/api/media/audio/generate/route.ts`
- Modify: `src/lib/access-control.ts` (add `isAudioModelEntitled`, `hasAudioEntitlement`)

**Interfaces:**
- Consumes: `MediaProviderSelector`, `AudioPlayer` (Task 7), age verification (optional), access control
- Produces: `AudioStudioClient`, `/api/media/audio/generate` SSE endpoint, audio providers (Suno, Udio, ElevenLabs, Mubert)

- [ ] **Step 1: Write failing test for audio generation API**

```typescript
// tests/api/media/audio-generate.test.ts
test('rejects user without audio entitlement with 403', async () => {
  const request = new Request('http://localhost/api/media/audio/generate', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'origin': 'http://localhost' },
    body: JSON.stringify({ prompt: 'upbeat pop song', duration: 30 }),
  })
  const response = await POST(request)
  expect(response.status).toBe(403)
})

test('streams SSE events for valid request', async () => {
  // Mock provider, test phase/progress/complete events
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/api/media/audio-generate.test.ts`
Expected: FAIL

- [ ] **Step 3: Add audio entitlement checks to `src/lib/access-control.ts`**

```typescript
export function hasAudioEntitlement(featureEntitlements: unknown): boolean {
  return hasFeatureEntitlement(featureEntitlements, 'audio')
}

export function isAudioModelEntitled(featureEntitlements: unknown, modelKey: string): boolean {
  return hasAudioEntitlement(featureEntitlements) && isModelEntitled(featureEntitlements, modelKey)
}
```

- [ ] **Step 4: Add audio types to `src/lib/media-providers/types.ts`**

```typescript
export interface AudioGenerateRequest {
  prompt: string
  modelId?: string
  duration?: number
  format?: 'mp3' | 'wav' | 'ogg' | 'flac'
  streaming?: boolean
  lyrics?: string
  genre?: string
  mood?: string
  vocals?: boolean
}

export interface AudioGenerateResponse {
  urls: string[]
  revisedPrompt?: string
  metadata: { duration: number; format: string; size: string; sampleRate: number; bitrate: number }
}

export interface AudioProvider {
  key: string
  name: string
  generateVideo?: never
  generateAudio(request: AudioGenerateRequest, signal: AbortSignal): Promise<AudioGenerateResponse>
}
```

- [ ] **Step 5: Implement `src/lib/media-providers/audio-generation.ts`**

Providers: Suno API, Udio API, ElevenLabs Music, Mubert
- Each implements `AudioProvider` interface
- Handle streaming vs direct URL responses
- Normalize to `AudioGenerateResponse`

- [ ] **Step 6: Implement `src/app/api/media/audio/generate/route.ts`**

SSE endpoint following `/api/video/generate/route.ts` pattern:
- Auth + platform access + audio entitlement + model entitlement
- Rate limit: 10/hour
- Validate request with Zod schema
- Select model (explicit or auto)
- Stream provider.generateAudio() with phase events
- Return `complete` with URLs + metadata

- [ ] **Step 7: Implement `src/app/workspace/media/audio-gen/page.tsx`**

Server component: auth, load audio models, render `AudioStudioClient`

- [ ] **Step 8: Implement `src/app/workspace/media/audio-gen/AudioStudioClient.tsx`**

Client component:
- Prompt textarea + lyrics input (optional)
- Genre/mood selectors
- Model picker (MediaProviderSelector)
- Settings: duration slider (5-300s), format dropdown, seed input, vocals toggle
- Generate button → shows AudioPlayer (Task 7) with results
- History panel (localStorage)

- [ ] **Step 9: Run test to verify it passes**

Run: `npm test -- tests/api/media/audio-generate.test.ts`
Expected: PASS

- [ ] **Step 10: Commit**

```bash
git add src/app/workspace/media/audio-gen/ src/lib/media-providers/audio-generation.ts src/app/api/media/audio/generate/ src/lib/access-control.ts src/lib/media-providers/types.ts
git commit -m "feat(media): add audio generation tab with Suno/Udio/ElevenLabs providers"
```

---

### Task 6: Install Audio Dependencies

**Files:**
- Modify: `package.json`

- [ ] **Step 1: Add dependencies**

```bash
npm install wavesurfer.js@^7.x hls.js@^1.x
npm install -D @types/wavesurfer.js@^6.x
```

- [ ] **Step 2: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore: add wavesurfer.js and hls.js for audio playback"
```

---

### Task 7: Audio Player Component

**Files:**
- Create: `src/app/workspace/media/audio-gen/AudioPlayer.tsx`

**Interfaces:**
- Consumes: `wavesurfer.js`, `hls.js`
- Produces: `AudioPlayer` component with waveform, play/pause, seek, volume, download

- [ ] **Step 1: Write failing test for AudioPlayer**

```typescript
// tests/components/media/AudioPlayer.test.tsx
test('renders waveform and plays audio on click', () => {
  render(<AudioPlayer src="https://example.com/song.mp3" format="mp3" />)
  expect(screen.getByRole('button', { name: /play/i })).toBeInTheDocument()
  // WaveSurfer initialization tested via integration
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/components/media/AudioPlayer.test.tsx`
Expected: FAIL

- [ ] **Step 3: Implement `src/app/workspace/media/audio-gen/AudioPlayer.tsx`**

```tsx
'use client'
import { useEffect, useRef, useState } from 'react'
import WaveSurfer from 'wavesurfer.js'
import Hls from 'hls.js'
import { ArrowDownTrayIcon, PlayIcon, PauseIcon, VolumeUpIcon, VolumeXIcon } from '@heroicons/react/24/outline'

interface AudioPlayerProps {
  src: string
  format: 'mp3' | 'wav' | 'ogg' | 'flac' | 'hls'
  metadata?: { duration: number; size: string; bitrate: number }
  onDownload?: () => void
}

export function AudioPlayer({ src, format, metadata, onDownload }: AudioPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const wavesurferRef = useRef<WaveSurfer | null>(null)
  const [playing, setPlaying] = useState(false)
  const [muted, setMuted] = useState(false)
  const [volume, setVolume] = useState(1)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  
  useEffect(() => {
    if (!containerRef.current) return
    
    const ws = WaveSurfer.create({
      container: containerRef.current,
      waveColor: 'rgb(99 102 241)', // primary
      progressColor: 'rgb(79 70 229)',
      cursorColor: 'rgb(99 102 241)',
      barWidth: 2,
      barRadius: 2,
      height: 80,
      responsive: true,
      url: format === 'hls' ? undefined : src,
      backend: format === 'hls' ? 'MediaElement' : 'WebAudio',
    })
    
    if (format === 'hls' && Hls.isSupported()) {
      const hls = new Hls()
      hls.loadSource(src)
      hls.attachMedia(ws.getMediaElement()!)
      hls.on(Hls.Events.MANIFEST_PARSED, () => ws.play())
    }
    
    ws.on('ready', () => setDuration(ws.getDuration()))
    ws.on('audioprocess', () => setCurrentTime(ws.getCurrentTime()))
    ws.on('play', () => setPlaying(true))
    ws.on('pause', () => setPlaying(false))
    ws.on('finish', () => setPlaying(false))
    ws.on('volume', (v) => { setVolume(v); setMuted(v === 0) })
    
    wavesurferRef.current = ws
    return () => { ws.destroy(); wavesurferRef.current = null }
  }, [src, format])
  
  const togglePlay = () => wavesurferRef.current?.playPause()
  const seek = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = containerRef.current!.getBoundingClientRect()
    const percent = (e.clientX - rect.left) / rect.width
    wavesurferRef.current?.seekTo(percent)
  }
  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = parseFloat(e.target.value)
    wavesurferRef.current?.setVolume(v)
  }
  const handleMuteToggle = () => wavesurferRef.current?.setMute(!muted)
  const handleDownload = async () => {
    try {
      const response = await fetch(src)
      const blob = await response.blob()
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = `omniai-audio-${Date.now()}.${format === 'hls' ? 'mp3' : format}`
      link.click()
      URL.revokeObjectURL(link.href)
    } catch {
      window.open(src, '_blank')
    }
    onDownload?.()
  }
  
  const formatTime = (t: number) => `${Math.floor(t/60)}:${String(Math.floor(t%60)).padStart(2,'0')}`
  
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div ref={containerRef} className="cursor-pointer select-none" onClick={seek} role="slider" aria-label="Seek" tabIndex={0} />
      <div className="mt-3 flex items-center gap-3">
        <button onClick={togglePlay} className="btn-ghost btn-icon h-10 w-10" aria-label={playing ? 'Pause' : 'Play'}>
          {playing ? <PauseIcon className="h-5 w-5" /> : <PlayIcon className="h-5 w-5" />}
        </button>
        <div className="flex-1 flex items-center gap-2 text-sm text-text-secondary">
          <span>{formatTime(currentTime)}</span>
          <span>/</span>
          <span>{formatTime(duration) || '--:--'}</span>
        </div>
        <button onClick={handleMuteToggle} className="btn-ghost btn-icon h-8 w-8" aria-label={muted ? 'Unmute' : 'Mute'}>
          {muted ? <VolumeXIcon className="h-5 w-5" /> : <VolumeUpIcon className="h-5 w-5" />}
        </button>
        <input type="range" min="0" max="1" step="0.1" value={volume} onChange={handleVolumeChange} className="w-24 h-2 accent-primary" aria-label="Volume" />
        {onDownload && (
          <button onClick={handleDownload} className="btn-outline btn-sm gap-1.5">
            <ArrowDownTrayIcon className="h-4 w-4" />
            <span>Download</span>
          </button>
        )}
        {metadata && (
          <span className="text-xs text-text-tertiary ml-auto">
            {metadata.format?.toUpperCase()} • {metadata.bitrate ? `${Math.round(metadata.bitrate/1000)}kbps` : ''} • {metadata.size}
          </span>
        )}
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- tests/components/media/AudioPlayer.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/app/workspace/media/audio-gen/AudioPlayer.tsx
git commit -m "feat(media): add AudioPlayer component with WaveSurfer waveform and HLS support"
```

---

### Task 8: Update AudioStudioClient to use AudioPlayer

**Files:**
- Modify: `src/app/workspace/media/audio-gen/AudioStudioClient.tsx`

- [ ] **Step 1: Import and use AudioPlayer in generation complete state**

Replace placeholder with `<AudioPlayer src={currentAudio.url} format={currentAudio.metadata.format} metadata={currentAudio.metadata} onDownload={trackDownload} />`

- [ ] **Step 2: Test manually** (visual verification)

- [ ] **Step 3: Commit**

```bash
git add src/app/workspace/media/audio-gen/AudioStudioClient.tsx
git commit -m "feat(media): integrate AudioPlayer into Audio Studio"
```

---

### Task 9: Animation Generation Tab & API

**Files:**
- Create: `src/app/workspace/media/animation-gen/page.tsx`
- Create: `src/app/workspace/media/animation-gen/AnimationStudioClient.tsx`
- Create: `src/lib/media-providers/animation-generation.ts`
- Create: `src/app/api/media/animation/generate/route.ts`
- Modify: `src/lib/access-control.ts` (add animation entitlements)

**Interfaces:**
- Consumes: `MediaProviderSelector`, existing `VideoStudio` video player, access control
- Produces: `AnimationStudioClient`, `/api/media/animation/generate` SSE endpoint, animation providers (Runway, Luma, Pika, Kling)

- [ ] **Step 1: Write failing test for animation generation API**

```typescript
// tests/api/media/animation-generate.test.ts
test('rejects user without animation entitlement with 403', async () => { ... })
test('accepts resolution=4k fps=60 parameters', async () => { ... })
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/api/media/animation-generate.test.ts`
Expected: FAIL

- [ ] **Step 3: Add animation entitlement checks to `src/lib/access-control.ts`**

```typescript
export function hasAnimationEntitlement(featureEntitlements: unknown): boolean {
  return hasFeatureEntitlement(featureEntitlements, 'animation')
}

export function isAnimationModelEntitled(featureEntitlements: unknown, modelKey: string): boolean {
  return hasAnimationEntitlement(featureEntitlements) && isModelEntitled(featureEntitlements, modelKey)
}
```

- [ ] **Step 4: Add animation types to `src/lib/media-providers/types.ts`**

```typescript
export interface AnimationGenerateRequest {
  prompt: string
  modelId?: string
  duration?: number
  fps?: 24 | 30 | 60
  resolution?: '720p' | '1080p' | '4k'
  style?: 'photorealistic' | 'anime' | '3d' | '2d' | 'motion-graphics' | 'cinematic'
  aspectRatio?: '16:9' | '9:16' | '1:1' | '4:3' | '21:9'
  seed?: number
  n?: number
}

export interface AnimationGenerateResponse {
  urls: string[]
  revisedPrompt?: string
  metadata: { duration: number; fps: number; resolution: string; format: string; size: string }
}

export interface AnimationProvider {
  key: string
  name: string
  generateAnimation(request: AnimationGenerateRequest, signal: AbortSignal): Promise<AnimationGenerateResponse>
}
```

- [ ] **Step 5: Implement `src/lib/media-providers/animation-generation.ts`**

Providers: Runway Gen-3 Alpha, Luma Dream Machine, Pika 1.0, Kling
- Each implements `AnimationProvider` interface
- Map style/resolution/fps to provider-specific parameters
- Normalize to `AnimationGenerateResponse`

- [ ] **Step 6: Implement `src/app/api/media/animation/generate/route.ts`**

SSE endpoint following video/audio pattern:
- Auth + platform access + animation entitlement + model entitlement
- Rate limit: 10/hour
- Validate with Zod schema (duration 3-60, fps enum, resolution enum, style enum, aspectRatio enum)
- Stream provider.generateAnimation()
- Return complete with URLs + metadata

- [ ] **Step 7: Implement `src/app/workspace/media/animation-gen/page.tsx`**

Server component: auth, load animation models, render `AnimationStudioClient`

- [ ] **Step 8: Implement `src/app/workspace/media/animation-gen/AnimationStudioClient.tsx`**

Client component (similar to VideoStudio but with animation-specific controls):
- Prompt textarea with style presets (buttons for photorealistic, anime, 3d, 2d, motion-graphics, cinematic)
- Model picker (MediaProviderSelector)
- Settings grid: Duration (3-60s), FPS (24/30/60), Resolution (720p/1080p/4k), Aspect Ratio, Style, Seed, Count (1-4)
- Generate button → video preview with thumbnails for batch
- Download, copy URL, copy revised prompt
- History panel

- [ ] **Step 9: Run test to verify it passes**

Run: `npm test -- tests/api/media/animation-generate.test.ts`
Expected: PASS

- [ ] **Step 10: Commit**

```bash
git add src/app/workspace/media/animation-gen/ src/lib/media-providers/animation-generation.ts src/app/api/media/animation/generate/ src/lib/access-control.ts src/lib/media-providers/types.ts
git commit -m "feat(media): add animation generation tab with Runway/Luma/Pika/Kling providers"
```

---

### Task 10: Integrate Existing Video Studio into Media Studio

**Files:**
- Modify: `src/app/workspace/media/video-gen/page.tsx` (new, thin wrapper)
- Modify: `src/app/workspace/video/page.tsx` (add redirect or keep both)
- Modify: `src/components/VideoStudio.tsx` (ensure it works as tab panel)

**Interfaces:**
- Consumes: Existing VideoStudio component, video models
- Produces: Video Gen tab in Media Studio

- [ ] **Step 1: Create `src/app/workspace/media/video-gen/page.tsx`**

Thin wrapper that loads video models and renders `<VideoStudio models={models} />`

- [ ] **Step 2: Update MediaStudioClient to lazy-load VideoStudio for video-gen tab**

- [ ] **Step 3: Test both `/workspace/video` and `/workspace/media?tab=video-gen` work**

- [ ] **Step 4: Commit**

```bash
git add src/app/workspace/media/video-gen/ src/app/workspace/media/MediaStudioClient.tsx
git commit -m "feat(media): integrate Video Studio into Media Studio tabs"
```

---

### Task 11: Integrate Existing Image Studio into Media Studio

**Files:**
- Create: `src/app/workspace/media/image-gen/page.tsx` (thin wrapper)
- Modify: `src/app/workspace/image/page.tsx` (keep both)
- Locate and reuse existing ImageStudio component

**Interfaces:**
- Consumes: Existing ImageStudio component, image models
- Produces: Image Gen tab in Media Studio

- [ ] **Step 1: Find existing ImageStudio component**

```bash
find /Users/aryanchauhan/multi\ ap/src -name "*ImageStudio*" -type f
```

- [ ] **Step 2: Create `src/app/workspace/media/image-gen/page.tsx`**

Thin wrapper rendering existing ImageStudio

- [ ] **Step 3: Update MediaStudioClient lazy loading**

- [ ] **Step 4: Commit**

```bash
git add src/app/workspace/media/image-gen/ src/app/workspace/media/MediaStudioClient.tsx
git commit -m "feat(media): integrate Image Studio into Media Studio tabs"
```

---

### Task 12: Polish, Integration Tests, Documentation

**Files:**
- Create: `tests/e2e/media-studio.spec.ts` (Playwright)
- Modify: `README.md` or `docs/` (add Media Studio docs)

**Tests to add:**
- E2E: Full flow — sign in → Media Studio → Video Search (age gate) → Audio Gen → Animation Gen
- E2E: Owner bypasses age gate
- E2E: Audio generation → waveform plays → MP3 downloads
- E2E: Animation generation → 4K video plays → downloads
- Unit: Age verification audit log integrity
- Unit: Rate limiting on all media endpoints

- [ ] **Step 1: Write E2E test skeleton**

```typescript
// tests/e2e/media-studio.spec.ts
import { test, expect } from '@playwright/test'

test.describe('Media Studio', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/auth/signin')
    // ... sign in
  })
  
  test('video search shows age gate for adult content', async ({ page }) => {
    await page.goto('/workspace/media')
    await page.click('tab:has-text("Video Search")')
    await page.fill('input[placeholder*="Search"]', 'explicit content')
    await page.click('button:has-text("Search")')
    await expect(page.locator('text=18+ Content Hidden')).toBeVisible()
  })
  
  test('audio generation plays and downloads', async ({ page }) => {
    // ...
  })
  
  test('animation generation produces 4K video', async ({ page }) => {
    // ...
  })
})
```

- [ ] **Step 2: Run E2E tests**

```bash
npm run test:e2e -- tests/e2e/media-studio.spec.ts
```

- [ ] **Step 3: Update documentation**

Add Media Studio section to `DEVELOPMENT_STATUS.md` or create `docs/media-studio.md`

- [ ] **Step 4: Final commit**

```bash
git add tests/e2e/media-studio.spec.ts docs/media-studio.md
git commit -m "feat(media): add E2E tests and documentation for Media Studio"
```

---

## Execution Recommendation

**Recommendation: Subagent-driven development**

Because:
- 12 tasks with clear interfaces between them
- Each task has independently testable deliverables
- Audio/Video/Animation providers are independent and can be developed in parallel
- High cost of shipped mistake (age gate bypass, payment entitlement bugs)
- Fresh reviewer per task catches interface mismatches early

**Next step:** Review this plan. If approved, invoke `superpowers:subagent-driven-development` to begin Task 1.