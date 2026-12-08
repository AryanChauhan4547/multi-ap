---
name: omniai-motion-coverage
description: Route and component motion coverage inventory, truthful multi-stage counting discipline, protected-file exclusion rules, and realistic capacity modeling for OmniAI Studio.
---

# OmniAI Studio — Motion Coverage & Truthful Accounting Skill

## 1. Coverage Artifacts (Single Source of Truth)

- **Machine-Readable Inventory**: `docs/motion/route-component-coverage.json`
- **Human-Readable Audit**: `docs/motion/coverage-audit.md`
- **1,000-Animation Manifest**: `src/lib/motion/manifest-1000.ts` -> `docs/motion/manifest-1000.json`
- **Protected Checksum Registry**: `docs/redesign/protected-checksums.sha256` (28 immutable files)

## 2. Separate, Truthful Counting Stages

Never conflate research, planning, code existence, mounting, and live verification into a single inflated number. Always report five distinct counts:
1. **`researched`**: Patterns cataloged in design/motion research (e.g., `docs/motion/100-website-motion-research.md`).
2. **`proposed`**: Planned entries in manifests or roadmaps (e.g., `status: 'planned'` in `manifest-1000.ts`).
3. **`implemented`**: Real, non-stub components/hooks built in `src/components/motion/` or `src/lib/motion/`.
4. **`mounted`**: Effects actively imported and rendered on live production routes/components (verified via static import graph + DOM `data-effect` / `data-motion-id` attributes).
5. **`verified`**: Effects confirmed in a live browser audit with real interaction deltas, zero console/WebGL errors, clean theme contrast, and >= 50 FPS frame pacing.

## 3. Component & Route Classification Rules

When auditing `src/app/` and `src/components/`, classify every file into mutually exclusive buckets:
- **Routes (`src/app/**/page.tsx`, `src/app/**/layout.tsx`)**: Distinguish `layout` vs `page`, `protected` (in `protected-checksums.sha256`), and trace **transitive** motion integration (Next.js App Router pages are thin Server Components delegating to `@/components/*` Client Components, while `RootLayout` mounts `MotionProvider` and `WorkspaceLayout` mounts `StudioNavigation` -> `WorkspaceChoreographyOrchestrator.tsx`).
- **Motion Library (`src/components/motion/**/*.tsx`)**: Reusable animation primitives, WebGL2 shaders, transitions, and orchestrators.
- **Eligible Product UI (`src/components/**/*.tsx` outside `motion/` and not protected)**: Real application surfaces (e.g., `model-selector.tsx`, `chat-workspace.tsx`, `studio-navigation.tsx`, `landing-page.tsx`) eligible for purposeful motion and `usePresenceState` open/close choreography.
- **Protected Files (`docs/redesign/protected-checksums.sha256`)**: Excluded from motion edits (`BackNavigation.tsx`, `GoogleImageSearchPanel.tsx`, `ResearchMediaExplorer.tsx`, `media/ImageSearchGallery.tsx`, `src/app/layout.tsx`, `src/app/workspace/video/search/*`, `src/app/workspace/media/video-search/page.tsx`).
- **Admin Routes (`/admin/*`)**: Restricted to subtle, functional controls only (`editorial-rule-admin` in `WorkspaceChoreographyOrchestrator.tsx`)—never heavy decorative shaders.

## 4. Honest Engineering Capacity Discipline

- OmniAI Studio has ~56 route files (52 pages + 4 layouts) and ~103 eligible product UI components.
- **Never** claim or manufacture 100,000 non-duplicate S/S+ animations on a codebase of this footprint—doing so would require artificial bloat, dead code, or duplicated parameter permutations that violate S/S+ originality and maintainability.
- Prioritize high-leverage, genuine upgrades: replacing static mounts with `usePresenceState` open/close choreography, extending `WorkspaceChoreographyOrchestrator.tsx` coverage, and closing real gaps on active user-facing routes (`/auth/*`, `/workspace/workflows`, `/workspace/prompt-studio`, `/workspace/model-lab`, `/workspace/store`, `/billing`).
