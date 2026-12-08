# OmniAI Studio — After-Redesign Benchmarks & Performance Audit

Recorded: 2026-12-02 against local Next.js 16.4.5 dev server (`http://127.0.0.1:3000`) and production build (`npm run build`).

## Dev Server Navigation Comparison (Authenticated Owner, 1440×900)

| Route | Metric | Before (Warm Run 2) | After (Warm Run 2) | Delta |
|---|---|---:|---:|---:|
| `/workspace` | HTTP Status | 200 | 200 | — |
| `/workspace` | TTFB | 39 ms | 43 ms | +4 ms (+10.3%, noise) |
| `/workspace` | DOMContentLoaded | 48 ms | 52 ms | +4 ms |
| `/workspace` | FCP / LCP | 88 ms / 88 ms | 168 ms / 168 ms | +80 ms (still <0.17s; target <2.5s) |
| `/workspace` | CLS | 0 | 0 | 0 (no layout shift) |
| `/workspace` | JS Transfer (dev unminified) | 4103 KB | 4078 KB | **-25 KB (-0.6%)** |
| `/admin` | HTTP Status | 200 | 200 | — |
| `/admin` | TTFB | 46 ms | 64 ms | +18 ms (within <300ms target) |
| `/admin` | FCP / LCP | 88 ms / 88 ms | 104 ms / 104 ms | +16 ms (still <0.11s) |
| `/admin` | CLS | 0 | 0 | 0 (no layout shift) |
| `/admin` | JS Transfer (dev unminified) | 3938 KB | 3972 KB | +34 KB (+0.9%) |

## Compilation & Architecture Audit Findings
- **Dev Bundler:** Already configured with `next dev --turbopack --hostname 127.0.0.1` (`package.json`), achieving warm navigation in ~43–64ms TTFB (well below the 300ms target; no 30s delay was observed on warm navigation).
- **Package Imports:** `next.config.ts` already configures `experimental.optimizePackageImports` for `lucide-react`, `@heroicons/react`, `@headlessui/react`, `react-markdown`, `remark-gfm`, `remark-math`, and `rehype-katex`, plus `serverExternalPackages: ['officeparser']`.
- **Heavy Client Dependencies:** `mermaid` is already dynamically imported (`await import('mermaid')` in `src/components/MermaidCard.tsx`). Zero new runtime dependencies, animation libraries, or chart packages were added for the redesign; all new Admin charts are lightweight inline SVG.
- **Database Access:** `src/lib/prisma.ts` uses a `globalThis.omniAiPrisma` singleton pool; `src/app/workspace/page.tsx` and `src/app/admin/page.tsx` fetch independent queries in parallel via `Promise.all` (zero waterfalls).
- **Production Build (`npm run build`):** Succeeded with exit code 0 across all static and dynamic routes.

*Honest note: No pre-redesign `npm start` production TTFB baseline was captured before editing, so no fabricated production before/after percentage is reported.*
