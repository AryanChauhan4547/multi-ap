---
name: omniai-premium-design
description: "Project-specific design system and semantic color rules for OmniAI Studio. Primary authority for all workspace, navigation, and Admin Panel UI work. Overrides conflicting third-party design skills."
version: "2.0.0"
---

# OmniAI Studio — Premium Design & Semantic Color Skill

## Permanent Design Law

> "OmniAI Studio uses a cohesive, neutral visual foundation. Rich colors are applied selectively when they communicate interaction, meaning, identity, hierarchy, or data. Decorative section-wide color themes, unnecessary gradients, ambient glows, and generic AI dashboard aesthetics are prohibited."

- **Overview & Shared Sidebars:** Neutral surfaces and monochromatic icons by default. Section-specific accent colors are revealed strictly on `:hover` / `:focus-visible`, with a restrained neutral active-route state.
- **Internal Workspaces & Admin Panel:** One cohesive neutral surface hierarchy across the entire product. Never theme an entire workspace in purple, cyan, amber, teal, or rose. Apply rich semantic color ONLY where it conveys meaning, state, identity, or primary action.

---

## Researched Design System Foundations (See `DESIGN-RESEARCH.md`)
- **Linear + Superlist + Raycast:** Perceptually balanced neutral surfaces, crisp list density, tactile row states, physical `<kbd>` keycaps, hover-only color reveal on launchers/command palettes.
- **Osmo + Baseborn + ETQ + Vercel Geist + Radix Colors:** 12-step neutral logic (~90% neutral foundation), sharp `1px` structural borders over heavy shadows, zero chrome competition around media/creative canvases, WCAG AA high-contrast primary & secondary text.
- **Jeton + Stripe + IBM Carbon + Adobe Spectrum + GitHub Primer:** Strict separation between neutral structural tokens and confident, saturated functional semantic tokens (`accent`, `success`, `warning`, `danger`, `ai`, `research`).
- **NOWNESS + Woven Magazine + Craft:** Calm 65–75ch reading measure, clean full-bordered editorial quote callouts (no one-sided bars), `Inter` sans for prose/status words, and `font-mono tabular-nums` reserved strictly for code, keycaps, IDs, and numbers.
- **Performance Discipline:** Reject WebGL, Three.js, heavy GSAP timelines, scroll hijacking, custom cursors, fullscreen video backgrounds, and continuous decorative animations.

## Section-Specific Real-Product References (Do Not Copy Branding)
- **Overview:** Raycast + Craft
- **Sidebar:** Linear + Arc
- **Chat:** Claude + Granola
- **Compare Models:** OpenRouter + Chatbot Arena
- **Deep Research & Online Search:** Perplexity + Kagi
- **Image Studio:** Adobe Lightroom + Figma (Adobe Spectrum neutral darkroom)
- **Workflows:** n8n
- **Coding Workspace:** Cursor + Zed
- **Projects:** Linear + Attio
- **Knowledge Base:** Craft + Notion
- **Data Lab:** Metabase
- **Agents:** Retool + n8n
- **History:** Superhuman
- **Usage:** Vercel + Metabase
- **Plans & Models:** Stripe
- **Settings:** Apple + Linear
- **Admin Panel:** Stripe + Attio + Resend

---

## Semantic Token Palette (`--ds-*`)

### Dark Mode (`.dark`) — WCAG AA Verified
| Token | Value | Role |
|---|---|---|
| `--ds-bg` | `#0C0C0D` | Main application canvas |
| `--ds-sidebar` | `#111113` | Global & Admin sidebars |
| `--ds-panel` | `#18181B` | Primary cards, composers, panels, tables |
| `--ds-panel-2` / `--ds-elevated` | `#222225` | Elevated surfaces, inputs, user message bubble |
| `--ds-hover` | `#29292E` | Neutral hover state |
| `--ds-active` | `#2C2C32` | Neutral selected / active route state |
| `--ds-line` | `#303035` | Default border |
| `--ds-line-subtle` | `#232328` | Subtle divider |
| `--ds-line-strong` | `#3F3F46` | Interactive / hover border |
| `--ds-text` | `#F4F4F5` | Primary text (~17.5:1) |
| `--ds-text-2` | `#B4B4BD` | Secondary text (~8.1:1 on surface) |
| `--ds-text-3` | `#96969F` | Supporting metadata (~5.6:1 on surface, WCAG AA) |

### Light Mode (`:root`) — WCAG AA Verified
| Token | Value | Role |
|---|---|---|
| `--ds-bg` | `#F8F9FA` | Main application canvas |
| `--ds-sidebar` | `#F3F4F6` | Global & Admin sidebars |
| `--ds-panel` | `#FFFFFF` | Primary cards, composers, panels, tables |
| `--ds-panel-2` / `--ds-elevated` | `#F1F2F4` | Elevated surfaces, inputs, user message bubble |
| `--ds-hover` | `#E7E8EC` | Neutral hover state |
| `--ds-active` | `#E2E4E9` | Neutral selected / active route state |
| `--ds-line` | `#E2E4E8` | Default border |
| `--ds-line-subtle` | `#ECEEF1` | Subtle divider |
| `--ds-line-strong` | `#C8CCD4` | Interactive / hover border |
| `--ds-text` | `#111113` | Primary text (~18:1) |
| `--ds-text-2` | `#4A4A52` | Secondary text (~8.5:1) |
| `--ds-text-3` | `#656570` | Supporting metadata (~5.5:1, WCAG AA) |

### Functional Semantic Accents (Use Selectively)
| Role | Light | Dark | Allowed Uses |
|---|---|---|---|
| Primary Action (`--ds-accent`) | `#2563EB` | `#3B82F6` | Primary CTAs, links, focus rings, active selections |
| Success (`--ds-success`) | `#16A34A` | `#22C55E` | Operational status, live web mode, completed runs, winners |
| Warning (`--ds-warning`) | `#D97706` | `#F59E0B` | Quota thresholds, pending verification, non-blocking alerts |
| Danger (`--ds-danger`) | `#DC2626` | `#EF4444` | Errors, failed runs, stop generation, destructive actions |
| AI Indicator (`--ds-ai`) | `#7C3AED` | `#8B5CF6` | Auto-routing, consensus synthesis, model nodes |
| Research (`--ds-research`) | `#0D9488` | `#14B8A6` | Citations, verified sources, research progress |

---

## Color Allowed vs. Neutral Rules
- **USE COLOR FOR:** Primary emphasis actions, selected tools, active controls, hover/focus states, links, status indicators, validation/errors, progress bars, syntax highlighting, charts/data visualizations, model identity dots, workflow node categories.
- **KEEP NEUTRAL:** Main canvases, sidebars, ordinary cards, chat messages, text inputs, most borders, forms, settings panels, document-reading surfaces, general admin tables, empty states, secondary actions.

## Protected Features & Frozen Files (ABSOLUTE)
1. **Never modify:** Media Studio 18+ Video Search, Media Studio Image Search, `src/app/layout.tsx`, Inter font configuration, `tailwind.config.ts`, or any of the 28 files in `docs/redesign/protected-checksums.sha256`.
2. **Never alter existing `--omni-*` root tokens, `.omni-card`, `.omni-btn-primary`, `.omni-btn-secondary`, `.omni-input`, `[data-section='media']`, or `[data-section='overview']`** in `src/app/globals.css`.
3. Verify `node scripts/verify-protected-checksums.mjs` passes (`28/28`) and all 34 protected E2E checks pass.
