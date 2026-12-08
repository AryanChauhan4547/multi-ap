# OmniAI Studio — Before-Redesign Benchmarks & Baseline Verification

Recorded: 2026-12-02 against local Next.js 16.4.5 dev server (`http://127.0.0.1:3000`).

## Baseline Quality Gates
- **Protected Checksums (`scripts/verify-protected-checksums.mjs`):** 28/28 passed (newly recorded baseline; no prior 17-file manifest existed on disk).
- **TypeScript (`npx tsc --noEmit`):** 0 errors.
- **ESLint (`npm run lint`):** 7 pre-existing errors, 3 pre-existing warnings (includes `ImageSearchGallery.tsx:663` which is frozen).
- **Unit Tests (`npm test`):** All non-Docker tests passed; 1 pre-existing failure in `tests/stage1-80features.test.mjs:61` due to local Docker daemon not running.
- **Protected E2E Suite (`--tier=protected`):** **34/34 PASS**, 0 FAIL, 0 SKIP (54.3s).
- **Impeccable Detector Baseline (`src/components/app-sidebar.tsx`, `workspace-shell.tsx`, `src/components/admin/`):** 2 findings (`[ai-color-palette] from-indigo-600 gradient` on `workspace-shell.tsx:312` and `workspace-shell.tsx:468`).
- **Before Screenshots:** 56 PNGs captured in `docs/redesign/screenshots/before/`.

## Dev Server Navigation Metrics (Authenticated Owner, 1440×900)

| Route | Run | HTTP | Wall (ms) | TTFB (ms) | DCL (ms) | Load (ms) | FCP (ms) | LCP (ms) | CLS | JS Reqs | JS Transfer (KB, dev unminified) |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `/workspace` | 1 | 200 | 638 | 68 | 128 | 233 | 196 | 196 | 0 | 22 | 4103 |
| `/workspace` | 2 (warm) | 200 | 572 | 39 | 48 | 160 | 88 | 88 | 0 | 22 | 4103 |
| `/admin` | 1 | 200 | 601 | 69 | 77 | 188 | 124 | 124 | 0 | 20 | 3938 |
| `/admin` | 2 (warm) | 200 | 569 | 46 | 55 | 163 | 88 | 88 | 0 | 20 | 3938 |

*Note: Cold compile after `rm -rf .next` and production `next build` / `npm start` metrics are benchmarked in Step 8 so the active dev server is not disrupted mid-edit.*
