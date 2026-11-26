# Media Studio Implementation Design

> **Feature:** Comprehensive Media Studio workspace section with Video Search, Audio Generation, Animation Generation, and high-quality media tools
> **Date:** 2026-11-22
> **Status:** Approved for Implementation

---

## 🎯 Intent & Why

Add a unified **Media Studio** (`/workspace/media`) to OmniAI Studio that consolidates all creative media capabilities:
- **Video Search** — Search any video worldwide with age verification (18+ gating)
- **Video Generation** — Existing Video Studio, integrated
- **Audio Generation** — AI song/music generation with MP3 download & live streaming
- **Animation Generation** — High-quality animation/video generation (Runway, Luma, Pika, Kling, etc.)
- **Image Generation** — Existing Image Studio, integrated

**Why now:** Users want a single creative hub. Current Video Studio and Image Studio are isolated. Audio/animation are missing entirely. Age-gated video search is a unique differentiator.

---

## 🎯 Goals

| Goal | Success Metric |
|------|----------------|
| Unified creative workspace | Single `/workspace/media` route with tabbed navigation |
| Video search with age gate | Search any video; 18+ content blocked for normal users, accessible to owner/admin with consent |
| Audio generation | Generate songs via Suno/Udio/ElevenLabs; download MP3; live stream playback |
| Animation generation | Generate high-quality animations (4K, 60fps) via Runway/Luma/Pika/Kling |
| Owner/admin research access | Explicit consent modal for 18+ content; audit trail |

---

## 🚫 Non-Goals

- Real-time collaborative editing
- Video/audio editing timeline (trim, merge, effects)
- Custom model training
- Mobile app (web only for now)
- Offline/downloadable models (cloud providers only)

---

## ⚠️ Anti-Goals (What Would Make This Fail)

- Cluttered single-page UI mixing all media types
- No age verification → legal/compliance risk
- Audio generation without streaming/download
- Animation generation limited to low quality (<720p)
- Breaking existing Video Studio/Image Studio routes

---

## 🔒 Constraints

| Constraint | Value |
|------------|-------|
| Framework | Next.js 15 App Router, React 19, TypeScript |
| Styling | Tailwind CSS, existing design tokens (`--primary`, `--border`, etc.) |
| Auth | NextAuth.js, existing `isOwnerAccount`, `hasFeatureEntitlement` |
| Database | Prisma + PostgreSQL, existing `User`, `AIModel`, `Provider` models |
| Providers | Extend `image-providers.ts` pattern for audio/video/animation |
| Streaming | SSE for generation progress (existing pattern) |
| Rate limiting | Existing `consumeRateLimit` utility |
| Age verification | New `ageVerified` field on User, consent modal, audit log |

---

## 🏗️ Architecture (Approach B: New Media Studio Section)

```
src/
├── app/
│   └── workspace/
│       └── media/
│           ├── page.tsx                    # Server component - auth, data loading
│           ├── MediaStudioClient.tsx       # Client shell - tabs, layout
│           ├── video-search/
│           │   ├── page.tsx                # Server component
│           │   └── VideoSearchClient.tsx   # Client - search UI, results, age gate
│           ├── video-gen/                  # Refactored VideoStudio
│           ├── audio-gen/
│           │   ├── page.tsx
│           │   ├── AudioStudioClient.tsx
│           │   └── AudioPlayer.tsx         # Waveform, streaming, download
│           ├── animation-gen/
│           │   ├── page.tsx
│           │   └── AnimationStudioClient.tsx
│           └── image-gen/                  # Refactored ImageStudio
├── components/
│   ├── media/
│   │   ├── MediaStudioTabs.tsx             # Tab navigation
│   │   ├── AgeGateModal.tsx                # 18+ consent modal
│   │   ├── AgeGateBanner.tsx               # Inline warning banner
│   │   └── MediaProviderSelector.tsx       # Unified model/provider picker
│   └── ui/                                 # Existing UI components
├── lib/
│   ├── media-providers/
│   │   ├── index.ts                        # Provider registry
│   │   ├── video-search.ts                 # Video search providers (YouTube, Vimeo, etc.)
│   │   ├── audio-generation.ts             # Audio providers (Suno, Udio, ElevenLabs, Mubert)
│   │   ├── animation-generation.ts         # Animation providers (Runway, Luma, Pika, Kling)
│   │   └── types.ts                        # Shared types
│   ├── age-verification.ts                 # Age gate logic, consent, audit
│   └── access-control.ts                   # Existing - extend with media entitlements
├── app/api/
│   ├── media/
│   │   ├── video-search/route.ts           # Video search API
│   │   ├── audio/generate/route.ts         # Audio generation API (SSE)
│   │   ├── animation/generate/route.ts     # Animation generation API (SSE)
│   │   └── age-verify/route.ts             # Age verification endpoint
│   └── models/route.ts                     # Existing - extend with audio/animation models
```

---

## 🔑 Key Interfaces

### Media Types
```typescript
type MediaTab = 'video-search' | 'video-gen' | 'audio-gen' | 'animation-gen' | 'image-gen'

interface MediaProvider {
  key: string
  name: string
  capabilities: {
    videoSearch?: boolean
    videoGeneration?: boolean
    audioGeneration?: boolean
    animationGeneration?: boolean
    imageGeneration?: boolean
  }
  models: MediaModel[]
}

interface MediaModel {
  id: string
  displayName: string
  providerModelId: string
  providerKey: string
  capabilities: {
    videoSearch?: boolean
    videoGeneration?: { maxDuration: number; maxResolution: string; formats: string[] }
    audioGeneration?: { maxDuration: number; formats: string[]; streaming: boolean }
    animationGeneration?: { maxDuration: number; maxResolution: string; fps: number[]; styles: string[] }
    imageGeneration?: boolean
  }
}
```

### Audio Generation
```typescript
interface AudioGenerateRequest {
  prompt: string
  modelId?: string
  duration?: number          // 5-300 seconds
  format?: 'mp3' | 'wav' | 'ogg' | 'flac'
  streaming?: boolean        // HLS/DASH for live playback
  lyrics?: string            // Optional lyrics for vocal tracks
  genre?: string
  mood?: string
  vocals?: boolean           // true = with vocals, false = instrumental
}

interface AudioGenerateResponse {
  urls: string[]             // Direct URLs or HLS manifest
  revisedPrompt?: string
  metadata: {
    duration: number
    format: string
    size: string
    sampleRate: number
    bitrate: number
  }
}
```

### Animation Generation
```typescript
interface AnimationGenerateRequest {
  prompt: string
  modelId?: string
  duration?: number          // 3-60 seconds
  fps?: 24 | 30 | 60
  resolution?: '720p' | '1080p' | '4k'
  style?: 'photorealistic' | 'anime' | '3d' | '2d' | 'motion-graphics' | 'cinematic'
  aspectRatio?: '16:9' | '9:16' | '1:1' | '4:3' | '21:9'
  seed?: number
  n?: number                 // 1-4 variations
}

interface AnimationGenerateResponse {
  urls: string[]
  revisedPrompt?: string
  metadata: {
    duration: number
    fps: number
    resolution: string
    format: string
    size: string
  }
}
```

### Video Search
```typescript
interface VideoSearchRequest {
  query: string
  safeSearch?: 'strict' | 'moderate' | 'off'    // Default: 'moderate' for normal users
  maxResults?: number                            // Default: 20
  duration?: 'short' | 'medium' | 'long'         // <4min, 4-20min, >20min
  quality?: 'any' | 'hd' | '4k'
  source?: 'youtube' | 'vimeo' | 'dailymotion' | 'all'
  pageToken?: string                             // Pagination
}

interface VideoSearchResult {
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
  contentRating: 'general' | 'mature' | 'adult'  // For age gating
  source: string
}
```

### Age Verification
```typescript
interface AgeVerificationState {
  verified: boolean
  verifiedAt?: Date
  consentGiven: boolean
  consentAt?: Date
  purpose: 'research' | 'personal' | 'educational'
  ipHash?: string
}

interface AgeGateConfig {
  requireForRatings: ('mature' | 'adult')[]
  bypassRoles: ('SUPER_ADMIN' | 'ADMIN')[]
  consentRequired: boolean
  auditLog: boolean
}
```

---

## 📡 API Endpoints

| Endpoint | Method | Auth | Rate Limit | Description |
|----------|--------|------|------------|-------------|
| `/api/media/video-search` | POST | User | 30/min | Search videos with safe search |
| `/api/media/audio/generate` | POST | User + audio entitlement | 10/hr | Generate audio (SSE) |
| `/api/media/animation/generate` | POST | User + animation entitlement | 10/hr | Generate animation (SSE) |
| `/api/media/age-verify` | POST | User | 5/min | Record age verification consent |
| `/api/models?type=audio` | GET | User | 60/min | List audio models |
| `/api/models?type=animation` | GET | User | 60/min | List animation models |

---

## 🎨 UI/UX Design

### Media Studio Shell
- **Tabs**: Video Search | Video Gen | Audio Gen | Animation Gen | Image Gen
- **Persistent header**: Tab bar + user tier badge + global search (cmd+k)
- **Responsive**: Sidebar collapses on mobile, tabs scroll horizontally

### Video Search Tab
- **Search bar**: Large, prominent, with filter chips (Source, Duration, Quality, Safe Search)
- **Results grid**: Video cards with thumbnail, title, channel, duration, view count, content rating badge
- **Age gate**: 
  - Normal users: "18+ Content Hidden" banner on mature/adult results; click → AgeGateModal
  - Owner/Admin: Consent modal once per session → full access
- **Player**: Inline embed (YouTube/Vimeo player) or external link

### Audio Generation Tab
- **Prompt area**: Large textarea with lyric input option, genre/mood selectors
- **Model picker**: Provider + model dropdown with capability badges (streaming, vocals, max duration)
- **Settings**: Duration slider, format selector, seed input
- **Player**: Custom waveform visualizer, play/pause, seek, volume, download MP3 button
- **History**: Local storage of recent generations with re-play

### Animation Generation Tab
- **Prompt area**: Textarea with style presets (photorealistic, anime, 3d, 2d, motion-graphics, cinematic)
- **Model picker**: Provider + model with resolution/fps/duration badges
- **Settings**: Duration, FPS, Resolution, Aspect Ratio, Style, Seed, Count
- **Preview**: Video player with loop, download, metadata overlay
- **Batch**: Thumbnail strip for multiple variations

---

## 🔐 Age Verification Flow

```
User searches "explicit content"
       │
       ▼
┌──────────────────┐
│ Results include  │
│ contentRating    │
│ = 'adult'        │
└────────┬─────────┘
         │
         ▼
┌────────────────────────────────────┐
│ User.role = SUPER_ADMIN/ADMIN?     │
└────────┬───────────────────────────┘
         │
    ┌────┴────┐
    │         │
   Yes        No
    │         │
    ▼         ▼
┌───────┐  ┌────────────────────────┐
│ Show  │  │ Show "18+ Content      │
│ all   │  │ Hidden — Verify Age"   │
│results│  │ banner on each card    │
└───────┘  └───────────┬────────────┘
                       │
                       ▼
              ┌─────────────────┐
              │ User clicks     │
              │ "Verify Age"    │
              └────────┬────────┘
                       │
                       ▼
              ┌─────────────────────┐
              │ AgeGateModal opens  │
              │ - Purpose selector  │
              │   (research/edu)    │
              │ - Consent checkbox  │
              │ - "I am 18+" confirm│
              └────────┬────────────┘
                       │
                       ▼
              ┌─────────────────────┐
              │ POST /api/media/    │
              │ age-verify          │
              │ - Records consent   │
              │ - Sets session flag │
              │ - Audit log entry   │
              └────────┬────────────┘
                       │
                       ▼
              ┌─────────────────────┐
              │ Reload results      │
              │ with safeSearch=off │
              └─────────────────────┘
```

---

## 📊 Database Changes

### User Model (extend)
```prisma
model User {
  // ... existing fields
  ageVerified      Boolean   @default(false)
  ageVerifiedAt    DateTime?
  ageConsentGiven  Boolean   @default(false)
  ageConsentAt     DateTime?
  ageConsentPurpose String?  // 'research' | 'educational' | 'personal'
  ageConsentIpHash String?
}
```

### Audit Log (new)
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

---

## 🧪 Testing Requirements

| Area | Tests |
|------|-------|
| Age gate | Unit: `ageVerification.ts` logic; Integration: modal flow, owner bypass, audit log |
| Video search | Unit: provider normalization, safeSearch filtering; E2E: search, pagination, age gate |
| Audio generation | Unit: request validation, provider routing; Integration: SSE stream, MP3 download, waveform |
| Animation generation | Unit: request validation, provider routing; Integration: SSE stream, video preview, download |
| Media Studio shell | Component: tab switching, responsive layout, keyboard navigation |
| Access control | Unit: entitlement checks for audio/animation; Integration: 403 for unauthorized |

---

## 📦 Dependencies to Add

```json
{
  "dependencies": {
    "wavesurfer.js": "^7.x",           // Audio waveform visualization
    "hls.js": "^1.x",                   // HLS streaming for audio
    "zod": "^3.x"                       // Already present
  },
  "devDependencies": {
    "@types/wavesurfer.js": "^6.x"
  }
}
```

---

## 🚀 Rollout Plan

| Phase | Deliverable | Est. Effort |
|-------|-------------|-------------|
| 1 | Media Studio route + shell + Video Search tab + Age gate + API | 3-4 days |
| 2 | Audio Generation tab + providers (Suno, Udio, ElevenLabs) + waveform player + API | 3-4 days |
| 3 | Animation Generation tab + providers (Runway, Luma, Pika, Kling) + API | 3-4 days |
| 4 | Refactor Video Gen/Image Gen into Media Studio tabs | 1-2 days |
| 5 | Polish, tests, documentation, deployment | 1-2 days |

**Total: ~11-16 days**

---

## ✅ Approval

**Approved by:** User (via "jo tumko acha lage kro bs")
**Date:** 2026-11-22
**Next Step:** Create implementation plan → Execute