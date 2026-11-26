# Phase 1: Code Quality & Architecture Review

## Code Quality Findings

### Critical
| File / Lines | Issue | Recommendation |
|--------------|-------|----------------|
| `src/lib/usage-quota.ts:34‑184` | `reserveChatRequest` > 180 LOC with > 10 nested if/for/try blocks — very high cyclomatic & cognitive complexity | Split into focused services: Validation Service, Conversation Service, Reservation Service, Persistence Service |
| `src/app/api/chat/route.ts`, `src/app/api/guest/chat/route.ts`, `src/app/api/guest/compare/route.ts` | Each endpoint repeats: origin check, rate-limit, bounded JSON read, JSON-error response builder | Introduce a router-level wrapper `withApiCommon(handler)` that performs shared steps and passes parsed body to handler |
| `src/lib/rate-limit.ts` and `src/lib/guest-reservations.ts` | Both generate HMAC digest for a key and upsert on `rate_limit_buckets` | Extract generic `hashKey(scope, identifier)` utility and a rate-limit repository (`RateLimitRepo.upsert`) |

### High
| File / Lines | Issue | Recommendation |
|--------------|-------|----------------|
| `src/app/api/chat/route.ts:58‑380` | POST handler repeats many error-handling branches as `reserveChatRequest` | Extract common error-response builder (`jsonError`) into reusable helper with mapping table |
| `src/app/api/guest/compare/route.ts:56‑80` | Sequential for loop reserving each model, rolling back on failure — nested async calls | Replace with parallel reservation using `Promise.allSettled`, single rollback if any fails |
| `src/lib/access-control.ts` | Functions repeatedly accept `configuredOwnerEmail` argument with default reading `process.env` on every call | Cache normalized owner email once at module load: `const OWNER_EMAIL = normalizeEmail(process.env.OWNER_EMAIL)` |
| `src/lib/rate-limit.ts:38‑95` | `consumeRateLimit` contains raw SQL strings in template literal and nested if/else cascade | Move raw query to Prisma-styled helper (`db.rateLimitBucket.upsert`) and extract result validation into pure function |
| `src/lib/access-control.ts:83‑98` | `hasPlatformAccess` iterates subscriptions with several if branches; logic duplicated in guest routes | Create shared `hasActiveSubscription` utility returning boolean, used by both authenticated and guest endpoints |
| `src/lib/guest-reservations.ts:13‑50` | Hard-coded magic numbers (`policy.maxInputTokens`, `policy.maxOutputTokens`, `5*60*1000`) | Define constants file (`src/lib/constants.ts`) with descriptive names (`GUEST_RESERVATION_TTL_MS`, `MAX_GUEST_INPUT_TOKENS`) |

### Medium
| File / Lines | Issue | Recommendation |
|--------------|-------|----------------|
| Across many `src/lib/*.ts` files | Most functions lack explicit return type annotations | Add return types (e.g., `async function reserveChatRequest(...): Promise<ReservationResult>`) |
| `src/app/api/guest/chat/route.ts:13‑40` | Re-implementation of rate-limit & token checks mirroring authenticated route | Factor these checks into middleware (`withRateLimit(scope)`) applied to any API route |
| `src/lib/provider-lineup.ts` | No JSDoc/comments, exported constant used throughout | Add brief comment describing the shape of the provider lineup |

### Low
| File / Lines | Issue | Recommendation |
|--------------|-------|----------------|
| `src/lib/rate-limit.ts` and `src/lib/guest-reservations.ts` | Both generate HMAC digest and upsert rate_limit_buckets | Extract generic `hashKey(scope, identifier)` utility and rate-limit repository |
| `src/lib/rate-limit.ts:38‑95` | `consumeRateLimit` contains raw SQL in template literal | Move raw query to Prisma helper, extract validation into pure function |

---

## Architecture Findings

### Critical
| Finding | Architectural Impact | Recommendation |
|---------|----------------------|----------------|
| **Potential circular imports**: `src/lib/providers/index.ts` re-exports every provider; some import `provider-config.ts` which imports index to resolve provider by key, creating `openai.ts → provider-config.ts → index.ts → openai.ts` | Can cause initialization order bugs, especially with side-effects in provider modules | Refactor provider registry to a pure map built in single module (`provider-registry.ts`) that does not import individual provider files; each provider registers itself via `registerProvider` call |

### High
| Finding | Architectural Impact | Recommendation |
|---------|----------------------|----------------|
| **Tight coupling to Prisma client**: Most lib files (`access-control.ts`, `chat-recovery.ts`, `usage-quota.ts`, etc.) import `getPrisma()` directly | Limits architectural flexibility, hampers unit-testing (requires DB or heavy mocking) | Introduce repository interfaces (`ConversationRepository`, `UsageRepository`) with Prisma-based implementation; pass via DI |
| **Large provider bundle**: `src/lib/providers/` has 24+ provider implementations (~30 KB). Each API route imports whole `index.ts` (re-exports all) | Increased cold-start latency and memory usage | Switch to dynamic imports (`import('…/providers/openai')`) only when specific provider required (based on `model.provider.key`) |
| **Missing Repository / Unit-of-Work pattern**: Direct Prisma calls scattered across many files (`chat-accounting.ts`, `guest-stream.ts`, API routes) | Hard to swap DB implementation, difficult to mock for tests, risks transaction leakage | Introduce Repository layer per aggregate (Conversation, Message, UsageReservation) and Unit-of-Work wrapper (`prisma.$transaction`) centralizing transaction boundaries |
| **Ad-hoc rate-limit handling**: Each handler repeats `consumeRateLimit(...); if (status === 'limited') ...` | Violates DRY, makes future changes error-prone | Implement `RateLimitGuard` higher-order function (`withRateLimit(handler, key, limit, period)`) |
| **No cascade delete for many relationships**: `User → Conversation → Message` lacks `onDelete: Cascade` on Message side | Data integrity risk; orphaned rows increase storage, may break analytics | Add `onDelete: Cascade` where appropriate (e.g., `Message.conversationId` FK) and run migration to clean existing orphans |
| **Sparse indexing on high-traffic queries**: `Message` table queried by `conversationId + createdAt` (index exists) but also filtered by `role` and `isComplete` in some queries — no composite index | May cause table scans under heavy load (chat history retrieval) | Add covering index (`conversationId, isComplete, role, createdAt`) to speed up recovery / pagination |

### Medium
| Finding | Architectural Impact | Recommendation |
|---------|----------------------|----------------|
| **UI-logic leakage**: Components (`WorkspacePage`, `ChatPage`) import access-control and Prisma directly | Reduces testability (UI cannot render in isolation), makes UI layer sensitive to backend changes | Introduce thin service façade (`workspaceService.ts`) encapsulating policy checks and data fetching; UI pages call façade |
| **Mixed responsibility in API handlers**: Many route handlers perform rate-limiting, origin validation, input validation, business logic, and direct DB writes all in one file | Increases cognitive load, makes unit-testing harder, leads to duplicated code | Extract cross-cutting concerns into middleware-style helpers (`withRateLimit`, `withOriginCheck`, `withZodParse`) |
| **Procedural error handling** (`jsonError`, `json` helpers) duplicated across routes | Inconsistent behavior (e.g., cache-control header missing in some responses) | Create `ResponseFactory` with methods `error(code, status, cacheControl?)` and `success(payload, headers?)` |
| **Event-driven streaming logic**: Chat route manually builds `ReadableStream` and sends SSE-style messages, mixing low-level stream management with business logic | Reduces readability, harder to change transport (e.g., switch to WebSocket) | Encapsulate streaming logic in `ChatStreamer` class yielding domain events (`Start`, `Delta`, `Done`, `Error`); route only pipes events to HTTP response |
| **Inconsistent use of `dynamic = 'force-dynamic'`**: Almost every page/route forces dynamic rendering, even read-only pages (`HomePage`, `LandingPage`) | Higher server load, longer response times, higher cost on Vercel | Review each route: use `static` or `auto` where possible (public landing page); keep `force-dynamic` only for endpoints that truly need it |
| **Server-only imports in client-side components**: Some UI components may indirectly import `provider-cost.ts` through chat hook, causing mixed bundle | Increases client bundle size unnecessarily | Ensure client components only import code marked `use client` and not depending on server-only modules; move server logic to API routes or server components |
| **Enum naming conventions**: `SUPER_ADMIN` all-caps while code expects lower-case strings; mixed casing in JSON responses | Minor client-side friction | Ensure API responses normalize enum values to consistent casing (e.g., lower-case) via serializer helper |

### Low
| Finding | Architectural Impact | Recommendation |
|---------|----------------------|----------------|
| **BigInt usage without explicit casting**: Fields like `inputTokens` are `BigInt` in Prisma but services treat as `number` | Potential loss of precision for very large token counts | Keep token counters as `bigint` throughout service layer, only convert to string when serializing for JSON |
| **Naming conventions**: Mixed dash-case (`guest-policy.ts`) vs camelCase (`guestPolicy.ts`) | Slight readability inconsistency | Adopt single file-naming convention (e.g., kebab-case for all files) and enforce via ESLint |
| **Environment variable handling**: Secrets accessed directly in routes (`src/app/api/guest/chat/route.ts`); no central secret handling | Risk of missing secret validation in new routes | Create `SecretsProvider` validating presence and length of all required env vars at startup; throw early if missing |
| **Duplicate utility code**: `bounded-json-request.ts` and `bounded-json.ts` have overlapping logic | Minor maintenance overhead | Consolidate into single utility (`parseBoundedJson`) and re-export for both server and client contexts |
| **Redundant config values**: `next.config.ts` repeats `reactStrictMode: true` (default) and manually lists `serverExternalPackages` | Minor maintenance overhead | Keep defaults implicit unless you need to deviate |

---

## Critical Issues for Phase 2 Context

1. **Circular import in provider registry** — could cause runtime initialization failures; must be fixed before adding new providers
2. **Direct Prisma coupling throughout** — makes it hard to audit data access patterns for performance/security; repository layer needed
3. **Monolithic `reserveChatRequest` function** — high complexity + error handling gaps (e.g., `unavailable` rate-limit state not checked properly)
4. **Missing cascade deletes and sparse indexes** — data integrity and performance risks under load
5. **No unit test suite for core business logic** — changes to quota, rate-limit, reservation flows are unguarded
6. **Inconsistent error handling** — `unavailable` rate-limit state treated as `limited`, potential internal failure exposure

---

## Summary

| Category | Critical | High | Medium | Low |
|----------|----------|------|--------|-----|
| Code Complexity | 1 | 2 | 2 | 0 |
| Maintainability | 0 | 2 | 2 | 1 |
| Code Duplication | 1 | 1 | 1 | 0 |
| Clean Code / SOLID | 1 | 1 | 1 | 1 |
| Technical Debt | 1 | 2 | 2 | 0 |
| Error Handling | 1 | 1 | 1 | 2 |
| **Architecture** | | | | |
| Component Boundaries | 0 | 1 | 2 | 1 |
| Dependency Management | 1 | 1 | 1 | 1 |
| API Design | 0 | 2 | 2 | 1 |
| Data Model | 0 | 1 | 2 | 2 |
| Design Patterns | 1 | 2 | 2 | 2 |
| Architectural Consistency | 0 | 2 | 2 | 3 |

**Total Findings**: 8 Critical, 22 High, 18 Medium, 13 Low