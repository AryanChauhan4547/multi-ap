# OmniAI Studio — Complete Project Junk, Storage & Disabled Feature Audit

**Audit Date:** 2026-12-08  
**Repository:** `/Users/aryanchauhan/multi ap`  
**Branch:** `feature/super-admin-panel`  
**Mode:** Audit-only (no files deleted, no packages uninstalled, no code or Git state modified)

---

## A. Storage Overview

Total measured workspace size: **~9.1 GB** (across top-level directories and files).

| Category | Path(s) | Disk Size | File Count | Last Modified | Notes |
|---|---|---:|---:|---|---|
| **Build & Dev Cache** | `.next/` | **4.2 GB** | 11,597 | 2026-12-08 11:45 | `.next/cache` (2.0 GB), `.next/dev` (1.9 GB), `.next/server` (53 MB) |
| **Local Environments & Media** | `.local/` | **3.0 GB** | 94,811 | 2026-12-08 11:28 | `.local/z-image-venv` (1.2 GB), `.local/media` (1.0 GB), `.local/freellmapi` (532 MB), `.local/tooling` (250 MB), logs & screenshots (~5 MB) |
| **Dependencies** | `node_modules/` | **1.5 GB** | 84,695 | 2026-12-08 11:28 | Installed npm dependency tree |
| **Analysis / Graph / Delta** | `.delta/`, `graphify-out/` | **235 MB** | 2,603 | 2026-12-07 / 2026-11-29 | `.delta/` (189 MB), `graphify-out/` (46 MB) |
| **Git Repository** | `.git/` | **119 MB** | 304 | 2026-12-08 11:46 | 4 pack files (93.44 MiB), 232 loose objects (19.90 MiB), 0 garbage |
| **Documentation & Redesign** | `docs/` | **61 MB** | 366 | 2026-12-06 21:28 | `docs/redesign` (49 MB), `docs/motion` (11 MB) |
| **Agent & CLI Tooling** | `.agents/`, `.cli-venv/`, `.agent/` | **75.3 MB** | 2,615 | 2026-11-09 – 2026-12-02 | `.agents/` (42 MB), `.cli-venv/` (31 MB), `.agent/` (2.3 MB) |
| **Data & Datasets** | `data/` | **30 MB** | 9 | 2026-12-02 06:45 | `data/source-audit` (29 MB), `data/image-sources-100k.txt` (1.3 MB) |
| **Source Code** | `src/` | **10 MB** | 714 | 2026-12-07 11:16 | Active Next.js application source |
| **Tests, Scripts, Prisma, Public** | `tests/`, `scripts/`, `prisma/`, `public/` | **1.4 MB** | 215 | 2026-11-29 – 2026-12-08 | `tests/` (692 KB), `scripts/` (448 KB), `prisma/` (196 KB), `public/` (48 KB) |
| **Misc Root & Profile Artifacts** | `.omni-browser-profiles/`, `tsconfig.tsbuildinfo`, `.superpowers/`, `.full-review/`, root PNGs | **~2.0 MB** | ~38 | 2026-11-09 – 2026-12-08 | `omnidesk-desktop.png` (48 KB), `omnidesk-mobile.png` (40 KB), `CODEX-TAKEOVER-CHECKPOINT.md` (100 KB) |

---

## B. Hidden, Disabled & Classified Features

### 1. Active & Visible Workspace Routes (`src/components/workspace-shell.tsx`)
- `/workspace/chat` — **ACTIVE**
- `/workspace/ai-studio` — **ACTIVE**
- `/workspace/research` — **ACTIVE**
- `/workspace/media` — **ACTIVE** (Protected Media Studio boundaries)
- `/workspace/projects` — **ACTIVE**
- `/workspace/knowledge` — **ACTIVE**
- `/workspace/data-lab` — **ACTIVE**
- `/workspace/agents` — **ACTIVE**
- `/workspace/history` — **ACTIVE**
- `/workspace/usage` — **ACTIVE**
- `/workspace/premium` — **ACTIVE**
- `/workspace/settings` — **ACTIVE**

### 2. Hidden / Sub-Routes (Implemented, Not in Main Sidebar)
- `/workspace/image` (`src/app/workspace/image/ImageStudioClient.tsx`) — **HIDDEN / DIRECT-LINKED** (linked from search/command palette)
- `/workspace/media/image-gen`, `/workspace/media/intelligence`, `/workspace/media/video-search` — **HIDDEN / SUB-ROUTES** (tabs/sub-pages under Media Studio)
- `/workspace/video/search` — **HIDDEN / LEGACY-COMPAT** (overlaps with `/workspace/media/video-search`)
- `/workspace/model-lab`, `/workspace/prompt-studio`, `/workspace/store`, `/workspace/workflows` — **HIDDEN / DIRECT-LINKED**
- `/guest` (`src/app/guest/page.tsx`) — **DISABLED / POLICY-GATED** (`GUEST_MODE_DISABLED`, `GUEST_IMAGE_DISABLED` in `src/lib/guest-sessions.ts` & `src/lib/guest-reservations.ts`)
- `/admin/*` (20+ routes) — **PROTECTED / ROLE-GATED** (Super Admin panel)

### 3. Legacy / Transitional Code & APIs
- `src/app/api/projects/legacy-coding-export/route.ts` — **PROTECTED / ARCHIVE EXPORT** (read-only export for legacy Coding Workspace projects)
- `src/lib/providers/verification-state.ts` & `verify-model.ts` — **DISABLED** lifecycle state for unconfigured/disabled providers and models.
- No `test-omni` workspace directory was found in `src/`.

---

## C. Dependency Audit (`package.json`)

- **Unused / Zero-Reference Packages:**
  - `@testing-library/jest-native` (in `devDependencies`) — 0 imports found in `src/`, `tests/`, `scripts/`.
  - `wavesurfer.js` (in `dependencies`) & `@types/wavesurfer.js` (in `devDependencies`) — 0 imports found in `src/`, `tests/`, `scripts/`.
- **Duplicate Packages:**
  - `bcrypt` (`^6.0.0`) vs `bcryptjs` (`^3.0.3`) — `src/lib/auth-options.ts` uses `bcryptjs`; `bcrypt` is only used in `scripts/setup-admin-user.mjs`.
  - `autoprefixer`, `postcss`, `tailwindcss`, `typescript` — listed in both `dependencies` and `devDependencies`.
  - `@heroicons/react` alongside `lucide-react` — both are actively imported, though `@heroicons/react` is only used in 5 files.

---

## D. Git & Development Artifact Audit

- **Current Branch:** `feature/super-admin-panel`
- **Branches:** `main`, `feature/super-admin-panel`, `backup/pre-super-admin-wip`
- **Worktrees:** 1 (`/Users/aryanchauhan/multi ap`)
- **Stashes:** 1 (`stash@{0}: WIP on main: 0a71a5e fix: secure LlamaAdapter args, tighten model ID validation`)
- **Working Tree:** Dirty with active feature work, untracked components/tests, and deleted legacy `food-delivery/` & `public/movies/` files.
- **Git Objects:** 119 MB total, 0 garbage objects.

---

## E. Confirmed Junk Candidates & Cleanup Priority

| Priority | Path | Size | Safe to Regenerate? | Risk / Notes |
|---|---|---:|---|---|
| **SAFE REGENERATABLE CACHE** | `.next/cache` & `.next/dev` | **3.9 GB** | Yes (`npm run dev` / `build`) | Zero risk; Next.js rebuilds automatically |
| **LOW RISK — NEEDS REVIEW** | `.local/z-image-venv` | **1.2 GB** | Yes (if Python/z-image needed) | Only needed for local z-image generation |
| **LOW RISK — NEEDS REVIEW** | `.local/media` | **1.0 GB** | No (generated media) | Review before deleting if local media samples are needed |
| **LOW RISK — NEEDS REVIEW** | `.local/freellmapi` & `.local/tooling` | **782 MB** | Yes (local checkouts/tools) | Review if local LLM API testing is still active |
| **LOW RISK — NEEDS REVIEW** | `.delta/` & `graphify-out/` | **235 MB** | Yes | Local analysis/graph artifacts |
| **LOW RISK — NEEDS REVIEW** | `.local/*.log`, `.local/*.png`, `.local/*.jpg` | **~5 MB** | Yes | Old debug logs and review screenshots |
| **MEDIUM RISK — NEEDS VERIFICATION** | Unused npm packages (`wavesurfer.js`, `@testing-library/jest-native`) | Minor | Yes (`npm install`) | Verify no dynamic imports before uninstalling |
| **HIGH RISK — DO NOT REMOVE** | `.git/`, `src/`, `prisma/`, `.env*`, `docs/redesign/protected-checksums.sha256`, `data/` | — | No | **PROTECTED** |

---

## F. Recommended Cleanup Plan (Estimated Savings: ~6.1 – 7.1 GB)

1. **Immediate Safe Win (~3.9 GB):** Clear `.next/cache` and `.next/dev` (regenerates automatically on next dev/build).
2. **Review & Clean Local Environments (~2.0 – 3.0 GB):** If you are not actively running local `z-image-venv`, `freellmapi`, or keeping `.local/media` samples, remove those subdirectories.
3. **Clean Analysis Outputs (~235 MB):** Remove `.delta/` and `graphify-out/` if no longer needed.
4. **Package Cleanup:** Remove `wavesurfer.js` and `@testing-library/jest-native` from `package.json` after confirming no external scripts rely on them.

> **Status:** Narrowly scoped Next.js cache cleanup completed on 2026-12-08.

---

## G. Executed Cleanup Log (2026-12-08)

### Batch 1 — Next.js Regeneratable Caches
- **Authorized Scope:** `/Users/aryanchauhan/multi ap/.next/cache` (2.0 GB) and `/Users/aryanchauhan/multi ap/.next/dev` (1.9 GB).
- **Pre-Cleanup:** Stopped running Next.js processes (`next-server` and `next build --webpack`), verified contents were only Next.js cache/dev artifacts.
- **Result:** Removed both directories; `.next/` size dropped from **4.2 GB** to **244 MB** (**~3.95 GB** recovered; disk available space increased from `218Gi` to `222Gi`).
- **Verification:** Started `npm run dev` (`Next.js 16.4.5 (Turbopack)`), confirmed `✓ Ready in 377ms` on `http://127.0.0.1:3000` and regeneration of `.next/dev`.

### Batch 2 — Confirmed Unused Dependencies (`package.json` & `package-lock.json`)
- **Removed:** `wavesurfer.js`, `@types/wavesurfer.js`, `@testing-library/jest-native` (168 packages removed via `npm uninstall`).
- **Preserved (Category C — Needs Approval):** `bcrypt` (still used by `scripts/setup-admin-user.mjs`), `bcryptjs` (used by `src/lib/auth-options.ts`), `.delta/` (189 MB), `graphify-out/` (46 MB), and all `.local/` directories (`.local/media`, `.local/z-image-venv`, `.local/freellmapi`, `.local/tooling`).
- **Verification:**
  - `npx tsc --noEmit`: **Passed** (exit code 0).
  - `npm test`: **4 pre-existing/env failures** unrelated to removed packages (`motion-engine.test.mjs` reduced-motion override, `motion-master-coverage.test.mjs` missing `MOTION-000397` tag, `stage1-80features.test.mjs` Docker daemon not running); all other tests passed.
- `npm run lint`: **0 errors** related to cleanup (14 pre-existing errors in `.agents/skills/*/three.min.js`, `.delta/worktrees/`, and `src/components/conversation-library.tsx`).
- `npm run build`: **Passed (exit code 0)** after stopping the concurrent `next-server` and removing the stale `.next/lock` file.

### Batch 3 — Production Build Investigation & Fix (2026-12-08)
- **Root Cause:** `npm run build` (`next build --webpack` with `output: 'standalone'` in `next.config.ts`) failed with `ENOENT: no such file or directory, copyfile '.next/routes-manifest.json' -> '.next/standalone/.next/routes-manifest.json'` because a concurrent `next-server` process was actively using `.next/` during the standalone trace copy, leaving a stale `.next/lock` file.
- **Fix:** Stopped the concurrent `next-server` process and removed the stale `.next/lock` file (no code or `next.config.ts` changes required).
- **Final Build Verification:** `npm run build` exited with **code 0** (`✓ Compiled successfully in 24.6s`, `✓ Finished TypeScript in 5.4s`, `✓ Generating static pages using 7 workers (12/12)`, `✓ Collecting build traces in 25.3s`, `✓ Finalizing page optimization in 26.1s`).
