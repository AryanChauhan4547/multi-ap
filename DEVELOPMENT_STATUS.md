# OmniAI Studio Development Status

Updated: 2026-11-09

## Phase 1 — Existing UI & Design-System Audit (COMPLETE 2026-11-09)

Audited the full stack before any UI work. Findings:

### Architecture
- Next.js 16.4.5 (App Router), React 19, TypeScript 5.2.2, Tailwind CSS 3.3.2, Prisma 7 + PostgreSQL, NextAuth v5.
- `output: 'standalone'`, `reactStrictMode: true`, serverExternalPackages: `officeparser`.
- Tests: 267 native `node --test` files under `tests/` (no Jest/Vitest/Playwright/Storybook).

### Backend (PRESERVED — not modified)
- 14 provider adapters under `src/lib/providers/`: OpenAI, Anthropic, Gemini, xAI, DeepSeek, Alibaba/DashScope, OpenRouter, Mistral, Cohere, Perplexity, Moonshot/Kimi, Groq, Bedrock, Ollama, FreeLLMAPI (Kilo gateway for Qwen + Dots3 Note Preview).
- Auth: NextAuth v5 credentials + optional Google OAuth, JWT sessions (30-day), PrismaAdapter.
- Data: 23-model Prisma schema (User, Subscription, Provider, AIModel, Conversation, Message, ComparisonRun/Result, GuestSession/Request, UsageRecord/Reservation, AuditLog, etc.).
- Guest Mode, admin dashboard, billing (Stripe + Razorpay) all functional server-side.

### Frontend state (what exists)
- **Root layout is bare**: `<html><body>{children}</body></html>` — no providers, no theme context, no QueryClient, no SessionProvider.
- **No theme context**: dark mode toggled inline in `landing-page.tsx` by mutating `document.documentElement`. No `next-themes`. `darkMode: 'class'` in Tailwind.
- **No component library**: no `components/ui/`, no shadcn, no Radix wrappers. Only Tailwind `@apply` classes (`.btn`, `.input`, `.card`) in `globals.css`.
- **No hooks directory** (`src/hooks/` empty), **no context providers**, **no zustand usage despite being installed**.
- 26 flat components in `src/components/`. `src/app/workspace/chat/page.tsx` → `ChatWorkspace` is a **monolith (~520 lines)** that already implements streaming, attachments, drag/drop, paste, auto-mode routing, pause/resume, continuation, model select, usage display — all against real APIs. It is functional; it needs decomposition + restyling, not rebuild.

### What is genuinely MISSING (the redesign scope)
- Design-token system (colors, typography, spacing, radius, shadows, motion).
- Theme provider with persistence + reduced-motion respect.
- AppSidebar (collapsible icon-only, searchable, grouped, pinned/archived, mobile drawer).
- Model selector popover (searchable, provider-grouped, capability indicators).
- Composer primitives (auto-growing textarea, attachment chips, file picker, drag-drop zone).
- Message components (user/assistant/system/tool/citation) with markdown, code copy, regenerate, feedback.
- Compare workspace, consensus view, model arena.
- Landing page, auth pages, guest workspace, settings panels, admin workspace.
- Toasts, dialogs, popovers, tooltips, skeletons, empty states.

### Preservation rules (do not break)
- Qwen, Dots3 Note Preview, Gemini, auth, Guest Mode, provider routing, OmniRoute config, real streaming/cancellation.

---

## Phase 2 — Application Shell & Navigation (COMPLETE 2026-11-09)

- [x] Design-token system (CSS variables + Tailwind config)
- [x] Theme provider (persisted, reduced-motion aware)
- [x] Root layout with providers (SessionProvider, ThemeProvider, QueryClientProvider, Toaster)
- [x] UI primitives: button, input, textarea, icon-btn, badge, skeleton, avatar, separator, dialog, popover, tooltip, dropdown, scroll-area
- [x] Configure agent subagents (repo-scout, test-runner, security-reviewer, ui-reviewer)

## Phase 3 — Sidebar and Conversation Management (COMPLETE 2026-11-09)

- [x] AppSidebar (collapsible, icon-only, searchable, mobile drawer)
- [x] WorkspaceShell refactoring (composition with AppSidebar)
- [x] ChatWorkspace decomposition: ChatHeader & ModelSelector extracted
- [x] ConversationLibrary refined with UI primitives (Button, Input)

## Phase 4 — Chat Workspace and Message Rendering (COMPLETE 2026-11-09)

- [x] ChatWorkspace refactored to use ChatHeader, ModelSelector, UserMessage, AssistantMessage
- [x] ChatComposer extracted as standalone component with real callbacks
- [x] Attachment preview and removal wired through AttachmentCards
- [x] Drag-and-drop, clipboard paste, file picker all functional
- [x] Pause/resume/stop callbacks invoke real handlers
- [x] Model selection passes selected model to chat API
- [x] Streaming, consent and usage controls preserved
- [x] Production build passes (no TypeScript errors)
- [x] Lint passes (eslint .)
- [x] Unit tests pass (267/267)

## Phase 5 — Guest Mode (IN PROGRESS 2026-11-09)

- [x] Add bounded server-side guest conversation context
- [ ] Implement guest comparison with robust reservation settlement, concurrency limits, and failure handling
- [ ] Implement guest image generation (Status: BLOCKED — No configured image-generation provider)
- [ ] Complete browser-driven guest/signup/import interaction verification (Playwright E2E — Pending environment configuration)
- [x] Preserve signed ingress, retention scheduler (verified via DB integration tests)
- [x] Preserve Dots3 Note Preview manual-chat route with explicit consent (verified)
- [ ] Add automated tests for all guest comparison and image generation failure paths

## Phase 6 — Multi-Model Comparison & Consensus (PENDING — blocked on Phase 5)

## Phase 7 — Remaining Phases (PENDING)

- [ ] Verified image/video/audio adapters, async jobs, storage, accounting
- [ ] Research with citations, Slides, Website Builder, Coding Workspace/GitHub, Agents/MCP
- [ ] Usage/financial analytics, billing (Razorpay), invoices, admin controls
- [ ] Privacy/export/deletion/retention, support, referrals, i18n
- [ ] Performance optimization, monitoring, backup/recovery
- [ ] Security and regression review, deployment documentation

## Skill Registry

- `.claude/skills/` is empty; no external skills installed due to network restrictions.
- `SKILL_REGISTRY.md` reconciled accurately — 0 installed, 5 audited, 45 pending.