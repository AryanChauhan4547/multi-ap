# OmniAI Studio — Consolidated Design System (`DESIGN.md`)

This document defines the unified visual architecture of OmniAI Studio, synthesized from established product design systems (**Linear, Vercel Geist, Radix Colors, Adobe Spectrum, IBM Carbon, Apple HIG, Atlassian, GitHub Primer, Raycast**) and our deduplicated 58-site award-winning web design research library ([DESIGN-RESEARCH.md](./DESIGN-RESEARCH.md) — prioritizing **Superlist, Osmo, Jeton, ETQ, Baseborn, NOWNESS, Woven Magazine, Zillow, Stripe, Craft** for functional craft while rejecting WebGL/GSAP/scroll-hijacking overhead). Governed by `.agents/skills/omniai-premium-design/SKILL.md`.

## Permanent Design Rule

> "OmniAI Studio uses a cohesive, neutral visual foundation. Rich colors are applied selectively when they communicate interaction, meaning, identity, hierarchy, or data. Decorative section-wide color themes, unnecessary gradients, ambient glows, and generic AI dashboard aesthetics are prohibited."

## Neutral Foundation & Surface Hierarchy

| Layer | Light (`:root`) | Dark (`.dark`) | Usage |
|---|---|---|---|
| Canvas (`--ds-bg`) | `#F8F9FA` | `#0C0C0D` | Main page background across all eligible workspaces & Admin |
| Sidebar (`--ds-sidebar`) | `#F3F4F6` | `#111113` | Global workspace sidebar & Admin sidebar |
| Surface (`--ds-panel`) | `#FFFFFF` | `#18181B` | Cards, panels, tables, composers, modals |
| Elevated (`--ds-panel-2`) | `#F1F2F4` | `#222225` | Inputs, subtle badges, user chat bubbles, table headers |
| Neutral Hover (`--ds-hover`) | `#E7E8EC` | `#29292E` | Row & button hover feedback |
| Selected (`--ds-active`) | `#E2E4E9` | `#2C2C32` | Active navigation route & selected neutral control |
| Border (`--ds-line`) | `#E2E4E8` | `#303035` | Structural 1px borders |
| Strong Border (`--ds-line-strong`) | `#C8CCD4` | `#3F3F46` | Interactive controls & hover borders |
| Primary Text (`--ds-text`) | `#111113` | `#F4F4F5` | Headings, body copy, primary values |
| Secondary Text (`--ds-text-2`) | `#4A4A52` | `#B4B4BD` | Descriptions, labels, secondary metadata |
| Supporting Text (`--ds-text-3`) | `#656570` | `#96969F` | Timestamps, hints, placeholders (≥4.5:1 WCAG AA) |

## Functional Semantic Accents

| Role | Light | Dark | Soft Fill (Dark) | Soft Fill (Light) |
|---|---|---|---|---|
| Interactive Accent (`--ds-accent`) | `#2563EB` | `#3B82F6` | `rgba(59, 130, 246, 0.14)` | `rgba(37, 99, 235, 0.10)` |
| Success (`--ds-success`) | `#16A34A` | `#22C55E` | `rgba(34, 197, 94, 0.14)` | `rgba(22, 163, 74, 0.10)` |
| Warning (`--ds-warning`) | `#D97706` | `#F59E0B` | `rgba(245, 158, 11, 0.14)` | `rgba(217, 119, 6, 0.11)` |
| Danger (`--ds-danger`) | `#DC2626` | `#EF4444` | `rgba(239, 68, 68, 0.14)` | `rgba(220, 38, 38, 0.10)` |
| AI / Routing (`--ds-ai`) | `#7C3AED` | `#8B5CF6` | `rgba(139, 92, 246, 0.14)` | `rgba(124, 58, 237, 0.10)` |
| Research / Citations (`--ds-research`) | `#0D9488` | `#14B8A6` | `rgba(20, 184, 166, 0.14)` | `rgba(13, 148, 136, 0.10)` |

## Typography (Frozen)
- **Sans:** `Inter` (`--font-inter` via `next/font/google` in `src/app/layout.tsx`).
- **Mono:** `ui-monospace, 'SF Mono', monospace` with `tabular-nums` on all numeric metrics, tokens, prices, and timestamps.

## Navigation Hover Color Reveal
- Shared workspace sidebar (`AppSidebar`), Workspace Overview launcher rows (`WorkspaceShell`), and Admin sidebar (`AdminShell`) remain strictly neutral by default and reveal rich section/group accent colors only on `:hover` and `:focus-visible` (`160ms cubic-bezier(0.16, 1, 0.3, 1)`).

## Protected Interfaces & Isolation
- Media Studio 18+ Video Search, Image Search, and Inter font configuration are frozen (`docs/redesign/protected-checksums.sha256`, 28 files).
- Existing `--omni-*` root tokens, `.omni-card`, `.omni-btn-primary`, `.omni-btn-secondary`, `.omni-input`, `[data-section='media']`, and `[data-section='overview']` remain untouched in `src/app/globals.css`.
