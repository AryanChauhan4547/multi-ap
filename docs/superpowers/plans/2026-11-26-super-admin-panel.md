# Super Admin Panel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a complete, premium, production-oriented Super Admin Panel integrated into the existing Omni AI application, extending the current `/admin` functionality with all enterprise-grade administrative workflows.

**Architecture:** Extend existing Next.js App Router admin infrastructure. Reuse current authentication (`isOwnerAccount`), authorization (`canManageUserTarget`), database models (Prisma), and UI components. Add missing API routes, components, and database migrations for new features.

**Tech Stack:** Next.js 16.4, React 19, TypeScript, Prisma ORM (PostgreSQL), Tailwind CSS, existing UI component library.

**Spec:** This plan implements the requirements from the approved Super Admin Panel specification (pasted in conversation).

## Global Constraints

- **Branch discipline:** Work only on `feature/super-admin-panel`. Never touch `main`. No remote pushes.
- **Preserve existing:** Do not rebuild Omni AI. Keep existing auth, billing, AI usage, user data, UI design system.
- **Single SUPER_ADMIN constraint:** Preserve the unique `role = 'SUPER_ADMIN'` database constraint.
- **ADMIN role:** Reuse existing `ADMIN` role with `AdminPermissionGrant` for delegated permissions.
- **Real functionality only:** No mock APIs, fake statistics, or non-functional buttons. Show unconfigured state for missing credentials.
- **Database safety:** Review every schema change. Reuse existing models. Create compatible migrations only when necessary. Test on dev database.
- **Quality gates:** After each phase, run tests, TypeScript, build, verify admin permissions, verify existing user workflows, verify chat/AI/media/subscriptions/usage.

## Review Focus

1. **Authentication bypass** — Any admin route missing `isOwnerAccount` or `isTrustedSameOrigin` checks.
2. **Rate limit evasion** — Admin actions without `consumeRateLimit` protection.
3. **Authorization gaps** — ADMIN role users accessing SUPER_ADMIN-only operations.
4. **Data integrity** — Direct database mutations bypassing audit logging or validation.
5. **Credential exposure** — Provider keys or secrets returned to client or logged.

---

## Phase 1: Baseline Verification & Project Health

### Task 1.1: Verify Current State

**Files:**
- Read: `prisma/schema.prisma`
- Read: `src/app/admin/page.tsx`
- Read: `src/components/admin-*.tsx`
- Test: `npm run build`, `npm run test`, `npm run lint`

- [ ] **Step 1: Confirm branch and backup**
  ```bash
  git status && git branch -a
  git log --oneline -1
  ```

- [ ] **Step 2: Run full build and typecheck**
  ```bash
  npm run build
  ```

- [ ] **Step 3: Run existing tests**
  ```bash
  npm run test 2>&1 | head -50
  ```

- [ ] **Step 4: Verify current admin page loads**
  Check that `/admin` page renders with all existing components.

---

## Phase 2: Secure Admin Routing, Authentication & Permission Architecture

### Task 2.1: Create Admin Middleware/Guard

**Files:**
- Create: `src/lib/admin-guard.ts`
- Modify: `src/app/admin/layout.tsx` (if needed)

**Interfaces:**
- Consumes: `isOwnerAccount` from `access-control.ts`, `getCurrentUser` from `current-user.ts`
- Produces: `requireAdminAccess(request: Request) -> { user } | { response }`

- [ ] **Step 1: Write failing test for admin guard**
  ```typescript
  // tests/lib/admin-guard.test.ts
  import { requireAdminAccess } from '@/lib/admin-guard'
  // Test: returns 401 for unauthenticated, 403 for non-owner, 200 for owner
  ```

- [ ] **Step 2: Run test to verify failure**

- [ ] **Step 3: Implement `requireAdminAccess` in `src/lib/admin-guard.ts`**
  Centralized function combining auth, owner check, origin validation, rate limiting.

- [ ] **Step 4: Run test to verify pass**

- [ ] **Step 5: Commit**

### Task 2.2: Extend AdminPermissionGrant for Delegated Permissions

**Files:**
- Modify: `src/lib/user-admin-policy.ts`
- Create: `src/lib/admin-permissions.ts`

**Interfaces:**
- Consumes: `AdminPermissionGrant` model, `User` model
- Produces: `hasAdminPermission(userId, permission) -> boolean`

- [ ] **Step 1: Write failing test**

- [ ] **Step 2: Implement permission checking**
  Permissions: `users.read`, `users.write`, `plans.read`, `plans.write`, `providers.read`, `providers.write`, `billing.read`, `billing.write`, `analytics.read`, `security.write`, `settings.write`, `audit.read`, `support.read`, `support.write`

- [ ] **Step 3: Run test**

- [ ] **Step 4: Commit**

---

## Phase 3: Admin Dashboard & Shared UI Components

### Task 3.1: Create Admin Layout & Navigation

**Files:**
- Create: `src/app/admin/layout.tsx`
- Create: `src/components/admin-sidebar.tsx` (or extend existing)
- Create: `src/components/admin-header.tsx`

- [ ] **Step 1: Design navigation structure**
  Sections: Dashboard, Users, Subscriptions, AI Models, Analytics, Notifications, Feature Flags, Settings, Security, Audit Logs, System Health, Support

- [ ] **Step 2: Implement responsive sidebar with collapsible sections**

- [ ] **Step 3: Add breadcrumbs and page header component**

- [ ] **Step 4: Commit**

### Task 3.2: Build Executive Dashboard (Main Admin Page)

**Files:**
- Modify: `src/app/admin/page.tsx` (restructure as dashboard)
- Create: `src/components/admin-dashboard.tsx`
- Create: `src/components/admin-stat-cards.tsx`
- Create: `src/components/admin-charts.tsx` (usage trends, revenue, provider health)

**Interfaces:**
- Consumes: `/api/admin/dashboard/stats` (new), `/api/admin/dashboard/charts` (new)
- Produces: Dashboard UI with real-time stats

- [ ] **Step 1: Write failing test for dashboard API**

- [ ] **Step 2: Create `/api/admin/dashboard/stats/route.ts`**
  Aggregates: total users, active subscriptions, MRR, total usage, provider costs, error rates, top models.

- [ ] **Step 3: Create `/api/admin/dashboard/charts/route.ts`**
  Time-series: daily active users, usage volume, revenue, provider latency.

- [ ] **Step 4: Build dashboard components with loading/error states**

- [ ] **Step 5: Run tests, verify build**

- [ ] **Step 6: Commit**

### Task 3.3: Shared UI Components

**Files:**
- Create: `src/components/admin/data-table.tsx` (sortable, filterable, paginated)
- Create: `src/components/admin/detail-panel.tsx` (slide-over detail view)
- Create: `src/components/admin/confirm-dialog.tsx`
- Create: `src/components/admin/empty-state.tsx`
- Create: `src/components/admin/loading-skeleton.tsx`

- [ ] **Step 1: Implement each component with TypeScript props**

- [ ] **Step 2: Add Storybook-style usage examples in comments**

- [ ] **Step 3: Commit**

---

## Phase 4: User Management & Delegated Administration

### Task 4.1: Enhance User Management API

**Files:**
- Modify: `src/app/api/admin/users/route.ts`
- Modify: `src/app/api/admin/users/[userId]/route.ts`
- Create: `src/app/api/admin/users/[userId]/permissions/route.ts`
- Create: `src/app/api/admin/users/[userId]/activity/route.ts`

**Interfaces:**
- Produces: Paginated user list with search, user detail with full activity, permission grant/revoke

- [ ] **Step 1: Write failing tests for new endpoints**

- [ ] **Step 2: Add user activity endpoint** (conversations, usage, billing events, audit logs)

- [ ] **Step 3: Add permission management endpoint** (CRUD for AdminPermissionGrant)

- [ ] **Step 4: Add bulk actions** (activate/deactivate, role change, export)

- [ ] **Step 5: Run tests**

- [ ] **Step 6: Commit**

### Task 4.2: Enhance User Management UI

**Files:**
- Modify: `src/components/admin-user-manager.tsx`
- Create: `src/components/admin-user-detail.tsx`
- Create: `src/components/admin-permission-manager.tsx`

- [ ] **Step 1: Add detail panel with tabs** (Profile, Subscriptions, Usage, Activity, Permissions, Audit)

- [ ] **Step 2: Implement permission grant UI** (checkbox matrix for delegated admin permissions)

- [ ] **Step 3: Add advanced filters** (by role, status, subscription, date range)

- [ ] **Step 4: Add export to CSV**

- [ ] **Step 5: Commit**

---

## Phase 5: Subscription, Pricing & Billing Management

### Task 5.1: Subscription Management API

**Files:**
- Create: `src/app/api/admin/subscriptions/route.ts`
- Create: `src/app/api/admin/subscriptions/[subscriptionId]/route.ts`
- Create: `src/app/api/admin/subscriptions/[subscriptionId]/cancel/route.ts`
- Create: `src/app/api/admin/subscriptions/[subscriptionId]/refund/route.ts`
- Create: `src/app/api/admin/billing/stripe/route.ts`
- Create: `src/app/api/admin/billing/razorpay/route.ts`

**Interfaces:**
- Consumes: `Subscription`, `SubscriptionPlan`, `User` models, Stripe/Razorpay SDKs
- Produces: Subscription CRUD, cancellation, refunds, Stripe/Razorpay customer/subscription sync

- [ ] **Step 1: Write failing tests**

- [ ] **Step 2: Implement subscription list with filters** (status, plan, provider, date range)

- [ ] **Step 3: Implement subscription detail** (payment history, invoices, usage)

- [ ] **Step 4: Implement cancellation with proration options**

- [ ] **Step 5: Implement Stripe customer/subscription sync** (fetch from Stripe, reconcile)

- [ ] **Step 6: Implement Razorpay customer/subscription sync**

- [ ] **Step 7: Run tests**

- [ ] **Step 8: Commit**

### Task 5.2: Subscription Management UI

**Files:**
- Create: `src/components/admin-subscription-manager.tsx`
- Create: `src/components/admin-subscription-detail.tsx`
- Create: `src/components/admin-billing-reconciliation.tsx`

- [ ] **Step 1: Build subscription table with status badges, plan info, MRR**

- [ ] **Step 2: Detail panel with payment history, usage, actions**

- [ ] **Step 3: Billing reconciliation view** (local vs Stripe/Razorpay)

- [ ] **Step 4: Commit**

### Task 5.3: Coupon & Discount Management

**Files:**
- Modify: `src/app/api/admin/coupons/route.ts` (already exists, enhance)
- Create: `src/components/admin-coupon-manager.tsx`

- [ ] **Step 1: Enhance coupon API** (bulk create, usage tracking, revenue impact)

- [ ] **Step 2: Build coupon management UI** (create, edit, delete, usage analytics)

- [ ] **Step 3: Commit**

---

## Phase 6: AI Models, Provider & Usage Management

### Task 6.1: Provider & Model Management API

**Files:**
- Modify: `src/app/api/admin/providers/[provider]/models/route.ts`
- Create: `src/app/api/admin/providers/[provider]/route.ts`
- Create: `src/app/api/admin/models/route.ts` (global model management)
- Create: `src/app/api/admin/models/[modelId]/route.ts`
- Create: `src/app/api/admin/models/[modelId]/pricing/route.ts`
- Create: `src/app/api/admin/models/bulk-update/route.ts`

**Interfaces:**
- Consumes: `Provider`, `AIModel` models, provider SDKs
- Produces: Provider CRUD, model discovery, verification, pricing, bulk operations

- [ ] **Step 1: Write failing tests**

- [ ] **Step 2: Implement provider CRUD** (create, update status, delete, credential rotation)

- [ ] **Step 3: Implement global model management** (enable/disable, pricing override, entitlement mapping)

- [ ] **Step 4: Implement bulk model operations** (verify multiple, update pricing, sync from provider)

- [ ] **Step 5: Add model usage analytics per provider/model**

- [ ] **Step 6: Run tests**

- [ ] **Step 7: Commit**

### Task 6.2: Provider & Model Management UI

**Files:**
- Create: `src/components/admin-provider-manager.tsx`
- Create: `src/components/admin-model-manager.tsx`
- Create: `src/components/admin-model-verification.tsx`
- Modify: `src/components/provider-verification-form.tsx` (enhance)

- [ ] **Step 1: Provider dashboard** (status, models, credentials, health, costs)

- [ ] **Step 2: Model registry** (searchable, filterable, with pricing, capabilities, status)

- [ ] **Step 3: Verification workflow** (test generation, latency, cost tracking)

- [ ] **Step 4: Bulk operations toolbar**

- [ ] **Step 5: Commit**

### Task 6.3: AI Usage & Token Management

**Files:**
- Create: `src/app/api/admin/usage/route.ts`
- Create: `src/app/api/admin/usage/reservations/route.ts`
- Create: `src/app/api/admin/usage/credits/route.ts`
- Create: `src/app/api/admin/usage/quotas/route.ts`
- Create: `src/components/admin-usage-manager.tsx`
- Create: `src/components/admin-credit-manager.tsx`

**Interfaces:**
- Consumes: `UsageRecord`, `UsageReservation`, `CreditAdjustment` models
- Produces: Usage analytics, reservation monitoring, credit adjustments, quota management

- [ ] **Step 1: Write failing tests**

- [ ] **Step 2: Implement usage analytics API** (aggregations by user, model, provider, time)

- [ ] **Step 3: Implement reservation monitoring** (stuck/expired reservations, cleanup)

- [ ] **Step 4: Implement credit adjustments** (grant/revoke tokens, audit trail)

- [ ] **Step 5: Implement quota management** (per-user, per-model, per-feature overrides)

- [ ] **Step 6: Build usage dashboard UI** (charts, tables, drill-down)

- [ ] **Step 7: Build credit adjustment UI** (modal with reason, audit log)

- [ ] **Step 8: Run tests**

- [ ] **Step 9: Commit**

---

## Phase 7: Analytics, Notifications & Feature Flags

### Task 7.1: Analytics & Revenue API

**Files:**
- Create: `src/app/api/admin/analytics/revenue/route.ts`
- Create: `src/app/api/admin/analytics/usage/route.ts`
- Create: `src/app/api/admin/analytics/providers/route.ts`
- Create: `src/app/api/admin/analytics/users/route.ts`
- Create: `src/app/api/admin/analytics/export/route.ts`
- Create: `src/components/admin-analytics-dashboard.tsx`

**Interfaces:**
- Consumes: `UsageRecord`, `Subscription`, `User`, `CreditAdjustment` models
- Produces: Revenue metrics (MRR, ARR, churn, LTV), usage trends, provider cost analysis, user cohorts

- [ ] **Step 1: Write failing tests**

- [ ] **Step 2: Implement revenue analytics** (MRR/ARR, new/expansion/churned MRR, churn rate, LTV)

- [ ] **Step 3: Implement usage analytics** (DAU/MAU, tokens/user, top models, peak hours)

- [ ] **Step 4: Implement provider cost analysis** (cost per request, margin by model, anomalies)

- [ ] **Step 5: Implement user cohort analysis** (retention, feature adoption, upgrade paths)

- [ ] **Step 6: Implement CSV/JSON export for all analytics**

- [ ] **Step 7: Build analytics dashboard with charts** (Recharts or similar)

- [ ] **Step 8: Run tests**

- [ ] **Step 9: Commit**

### Task 7.2: Notifications & Announcements

**Files:**
- Create: `src/app/api/admin/notifications/route.ts`
- Create: `src/app/api/admin/notifications/[notificationId]/route.ts`
- Create: `src/app/api/admin/announcements/route.ts`
- Create: `src/components/admin-notification-manager.tsx`
- Create: `src/components/admin-announcement-composer.tsx`

**Interfaces:**
- Consumes: `Notification`, `NotificationRead` models
- Produces: CRUD for targeted/global notifications, announcements, read tracking

- [ ] **Step 1: Write failing tests**

- [ ] **Step 2: Implement notification CRUD** (create, update, delete, target by user/role/segment)

- [ ] **Step 3: Implement announcement composer** (rich text, scheduling, targeting)

- [ ] **Step 4: Implement read tracking and analytics**

- [ ] **Step 5: Build notification management UI**

- [ ] **Step 6: Commit**

### Task 7.3: Feature Flags

**Files:**
- Create: `src/app/api/admin/feature-flags/route.ts`
- Create: `src/app/api/admin/feature-flags/[flagId]/route.ts`
- Create: `src/components/admin-feature-flag-manager.tsx`

**Interfaces:**
- Consumes: `FeatureFlag` model
- Produces: CRUD for feature flags with rollout percentage, role targeting, metadata

- [ ] **Step 1: Write failing tests**

- [ ] **Step 2: Implement feature flag API** (create, read, update, delete, evaluate)

- [ ] **Step 3: Add flag evaluation helper** (`isFeatureEnabled(user, flagKey)`)

- [ ] **Step 4: Build feature flag UI** (toggle, rollout slider, role targeting, metadata editor)

- [ ] **Step 5: Commit**

---

## Phase 8: Settings, Audit Logs & System Monitoring

### Task 8.1: Application Settings

**Files:**
- Create: `src/app/api/admin/settings/route.ts`
- Create: `src/app/api/admin/settings/[key]/route.ts`
- Create: `src/components/admin-settings-manager.tsx`

**Interfaces:**
- Consumes: `SystemSetting` model
- Produces: CRUD for system settings with categories, validation, type safety

- [ ] **Step 1: Write failing tests**

- [ ] **Step 2: Implement settings API** (get all, get by category, update with validation)

- [ ] **Step 3: Define setting schemas** (JSON schema per setting key)

- [ ] **Step 4: Build settings UI** (categorized tabs, form validation, reset to defaults)

- [ ] **Step 5: Commit**

### Task 8.2: Immutable Audit Logs

**Files:**
- Create: `src/app/api/admin/audit-logs/route.ts`
- Create: `src/app/api/admin/audit-logs/export/route.ts`
- Create: `src/components/admin-audit-log-viewer.tsx`

**Interfaces:**
- Consumes: `AuditLog` model
- Produces: Filtered, paginated audit log with export, integrity verification

- [ ] **Step 1: Write failing tests**

- [ ] **Step 2: Implement audit log API** (filter by actor, action, target, date range, search metadata)

- [ ] **Step 3: Add integrity verification** (hash chain, tamper detection)

- [ ] **Step 4: Implement export** (CSV, JSON with verification manifest)

- [ ] **Step 5: Build audit log viewer** (searchable table, detail modal, export button)

- [ ] **Step 6: Commit**

### Task 8.3: System Health Monitoring

**Files:**
- Create: `src/app/api/admin/health/route.ts`
- Create: `src/app/api/admin/health/providers/route.ts`
- Create: `src/app/api/admin/health/database/route.ts`
- Create: `src/app/api/admin/health/queue/route.ts`
- Create: `src/components/admin-health-dashboard.tsx`

**Interfaces:**
- Produces: Health checks for database, providers, queue, cache, disk, memory

- [ ] **Step 1: Write failing tests**

- [ ] **Step 2: Implement health check endpoints** (liveness, readiness, deep checks)

- [ ] **Step 3: Provider health** (latency, error rate, last successful verification)

- [ ] **Step 4: Database health** (connection pool, query latency, migration status)

- [ ] **Step 5: Queue health** (job queue depth, processing rate, failed jobs)

- [ ] **Step 6: Build health dashboard** (status badges, historical uptime, alerts)

- [ ] **Step 7: Commit**

---

## Phase 9: Support Management

### Task 9.1: Support Ticket System

**Files:**
- Create: `src/app/api/admin/support/tickets/route.ts`
- Create: `src/app/api/admin/support/tickets/[ticketId]/route.ts`
- Create: `src/app/api/admin/support/tickets/[ticketId]/messages/route.ts`
- Create: `src/components/admin-support-ticket-manager.tsx`
- Create: `src/components/admin-support-ticket-detail.tsx`

**Interfaces:**
- Consumes: `SupportTicket`, `SupportTicketMessage` models
- Produces: Ticket management (assign, status, priority, SLA), internal notes, customer replies

- [ ] **Step 1: Write failing tests**

- [ ] **Step 2: Implement ticket API** (list with filters, detail, assign, status transitions)

- [ ] **Step 3: Implement messaging** (public replies, internal notes, attachments)

- [ ] **Step 4: Add SLA tracking** (response time, resolution time, breach alerts)

- [ ] **Step 5: Build support dashboard** (queue views, ticket detail, reply composer)

- [ ] **Step 6: Commit**

---

## Phase 10: Testing, Security Review & Regression Testing

### Task 10.1: Automated Testing

**Files:**
- Create: `tests/admin/` (unit, integration, E2E)
- Modify: Existing tests for regression

- [ ] **Step 1: Unit tests for all new lib functions** (admin-guard, admin-permissions, analytics helpers)

- [ ] **Step 2: Integration tests for all new API routes** (auth, validation, rate limits, audit logging)

- [ ] **Step 3: E2E tests for critical admin workflows** (user management, subscription cancellation, model verification, credit adjustment)

- [ ] **Step 4: Run full test suite** (`npm run test`, `npm run test:e2e`)

- [ ] **Step 5: Record pre-existing vs new failures**

### Task 10.2: Security Review

- [ ] **Step 1: Verify all admin routes have** `isOwnerAccount` + `isTrustedSameOrigin` + `consumeRateLimit`

- [ ] **Step 2: Verify no secrets in client bundles** (check `next build` output)

- [ ] **Step 3: Verify audit logging on all mutations**

- [ ] **Step 4: Verify input validation** (Zod schemas on all POST/PUT/PATCH)

- [ ] **Step 5: Verify SQL injection safety** (Prisma parameterized queries only)

- [ ] **Step 6: Verify XSS protection** (no dangerouslySetInnerHTML, proper escaping)

### Task 10.3: Regression Testing

- [ ] **Step 1: Verify existing user workflows** (chat, media studios, compare, billing, subscriptions)

- [ ] **Step 2: Verify AI generation** (text, image, video, audio, animation)

- [ ] **Step 3: Verify subscription flows** (checkout, webhook, upgrade/downgrade, cancel)

- [ ] **Step 4: Verify usage/quota calculations** (reservations, credits, billing)

- [ ] **Step 5: Fix any regressions**

### Task 10.4: Build Verification & Documentation

- [ ] **Step 1: Final build** (`npm run build` - must pass)

- [ ] **Step 2: TypeScript strict check** (`npx tsc --noEmit`)

- [ ] **Step 3: Lint** (`npm run lint`)

- [ ] **Step 4: Document modified files and migrations** in `docs/superpowers/specs/2026-11-26-super-admin-panel-changes.md`

- [ ] **Step 5: Create deployment checklist** (env vars, migrations, feature flags)

---

## Execution Handoff

**Plan complete and saved to `docs/superpowers/plans/2026-11-26-super-admin-panel.md`.**

**Recommended execution approach: Subagent-driven**

**Reason:** The plan has 10 phases with 40+ tasks, each with well-defined interfaces and independent testability. Subagent-driven development allows parallel implementation of independent phases (e.g., Phase 3 UI components can proceed while Phase 4 API routes are built) with independent review gates per task. The existing codebase has strong patterns to follow, reducing integration risk.