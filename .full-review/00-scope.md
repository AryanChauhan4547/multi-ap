# Review Scope

## Target

OmniAI Studio — Next.js 16 App Router multi-provider AI chat platform. Analyze architecture, technical debt, security issues, and production readiness.

## Files

The review analyzes the following under `/Users/aryanchauhan/multi ap`:

### Core
- **App Router**: `src/app/` (layout, pages, api routes)
  - Auth: `src/app/api/auth/*` (register, verify-email, request/confirm deletion, password reset, `[...nextauth]`)
  - Chat: `src/app/api/chat/*` (chat, pause, documents), `src/app/api/models/*` (models, recommend)
  - Billing: `src/app/api/billing/*` (checkout, cancel, razorpay/checkout, razorpay/webhook, stripe/webhook)
  - Conversations: `src/app/api/conversations/*`
  - Admin: `src/app/api/admin/*` (plans, providers, models, users, guest-policy)
  - Guest mode: `src/app/api/guest/*` (chat, compare, convert, history, image, models, session)
  - Compare/consensus: `src/app/api/compare/*`, `src/app/api/compare/[comparisonId]/*`
  - Health: `src/app/api/health/route.ts`

### Libraries (`src/lib/`)
- auth: `auth-options.ts`, `auth.ts`, `current-user.ts`, `auth-session-policy.ts`, `google-oauth-policy.ts`
- chat: `chat-attachments.ts`, `chat-settings.ts`, `chat-history.ts`, `chat-recovery.ts`, `validate-chat-attachments.ts`, `bounded-json-request.ts`, `http-security.ts`, `client-address.ts`, `proxy-address.ts`
- generation: `generation-account.ts`, `generation-recovery.ts`, `pause-generation.ts`, `chat-accounting.ts`, `usage-quota.ts`, `stable-usage-request-id.ts`
- models/providers: `flagship-models.ts`, `provider-lineup.ts`, `model-capabilities.ts`, `provider-cost.ts`, `provider-error-message.ts`, `providers/`
- billing: `razorpay.ts`, `stripe.ts`, `subscription-policy.ts`, `model-pricing-policy.ts`, `trials.ts`, `plan-input.ts`
- access: `access-control.ts`, `user-admin-policy.ts`, `oauth-account-security.ts`, `account-deletion-policy.ts`
- guest: `guest-*.ts` (activation, comparison, conversion, generation, history, image, policy, reservations, retention, session-token, sessions, stream)
- misc: `email.ts`, `local-email.ts`, `tokens.ts`, `prisma.ts`, `rate-limit.ts`, `auto-router.ts`, `extract-document.ts`, `model-pricing-policy.ts`, `registration-cleanup.ts`, `registration-verification.ts`, `stable-usage-request-id.ts`, `comparison-recovery.ts`, `consensus-prompt.ts`, `generation-account.ts`, `generation-recovery.ts`, `guest-session-token.ts`, `guest-sessions.ts`, `guest-stream.ts`, `guest-generation-input.ts`, `guest-generation.ts`, `guest-history.ts`, `guest-image-generation-input.ts`, `guest-policy.ts`, `guest-reservations.ts`, `guest-retention.ts`, `guest-comparison-input.ts`, `guest-comparison.ts`, `guest-conversion.ts`

### Components (`src/components/`)
- workspace: `chat-workspace.tsx`, `chat-composer.tsx`, `chat-attachments.tsx`, `chat-generation-controls.tsx`, `chat-header.tsx`, `chat-markdown.tsx`, `conversation-library.tsx`, `compare-workspace.tsx`, `guest-workspace.tsx`, `workspace-shell.tsx`, `app-sidebar.tsx`, `landing-page.tsx`
- auth forms: `sign-in-form.tsx`, `register-form.tsx`, `request-password-reset-form.tsx`, `reset-password-form.tsx`, `verify-email-form.tsx`, `account-deletion-form.tsx`
- admin: `admin-guest-policy.tsx`, `admin-plan-manager.tsx`, `admin-user-manager.tsx`, `model-pricing-form.tsx`, `provider-credential-form.tsx`, `provider-verification-form.tsx`, `checkout-button.tsx`, `stripe-cancellation-form.tsx`, `model-selector.tsx`
- ui: `src/components/ui/*`

### Data & Config
- `prisma/schema.prisma`, `prisma.config.ts`
- `tailwind.config.ts`, `next.config.ts`, `tsconfig.json`, `postcss.config.cjs`
- `.env.example`
- `package.json`, `Dockerfile`, `compose.yaml`, `eslint.config.mjs`
- `scripts/`, `tests/`, `docs/`, `DEVELOPMENT_STATUS.md`

## Flags

- Security Focus: No
- Performance Critical: No
- Strict Mode: No
- Framework: Next.js 16 (App Router, Turbopack)

## Review Phases

1. Code Quality & Architecture
2. Security & Performance
3. Testing & Documentation
4. Best Practices & Standards
5. Consolidated Report