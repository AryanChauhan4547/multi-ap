---
name: omniai-motion-master
description: Master motion architecture, always-enabled policy, OS Reduce Motion override, Anti-Glass-Shatter discipline, and protected-checksum boundaries for OmniAI Studio.
---

# OmniAI Studio — Motion Master Architecture Skill

## 1. Core Architectural Mandate

OmniAI Studio uses a single, unified, always-enabled motion architecture grounded in Swiss editorial clarity (**Inter** typography, crisp `1px` `--ds-line` borders, neutral elevated surfaces `--ds-bg` / `--ds-panel` / `--ds-panel-2`) and Osmo-caliber creative development craftsmanship.

### Core Modules & Source of Truth
- **Capability & Quality Engine**: `src/lib/motion/capabilities.ts`, `src/lib/motion/types.ts`, `src/providers/MotionProvider.tsx`
- **Easing & Physics Curves**: `src/lib/motion/easings.ts`
- **GSAP Lifecycle**: `src/lib/motion/gsap-setup.ts` (`ensureGsapPlugins()`, `useGsapContext`)
- **Open/Close Presence**: `src/lib/motion/presence.ts` (`usePresenceState`)
- **Effect Registry & 1,000-Entry Manifest**: `src/lib/motion/registry.ts`, `src/lib/motion/manifest-1000.ts`
- **Workspace Route Choreography**: `src/components/motion/WorkspaceChoreographyOrchestrator.tsx`
- **Flagship Model Selector**: `src/components/model-selector.tsx`
- **WebGL2 Shader Harness**: `src/components/motion/webgl/webgl2-utils.ts`
- **Procedural Shader & Physics Composers**: `src/lib/motion/shader-composer.ts` (`MOTION-000251`–`000260`), `src/lib/motion/physics-composer.ts` (`MOTION-000261`–`000270`)
- **Universal Procedural GPU Surface**: `src/components/motion/ProceduralMotionSurface.tsx` (viewport-gated, GPU-pooled, `useMotion()`-aware, Canvas 2D & static fallbacks)
- **Visibility Gating**: `src/components/motion/useElementVisibility.ts`

### Strict S/S+-Only Quality Bar
- Every registered effect in OmniAI Studio MUST meet **S (95/100)** or **S+ (98/100)** craft standards on the path to the 100,000 S/S+ target (50,000 S+ / 50,000 S).
- **Zero A/A+ or lower entries** are permitted in registries, manifests, or new UI surfaces, and **zero duplicate aliases** may be counted.

## 2. Always-Enabled Policy & OS Reduce Motion Override

- **No Manual "Motion Lab" or "Cinematic Mode" Gate**: Motion is enabled by default on capable hardware (`preference = 'auto'`). `MotionProvider` migrates any stale persisted `'static'`/`'reduced'` flag (`omniai-motion-v2-migrated`) on first load.
- **OS `prefers-reduced-motion: reduce` Handling**:
  - In `'auto'` mode, `classifyDeviceCapabilities()` detects `prefers-reduced-motion: reduce` (e.g., macOS Accessibility `reduceMotion = 1`) and classifies the device as `'constrained'` (`recommendedQuality = 'static'`), so users who rely on OS Reduce Motion get instant, crisp static layouts with zero unexpected movement.
  - When a user explicitly overrides via `preference = 'full'` (or when QA/browser audit explicitly sets `reducedMotion: 'no-preference'`), `resolveEffectiveQuality()` returns `'full'` so motion can be experienced or audited deterministically.
  - Never silently trap capable users in `'static'` without surfacing why OS Reduce Motion paused motion, and never break layout visibility or opacity when `'static'` is active.

## 3. Anti-Glass-Shatter Overuse Rule

- **Never** use `GlassShatter` (`01`) or `WorkspaceTransitionShatter.tsx` as a universal page or route transition.
- Route transitions across `/workspace/*` MUST flow through `WorkspaceChoreographyOrchestrator.tsx`, which assigns a deterministic, non-blocking section identity per workspace (`overview` -> `spatial-iris-overview`, `chat` -> `acoustic-wave-chat`, `ai-studio` -> `prismatic-bands-ai-studio`, `research` -> `folio-spine-research`, `media` -> `optical-caustic-media`, `projects` -> `spatial-depth-projects`, `knowledge` -> `indexed-blind-knowledge`, `data-lab` -> `matrix-scanline-datalab`, `agents` -> `neural-orbit-agents`, `history` -> `chronological-ribbon-history`, `usage` -> `telemetry-bar-usage`, `premium` -> `refractive-veil-premium`, `settings` -> `precision-shutter-settings`, `admin` -> `editorial-rule-admin`).
- `GlassShatter` is strictly restricted to targeted cinematic transitions (e.g., explicit Media Studio showcase jumps) and never blocks pointer input or form focus.

## 4. Mandatory Open & Close Presence

- Every dialog, drawer, command palette, dropdown menu, popover, and tooltip that animates on open MUST also animate on close using `usePresenceState(open, exitDurationMs)` from `src/lib/motion/presence.ts`.
- Rapid open -> close -> open toggling MUST cancel pending unmount timers and RAF callbacks cleanly without visual snapping or orphaned backdrops.
- In `effectiveQuality === 'static'`, `usePresenceState` collapses `exitDurationMs` to `0` for instant, accessible dismissal.

## 5. Protected-File Boundaries & Immutable Checksums

- **Never edit** any of the 28 files listed in `docs/redesign/protected-checksums.sha256` without explicit user authorization. This includes:
  - `src/app/layout.tsx`, `tailwind.config.ts`
  - `src/app/workspace/media/video-search/page.tsx`, `src/app/workspace/video/search/*`
  - `src/components/BackNavigation.tsx`, `src/components/GoogleImageSearchPanel.tsx`, `src/components/ResearchMediaExplorer.tsx`, `src/components/media/ImageSearchGallery.tsx`
  - `src/app/api/media/image-search/route.ts`, `src/lib/image-source-registry.ts`, `src/lib/media-providers/*`
- Never rewrite `docs/redesign/protected-checksums.sha256` to mask modifications.
- Preserve Inter font loading, auth/RBAC/billing security controls, and strict isolation between general-purpose Media Studio and restricted 18+ Video Search / standalone Image Search.

## 6. Cross-Skill Routing

- For S (95/100) & S+ (98/100) craft standards and flagship interactions -> read `omniai-s-tier-animation`.
- For 60 FPS budgets, WebGL2 shaders, DPR caps, and adaptive hysteresis -> read `omniai-gpu-engineering`.
- For route/component coverage inventories and truthful counting -> read `omniai-motion-coverage`.
- For live Playwright/browser verification acceptance gates -> read `omniai-motion-browser-audit`.
