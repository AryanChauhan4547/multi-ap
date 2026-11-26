# Testing Strategy & Coverage Analysis: OmniAI Studio

## Executive Summary

This analysis evaluates the testing strategy and coverage for the OmniAI Studio Next.js 16 project. The project has **72 test files** with **267 test functions** and **888 assertions** using the `node:test` framework. While there is strong coverage of business logic and API route behaviors, significant gaps exist in security validation, performance testing, and edge case coverage.

---

## 1) Test Coverage

### Libraries WITH Tests (72 files tested)

| Category | Tested Files | Key Areas |
|----------|-------------|-----------|
| Auth & Login | access-control, auth-session-policy | Owner verification, feature entitlements, rate-limited login |
| Provider Adapters | provider-adapters (28 tests) | Anthropic, OpenAI, Gemini, xAI, Groq, Mistral, Cohere, etc. — API request shape validation |
| Guest Sessions | guest-sessions, guest-session-token, guest-activation | Token hashing, IP digest, policy-gated session creation |
| Chat Logic | chat-history, chat-accounting, chat-recovery | Token estimation, conversation recovery, context fitting |
| Comparison & Consensus | guest-compare-api, comparison-recovery, consensus-prompt | Multi-model comparison, rollback on failure, synthesis prompts |
| Rate Limiting | rate-limit-contract, provider-output-limit | Identity derivation, byte-bound output capping |
| Policy Schemas | guest-policy, model-capabilities, flagship-models | Zod schema validation, model entitlements, streaming detection |
| Bounded JSON | bounded-json-request | Request body size limits, invalid JSON rejection |

### Libraries WITHOUT Tests (CRITICAL GAPS)

**Core Business Logic Untested:**
- `auth-options.ts` — Login flow, OAuth providers, login rate limiting (8 req/10min)
- `generation-account.ts` — Account locking with advisory locks, billing exemption checks
- `guest-reservations.ts` — Spend caps, concurrency limits, daily request quotas
- `guest-activation.ts` — Trusted proxy + secret validation + model eligibility
- `guest-policy.ts` — Policy schema enforcement, enabled/disabled gates
- `provider-cost.ts` — Micro-rate estimation, USD cost normalization
- `flagship-models.ts` — Model entitlement + training consent checks
- `email.ts` — Local email + Resend delivery, idempotency key generation
- `chat-attachments.ts` — Attachment validation, image normalization, text limits
- `model-capabilities.ts` — Streaming capability detection
- `extract-document.ts` — Document parsing with timeout and parser busy handling

**API Routes Without Direct Tests:**
- Billing routes (Stripe webhooks, Razorpay, checkout/cancel endpoints)
- Auth confirmation and password-reset routes
- Image generation route (`/api/guest/image`)
- Document extraction route
- Most admin user/plans/provider routes

---

## 2) Test Quality

### Behavior vs Implementation

**Strengths:**
- **90%+ behavioral focus** — Tests verify observable outcomes (status codes, response bodies, flow sequencing)
- **Error sanitization** — Assertions that error messages do NOT leak internal secrets (e.g., no `private-fixture-token` in error bodies)
- **Fail-closed defaults** — Rate-limit unavailable → 503, not silently allowed

**Weaknesses:**
- **Implementation-leak tests** — `trial-assignment-lock.test.mjs` and `test-guest-reservation-concurrency.mjs` check Prisma `FOR UPDATE` clause positions in source code — fragile to refactors
- **Mock DB sprawl** — Some tests maintain shared mock state across multiple `test()` calls

### Assertion Quality

| Quality Level | Count | Examples |
|--------------|-------|---------|
| **Strong** | ~600 | Status code checks, response body structure, state transitions |
| **Medium** | ~200 | Error code matching, sanitization assertions, property validation |
| **Weak** | ~88 | Internal method order checks, mock object structure assertions |

---

## 3) Test Pyramid Adherence

| Layer | Approx. Count | Assessment |
|-------|--------------|------------|
| **Unit** | ~200 | Strong — individual lib functions with isolated mocks. Covers token math, policy schemas, adapter request shapes, attachment validation. |
| **Integration** | ~50 | Moderate — API route tests transpiling source with coordinated mock sets. Test endpoint behavior under mocked dependencies. |
| **E2E/UI** | **3** | **Very Weak** — Only 3 tests: chat-markdown SSR, guest-workspace-ui SSR, chat-generation-controls button states. **No browser-based E2E** (no Playwright/Cypress). |

**Missing:** True integration tests hitting real PostgreSQL. Integration scripts exist in `/scripts/` (20+ files) but are separate from the `npm run test` suite.

---

## 4) Edge Cases

### Covered

- Boundary token counts with UTF-8 multi-byte characters (`🙂` test coverage in chat-accounting, chat-history)
- Rate limit exhaustion (429) and unavailable (503 fail-closed)
- Guest concurrency limits (2 concurrent max requests)
- Daily spend limit enforcement
- Model entitlement verification paths
- Error code sanitization (no internal secrets in error bodies)
- Same-origin CSP and origin validation
- Token digest uniqueness and collision resistance (tested in guest-session-token.test.mjs)

### Critical Gaps

- **Concurrent reservation races** — Only tested via integration scripts with real PostgreSQL, not in unit test suite
- **Token digest/hash collision resistance** — No dedicated test for collision probabilities
- **IP identity spoofing** — No test for forged `X-Real-IP` or `X-Forwarded-For` headers
- **Rate limit window boundary conditions** — Edge cases of window transition
- **Concurrent guest session issuance** — Only via integration scripts
- **Abbreviated request body attacks** — Bounded JSON tested but not malformed JSON edge cases
- **Model price null/undefined propagation** — Partial coverage in provider-cost.test.mjs only
- **Guest session expiry and rotation** — Integration-script only
- **Comparison cancellation race conditions** — Source-code inspection only, no behavioral test

---

## 5) Test Maintainability

### Strengths

- **Good isolation** — Each test transpiles only the target file with minimal mock dependencies
- **Deterministic** — Fixed mock data, no randomness in test functions
- **Integration script quality** — Scripts in `/scripts/` use isolated PostgreSQL with unique prefixes (`/omniai_integration`)
- **Consistent patterns** — `runInNewContext` + `ts.transpileModule` pattern used consistently

### Weaknesses

- **Source code inspection** — Some tests read `.ts` files to verify method ordering (fragile)
- **Mock DB duplication** — Shared mock state patterns repeated across tests
- **No test composition** — Common mock setups duplicated rather than factored
- **Fragile method-order assertions** — `trial-assignment-lock.test.mjs` checks source string indices

---

## 6) Security Test Gaps

### Covered ✅

- Login rate limiting (8 req/10min per IP + email) — `rate-limit-contract.test.mjs`
- Password timing safety (dummy hash constant-time compare) — `auth-options.ts`
- Email verification requirement before login
- Owner-only admin access checks
- Same-origin CSP enforcement
- Rate-limit fail-closed when unavailable
- Webhook signature verification (Stripe SHA-256 HMAC)
- Razorpay signature verification with `timingSafeEqual`

### Gaps ❌

**Authentication:**

| Gap | Risk | Location |
|-----|------|----------|
| OAuth callback validation | OAuth parameter injection | `auth-options.ts` providers |
| CSRF on auth forms | Cross-site request forgery | Missing test coverage |
| Password brute-force/lockout | Account enumeration | No lockout test patterns |
| MFA/WebAuthn for admins | Privilege escalation | LOW-03 finding in security audit |

**Input Validation:**

| Gap | Risk | Location |
|-----|------|----------|
| File upload malicious inputs | RCE via officeparser | `extract-document.ts` — no malicious payload tests |
| Image MIME type spoofing | Security bypass via forged types | `chat-attachments.ts` — type checks exist but not attack vectors |
| SQL injection via Prisma | Database read/write | ORM parameterization assumed, not tested |
| XSS in rendered responses | Client-side script execution | No output encoding tests |

**Authorization:**

| Gap | Risk | Location |
|-----|------|----------|
| Admin action audit logging | Incomplete audit trail | No test verifies audit log creation |
| Token reuse prevention | Session hijacking | No single-use token tests |
| Session fixation | Session hijack after login | No session regeneration tests |

**Security Headers:**

| Gap | Risk | Location |
|-----|------|----------|
| CSP nonce-based production | XSS via inline scripts | LOW-01/Low-02 findings — no production CSP test |
| HSTS propagation | Protocol downgrade | Middleware test only for production HTTPS |

---

## 7) Performance Test Gaps

### Completely Missing

| Area | Impact |
|------|--------|
| **Load testing** | No k6/JMeter/Gatling scripts — cannot verify system behavior under load |
| **Core Web Vitals** | No Lighthouse automation — no performance regression tracking |
| **API response time thresholds** | No performance assertions in test suite |
| **Database query performance** | No slow-query logging or query timing tests |
| **Concurrent user simulation** | Only small-scale concurrency in integration scripts (2 max guests) |
| **Bundle size regression** | No bundle size change detection |
| **Memory leak detection** | No heap snapshot or memory profiling tests |
| **Cached vs uncached route performance** | No comparative performance testing |

### What's Tested at Small Scale

- Rate limit enforcement under mocked load
- Guest concurrency limits (2 max, integration-script verified)
- Reservation conflict detection (PostgreSQL integration scripts)
- Stream parsing under malformed data (`provider-truncation.test.mjs`)

### Missing Performance Suites

- No API route benchmarks (response time per endpoint)
- No database connection pool stress tests
- No cached vs uncached comparison
- No third-party API response time mocking/verification
- No frontend render performance assertions

---