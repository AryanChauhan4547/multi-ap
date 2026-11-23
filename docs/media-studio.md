# Media Studio

A unified creative media workspace for AI-powered video, audio, animation, and image generation.

## Overview

Media Studio (`/workspace/media`) consolidates all creative media capabilities into a single tabbed interface:

| Tab | Description | Entitlement Required |
|-----|-------------|---------------------|
| **Video Search** | Search videos from YouTube, Vimeo, Dailymotion with age-gated results | None (platform access only) |
| **Video Gen** | Generate videos with multiple AI models (LTX-2.5 Fast, etc.) | `video` |
| **Audio Gen** | Generate songs/music with AI (Suno, Udio, ElevenLabs, Mubert) | `audio` |
| **Animation Gen** | High-quality animation generation (Runway, Luma, Pika, Kling) | `animation` |
| **Image Gen** | Generate images with multiple AI models | `image` |

## Features

### Video Search with Age Gate
- Search across YouTube, Vimeo, Dailymotion
- SafeSearch filtering: `strict`, `moderate`, `off`
- Content rating badges: `general`, `mature`, `adult`
- Age verification required for mature/adult content
- Owner/Admin bypass with consent modal for research purposes
- Audit logging for all age verification events

### Audio Generation
- **Providers**: Suno, Udio, ElevenLabs, Mubert
- **Formats**: MP3, WAV, OGG, FLAC
- **Streaming**: HLS support for live playback
- **Waveform Visualization**: WaveSurfer.js powered player
- **Controls**: Duration (5-300s), genre, mood, vocals toggle, lyrics input
- **Download**: Direct MP3 download with metadata

### Animation Generation
- **Providers**: Runway Gen-3 Alpha, Luma Dream Machine, Pika 1.0, Kling
- **Quality**: 720p, 1080p, 4K resolution
- **Frame Rates**: 24, 30, 60 fps
- **Styles**: Photorealistic, Anime, 3D, 2D, Motion Graphics, Cinematic
- **Aspect Ratios**: 16:9, 9:16, 1:1, 4:3, 21:9
- **Batch Generation**: 1-4 variations per request

### Access Control
- **Normal Users**: Age-gated content blocked, entitlement-based feature access
- **Owner/Admin**: Full access with explicit consent for age-restricted content
- **Audit Trail**: All age verification events logged with IP hash, user agent, purpose

## Architecture

```
src/
├── app/workspace/media/
│   ├── page.tsx                    # Main entry, loads models
│   ├── MediaStudioClient.tsx       # Tab shell with lazy loading
│   ├── MediaStudioProvider.tsx     # React context for permissions
│   ├── video-search/               # Video search tab
│   ├── video-gen/                  # Video generation (existing VideoStudio)
│   ├── audio-gen/                  # Audio generation + AudioPlayer
│   ├── animation-gen/              # Animation generation
│   └── image-gen/                  # Image generation (existing ImageStudio)
├── components/media/
│   ├── MediaStudioTabs.tsx         # Tab navigation
│   ├── MediaProviderSelector.tsx   # Unified model dropdown
│   ├── AgeGateModal.tsx            # Age verification consent
│   └── AgeGateBanner.tsx           # Inline warning banner
├── lib/
│   ├── age-verification.ts         # Age consent logic & audit
│   ├── access-control.ts           # Extended with audio/animation entitlements
│   └── media-providers/
│       ├── index.ts                # Provider registry
│       ├── video-search.ts         # YouTube/Vimeo/Dailymotion
│       ├── audio-generation.ts     # Suno/Udio/ElevenLabs/Mubert
│       ├── animation-generation.ts # Runway/Luma/Pika/Kling
│       └── types.ts                # Shared TypeScript interfaces
└── app/api/media/
    ├── video-search/route.ts       # Video search API
    ├── audio/generate/route.ts     # Audio generation (SSE)
    ├── animation/generate/route.ts # Animation generation (SSE)
    └── age-verify/route.ts         # Age verification endpoint
```

## API Endpoints

| Endpoint | Method | Auth | Rate Limit | Description |
|----------|--------|------|------------|-------------|
| `/api/media/video-search` | POST | User | 30/min | Search videos with safe search |
| `/api/media/audio/generate` | POST | User + audio | 10/hr | Generate audio (SSE) |
| `/api/media/animation/generate` | POST | User + animation | 10/hr | Generate animation (SSE) |
| `/api/media/age-verify` | POST | User | 5/min | Record age consent |
| `/api/models?type=audio` | GET | User | 60/min | List audio models |
| `/api/models?type=animation` | GET | User | 60/min | List animation models |

## Database Schema

```prisma
model User {
  // ... existing fields
  ageVerified       Boolean   @default(false)
  ageVerifiedAt     DateTime?
  ageConsentGiven   Boolean   @default(false)
  ageConsentAt      DateTime?
  ageConsentPurpose String?   // 'research' | 'educational' | 'personal'
  ageConsentIpHash  String?
}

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

## Dependencies

```json
{
  "dependencies": {
    "wavesurfer.js": "^7.x",    // Audio waveform visualization
    "hls.js": "^1.x",           // HLS streaming for audio
    "lucide-react": "^0.x"      // Icons for video search
  }
}
```

## Development

### Running Tests

```bash
# Unit tests
npm test -- tests/lib/age-verification.test.ts

# E2E tests
npm run test:e2e -- tests/e2e/media-studio.spec.ts
```

### Adding New Providers

1. Implement provider interface in `lib/media-providers/`
2. Add to provider array in `lib/media-providers/index.ts`
3. Ensure provider is configured in Admin panel

## Security

- All generation endpoints use SSE with AbortController support
- Rate limiting: 10 generations/hour per user per type
- Origin validation via `isTrustedSameOrigin`
- Age verification audit trail with IP hashing
- XSS protection in download handlers (validated HTTPS URLs only)

## Future Enhancements

- [ ] Real-time collaborative editing
- [ ] Video/audio timeline editor (trim, merge, effects)
- [ ] Custom model training workflows
- [ ] Mobile app support
- [ ] Offline/downloadable model support