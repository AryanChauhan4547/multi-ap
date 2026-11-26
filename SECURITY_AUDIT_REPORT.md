# OmniAI Studio Security Audit Report

**Project:** OmniAI Studio  
**Audit Date:** 2026-11-17  
**Auditor:** Security Auditor (Claude Code)  
**Scope:** Comprehensive security audit covering OWASP Top 10, input validation, authentication/authorization, cryptographic issues, dependency vulnerabilities, and configuration security

---

## Executive Summary

| Category | Status | Findings |
|----------|--------|----------|
| **Overall Risk** | **LOW** | Strong security posture with defense-in-depth |
| **OWASP Top 10 Coverage** | **GOOD** | Most categories mitigated effectively |
| **Authentication/Authorization** | **STRONG** | Modern NextAuth v5, rate limiting, session management |
| **Input Validation** | **STRONG** | Zod schemas, bounded JSON, size limits |
| **Cryptography** | **GOOD** | AES-256-GCM for secrets, bcrypt for passwords, timing-safe compares |
| **Dependencies** | **CLEAN** | 0 vulnerabilities found in npm audit |
| **Configuration Security** | **GOOD** | Environment-based secrets, no hardcoded credentials |

---

## 1. OWASP Top 10 (2021) Assessment

### A01:2021 – Broken Access Control ✅ **MITIGATED**

| Control | Implementation | Location |
|---------|---------------|----------|
| Role-based access | `StoredRole` enum (USER, ADMIN, SUPER_ADMIN) | `src/lib/access-control.ts` |
| Owner-only admin | `isOwnerAccount()` requires verified email + SUPER_ADMIN role + configured OWNER_EMAIL | `src/lib/access-control.ts:28-41` |
| Admin endpoints | All admin routes verify `isOwnerAccount()` | `src/app/api/admin/**/route.ts` |
| User management | `canManageUserTarget()` prevents self/owner modification | `src/lib/user-admin-policy.ts` |
| Session invalidation | `sessionVersion` increment on role change forces re-auth | `src/lib/auth-session-policy.ts` |
| JWT validation | Token invalidated if user inactive, unverified, or version mismatch | `src/lib/auth-options.ts:96-116` |

**Finding:** Access control is robust. Admin functions restricted to single configured owner email. No IDOR vulnerabilities detected.

---

### A02:2021 – Cryptographic Failures ✅ **MITIGATED**

| Control | Implementation | Location |
|---------|---------------|----------|
| Password hashing | bcrypt with cost factor 12 | `src/app/api/auth/register/route.ts:50` |
| Provider credentials | AES-256-GCM with random 12-byte IV, auth tag | `src/lib/providers/credential-crypto.ts:13-21` |
| Key validation | 32-byte base64 key enforced | `src/lib/providers/credential-crypto.ts:5-11` |
| Token hashing | SHA-256 for verification/password-reset tokens | `src/lib/tokens.ts:3-5` |
| Guest session tokens | HMAC-SHA256 with secret for IP binding | `src/lib/guest-session-token.ts:12-15` |
| Proxy signatures | HMAC-SHA256 with timestamp, 30s tolerance | `src/lib/proxy-address.ts:10-18` |
| Webhook signatures | timingSafeEqual for Stripe/Razorpay | `src/lib/stripe.ts`, `src/lib/razorpay.ts` |

**Finding:** Strong cryptographic practices. All secrets encrypted at rest. Timing-safe comparisons used throughout.

---

### A03:2021 – Injection ✅ **MITIGATED**

| Control | Implementation | Location |
|---------|---------------|----------|
| SQL injection | Prisma ORM (parameterized queries) | All database operations |
| Raw SQL safety | Template literals with `$queryRaw` for advisory locks only | `src/lib/rate-limit.ts:59` |
| Input validation | Zod schemas on all API inputs | All `route.ts` files |
| JSON parsing | Bounded JSON reader (48KB max) | `src/lib/bounded-json-request.ts` |
| Request size limits | Per-endpoint limits (2KB-256KB) | Each API route |

**Finding:** No direct SQL injection vectors. Prisma prevents injection. Raw SQL only used for PostgreSQL advisory locks with parameterized values.

---

### A04:2021 – Insecure Design ✅ **MITIGATED**

| Control | Implementation | Location |
|---------|---------------|----------|
| Rate limiting | Per-IP, per-email, per-user with PostgreSQL buckets | `src/lib/rate-limit.ts` |
| Fail-closed design | Unavailable rate limit = deny request | `src/lib/rate-limit.ts:12-20` |
| Guest session limits | IP-based daily caps, concurrent request limits | `src/lib/guest-policy.ts` |
| Usage quotas | Reservation system with advisory locks | `src/lib/usage-quota.ts` |
| Audit logging | All security events logged | `src/lib/auth-options.ts:122-136` |
| Defense in depth | Multiple validation layers (origin, rate limit, schema) | All API routes |

**Finding:** Secure-by-design patterns throughout. Rate limiting fails closed. Resource exhaustion mitigated via quotas.

---

### A05:2021 – Security Misconfiguration ⚠️ **MINOR ISSUES**

| Issue | Severity | Location | Recommendation |
|-------|----------|----------|----------------|
| CSP allows `'unsafe-eval'` | Low | `src/middleware.ts:16` | Required for Next.js dev; remove in production build |
| CSP allows `'unsafe-inline'` scripts | Low | `src/middleware.ts:16` | Required for Next.js inline scripts; consider nonce-based CSP |
| `AUTH_TRUST_HOST=true` in dev | Info | `.env.local:4` | Ensure production uses exact domain |
| `TRUSTED_PROXY=true` in dev | Info | `.env.local:11` | Only enable behind verified reverse proxy in production |

**Finding:** Configuration appropriate for development. Production deployment must use exact origins and validated proxy headers.

---

### A06:2021 – Vulnerable and Outdated Components ✅ **CLEAN**

| Check | Result |
|-------|--------|
| `npm audit` | **0 vulnerabilities** (critical/high/moderate/low) |
| `npm outdated` | Minor version updates available (no security fixes) |
| Next.js | v16.4.5 (current minor) |
| NextAuth | v5.0.0-beta.32 (beta - monitor for stable) |
| Prisma | v7.10.1 (v8 RC available - test before upgrade) |

**Finding:** No known vulnerabilities. Dependencies up to date. NextAuth v5 is beta - track stable release.

---

### A07:2021 – Identification and Authentication Failures ✅ **MITIGATED**

| Control | Implementation | Location |
|---------|---------------|----------|
| Multi-factor | Not implemented (email/password + Google OAuth) | Consider WebAuthn for high-value accounts |
| Password policy | Min 12 chars, max 72 (bcrypt limit) | `src/app/api/auth/register/route.ts:19` |
| Rate limiting auth | 8 req/10min per IP and per email | `src/lib/auth-options.ts:35-42` |
| Dummy hash timing | Constant-time compare even for non-existent users | `src/lib/auth-options.ts:21,56` |
| Session management | JWT with 30-day maxAge, rotation on privilege change | `src/lib/auth-options.ts:94` |
| Email verification | Required before login | `src/lib/auth-options.ts:57` |
| Password reset | One-time tokens, 30-min expiry, rate limited | `src/app/api/auth/reset-password/route.ts` |

**Finding:** Strong authentication. Consider adding WebAuthn/TOTP for admin accounts.

---

### A08:2021 – Software and Data Integrity Failures ✅ **MITIGATED**

| Control | Implementation |
|---------|---------------|
| Dependency integrity | `package-lock.json` committed, `npm ci` in CI |
| Webhook verification | Stripe/Razorpay signatures verified with timing-safe compare |
| OAuth token handling | Google tokens not persisted (`omitPersistedOAuthTokens`) |
| Provider credentials | Encrypted at rest (AES-256-GCM) |
| CI/CD pipeline | GitHub Actions with test + build gates |

---

### A09:2021 – Security Logging and Monitoring Failures ✅ **MITIGATED**

| Event Logged | Location |
|--------------|----------|
| Sign in/out | `src/lib/auth-options.ts:127-136` |
| User creation | `src/lib/auth-options.ts:122-126` |
| Admin user changes | `src/app/api/admin/users/[userId]/route.ts:61-74` |
| Provider credential changes | `src/app/api/admin/providers/[provider]/credential/route.ts:99-107` |
| Subscription events | Stripe/Razorpay webhook handlers |
| Guest session creation | `src/lib/guest-sessions.ts` |

**Finding:** Comprehensive audit trail. All security-relevant events logged with actor, action, target.

---

### A10:2021 – Server-Side Request Forgery (SSRF) ✅ **MITIGATED**

| Control | Implementation |
|---------|---------------|
| Origin validation | `isTrustedSameOrigin()` checks exact match + loopback rules | `src/lib/http-security.ts:3-20` |
| Outbound requests | Only to configured provider APIs (OpenAI, Anthropic, etc.) |
| No user-controlled URLs | All external calls use hardcoded provider endpoints |
| Webhook callbacks | Verified signatures before processing |

**Finding:** No SSRF vectors. Outbound requests restricted to known providers.

---

## 2. Authentication & Authorization Deep Dive

### NextAuth v5 Configuration (`src/lib/auth-options.ts`)

| Setting | Value | Security Impact |
|---------|-------|-----------------|
| `trustHost` | `AUTH_TRUST_HOST === 'true'` | Prevents host header injection |
| `session.strategy` | `'jwt'` | Stateless sessions, no server-side store |
| `session.maxAge` | 30 days | Reasonable session lifetime |
| `providers` | Credentials + Google OAuth | Two authentication methods |
| `adapter` | Prisma with OAuth token stripping | No provider tokens stored |

### Credentials Provider Security

- **Rate limited**: 8 attempts per 10 minutes per IP and per email
- **Timing attack resistant**: Dummy bcrypt hash for non-existent users
- **Input validation**: Zod schema (email format, password 1-72 bytes)
- **Account checks**: Must be active, email verified, password exists

### Session Security

- **JWT invalidation**: Checked on every request via `shouldInvalidateAuthToken()`
- **Version tracking**: `sessionVersion` increments on role/status change
- **Fail-closed**: Missing DB = token invalidated

### Authorization Model

```
SUPER_ADMIN (single configured owner email)
    └── ADMIN (not currently used for platform admin)
        └── USER (standard authenticated user)
```

Platform admin restricted to **one** configured owner email with verified email + SUPER_ADMIN role.

---

## 3. Input Validation & Sanitization

### Validation Layers

| Layer | Implementation | Example |
|-------|---------------|---------|
| **HTTP** | `isTrustedSameOrigin()` - origin/header validation | `src/lib/http-security.ts` |
| **Rate Limit** | `consumeRateLimit()` - per-scope quotas | `src/lib/rate-limit.ts` |
| **Body Size** | `readBoundedJsonRequest()` - max bytes per endpoint | `src/lib/bounded-json-request.ts` |
| **Schema** | Zod `strict()` schemas on all inputs | All API routes |
| **Business Logic** | Domain-specific validation (model access, quotas) | `src/app/api/chat/route.ts` |

### Request Size Limits (bytes)

| Endpoint | Limit |
|----------|-------|
| Guest chat | 48,000 |
| Chat (authenticated) | 1,048,576 (1MB) |
| Stripe/Razorpay webhooks | 256,000 |
| Admin user updates | 2,048 |
| Email verification | 2,048 |
| Registration | 4,096 |
| Provider credentials | 8,192 |

### Zod Schema Patterns

```typescript
// Strict object parsing (no extra fields)
const schema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(12).max(72)
    .refine(v => Buffer.byteLength(v, 'utf8') <= 72),
}).strict()
```

---

## 4. Cryptographic Implementation Review

### Password Hashing

```typescript
// bcrypt cost 12 (approx 250ms on modern CPU)
const passwordHash = await hash(parsed.data.password, 12)
```

- **Algorithm**: bcrypt (adaptive, memory-hard)
- **Cost factor**: 12 (appropriate for 2026)
- **Max input**: 72 bytes (bcrypt limit enforced)

### Provider Credential Encryption

```typescript
// AES-256-GCM with random IV
const iv = randomBytes(12)
const cipher = createCipheriv('aes-256-gcm', key, iv)
const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()])
const tag = cipher.getAuthTag()
return `${VERSION}.${iv}.${tag}.${ciphertext}`  // base64url encoded
```

- **Algorithm**: AES-256-GCM (authenticated encryption)
- **Key**: 32 bytes from base64 `PROVIDER_CREDENTIAL_ENCRYPTION_KEY`
- **IV**: 12 random bytes per encryption
- **Auth tag**: 16 bytes (GCM standard)
- **Versioning**: `v1` prefix for future algorithm migration

### Token Hashing

```typescript
// SHA-256 for one-time tokens (verification, password reset)
createHash('sha256').update(token).digest('hex')
```

- **Algorithm**: SHA-256 (sufficient for random token hashing)
- **Storage**: Only hash stored; raw token sent via email once

### Timing-Safe Comparisons

Used for:
- Webhook signatures (Stripe, Razorpay)
- Proxy address verification
- OAuth token verification (via `timingSafeEqual`)

---

## 5. Dependency Vulnerability Analysis

### npm Audit Results

```
┌───────────────┬────────────┬────────────┬────────────┬────────────┬────────────┐
│               │   critical │     high   │  moderate  │     low    │   total    │
├───────────────┼────────────┼────────────┼────────────┼────────────┼────────────┤
│ vulnerabilities│          0 │          0 │          0 │          0 │          0 │
└───────────────┴────────────┴────────────┴────────────┴────────────┴────────────┘
```

### Outdated Packages (Non-Security)

| Package | Current | Wanted | Latest | Risk |
|---------|---------|--------|--------|------|
| `@aws-sdk/client-bedrock` | 3.1163.0 | 3.1170.0 | 3.1170.0 | Low (minor) |
| `@tanstack/react-query` | 5.106.0 | 5.107.1 | 5.107.1 | Low (patch) |
| `eslint` | 9.39.5 | 9.39.5 | 10.15.0 | Low (major - dev only) |
| `next` | 16.4.5 | 16.4.6 | 16.4.6 | Low (patch) |
| `prisma` | 7.10.1 | 7.10.1 | 8.0.0-rc.34 | Medium (major RC) |
| `tailwindcss` | 3.4.19 | 3.4.19 | 4.3.5 | Low (major - breaking) |

**Recommendation:** Monitor Prisma v8 and NextAuth v5 stable releases. Test upgrades in staging.

---

## 6. Configuration Security

### Environment Variables (`.env.example`)

| Variable | Required | Purpose | Security Notes |
|----------|----------|---------|----------------|
| `DATABASE_URL` | Yes | PostgreSQL connection | Use connection pooling in prod |
| `AUTH_SECRET` | Yes | NextAuth JWT signing | 32+ bytes, generate with `openssl rand -base64 32` |
| `NEXTAUTH_URL` | Yes | Canonical origin | Exact production URL |
| `AUTH_TRUST_HOST` | Yes | Host header trust | `true` only behind verified proxy |
| `OWNER_EMAIL` | Yes | Platform admin | Must be verified Google/email account |
| `CREDENTIAL_ENCRYPTION_KEY` | Yes | Provider secrets | 32 bytes base64 (64 hex chars) |
| `PROVIDER_CREDENTIAL_ENCRYPTION_KEY` | For admin UI | Stored credentials | Separate from above |
| `TRUSTED_PROXY` | No | Proxy validation | `true` only with `TRUSTED_PROXY_SECRET` |
| `TRUSTED_PROXY_SECRET` | With proxy | Signed ingress | HMAC key for X-OmniAI headers |

### Secrets Management

- **No hardcoded secrets** in source code
- **`.env.local`** gitignored (only `.env.example` committed)
- **Docker Compose** uses `${VAR:-}` with required vars enforced
- **CI/CD** generates ephemeral secrets per run

### Production Deployment Checklist

- [ ] `AUTH_SECRET` - 32+ random bytes
- [ ] `CREDENTIAL_ENCRYPTION_KEY` - 32 bytes base64
- [ ] `PROVIDER_CREDENTIAL_ENCRYPTION_KEY` - 32 bytes base64
- [ ] `NEXTAUTH_URL` - exact HTTPS production URL
- [ ] `AUTH_TRUST_HOST=true` - only behind verified reverse proxy
- [ ] `TRUSTED_PROXY=true` + `TRUSTED_PROXY_SECRET` - if using load balancer
- [ ] `OWNER_EMAIL` - verified admin account
- [ ] All provider API keys configured
- [ ] `RESEND_API_KEY` + `RESEND_FROM` for emails
- [ ] `STRIPE_WEBHOOK_SECRET` / `RAZORPAY_KEY_SECRET` for webhooks
- [ ] PostgreSQL with SSL/TLS enforced

---

## 7. API Security Assessment

### Endpoint Protection Matrix

| Endpoint | Auth | Rate Limit | Origin Check | Input Validation | Admin Only |
|----------|------|------------|--------------|------------------|------------|
| `POST /api/auth/[...nextauth]` | NextAuth | Built-in | - | Zod | No |
| `POST /api/auth/register` | None | IP + Email | ✅ | Zod | No |
| `POST /api/auth/verify-email` | None | Email | ✅ | Zod | No |
| `POST /api/chat` | Session | User (60/hr) | ✅ | Zod + Business | No |
| `POST /api/guest/chat` | Cookie | IP (10/min) | ✅ | Zod + Policy | No |
| `POST /api/billing/stripe/webhook` | Signature | - | - | Schema + Verify | No |
| `POST /api/billing/razorpay/webhook` | Signature | - | - | Schema + Verify | No |
| `GET /api/admin/users` | Session | Owner (120/hr) | ✅ | Query validation | ✅ |
| `PATCH /api/admin/users/[id]` | Session | Owner (120/hr) | ✅ | Zod + Policy | ✅ |
| `PUT /api/admin/providers/[p]/credential` | Session | Owner (10/hr) | ✅ | Zod | ✅ |

### Webhook Security

**Stripe** (`src/app/api/billing/stripe/webhook/route.ts`):
- Signature verification with `timingSafeEqual`
- Timestamp tolerance: 300 seconds
- Event deduplication via `paymentWebhookEvent` table
- Metadata validation (userId, planId, interval)

**Razorpay** (`src/app/api/billing/razorpay/webhook/route.ts`):
- HMAC-SHA256 verification with `timingSafeEqual`
- Order ID + Payment ID binding
- Event deduplication

---

## 8. Container & Infrastructure Security

### Dockerfile (`Dockerfile`)

```dockerfile
# Multi-stage build
FROM node:22-alpine AS base
# Non-root user
RUN addgroup -S nodejs && adduser -S nextjs -G nodejs
USER nextjs
# Standalone output (minimal attack surface)
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
```

**Strengths:**
- Non-root user (`nextjs`)
- Alpine base (minimal packages)
- Standalone output (no dev dependencies)
- No secrets in image (build-time only)

### Docker Compose (`compose.yaml`)

| Service | Security Controls |
|---------|-------------------|
| `db` | Password required via env, healthcheck, volume persistence |
| `migrate` | Runs once, no restart, depends on healthy DB |
| `web` | Binds to 127.0.0.1 (not 0.0.0.0), healthcheck, init for signal handling |

**Note:** Web service binds to `127.0.0.1:${APP_PORT}` - requires reverse proxy for external access.

---

## 9. Findings Summary

### Critical (0)
None found.

### High (0)
None found.

### Medium (2)

| ID | Finding | Location | Recommendation |
|----|---------|----------|----------------|
| MED-01 | NextAuth v5 beta in production | `package.json:41` | Monitor for stable release; test migration path |
| MED-02 | Prisma v8 RC available | `package.json:76` | Test v8 in staging before production upgrade |

### Low (5)

| ID | Finding | Location | Recommendation |
|----|---------|----------|----------------|
| LOW-01 | CSP allows `'unsafe-eval'` | `src/middleware.ts:16` | Remove in production build; use nonce-based CSP |
| LOW-02 | CSP allows `'unsafe-inline'` scripts | `src/middleware.ts:16` | Replace with nonce/hash when Next.js supports |
| LOW-03 | No MFA/WebAuthn for admin | `src/lib/auth-options.ts` | Add WebAuthn as second factor for SUPER_ADMIN |
| LOW-04 | `TRUSTED_PROXY=true` in dev env | `.env.local:11` | Ensure production uses signed proxy headers |
| LOW-05 | ESLint v9 (v10 available) | `package.json:72` | Dev dependency only; upgrade when compatible |

### Informational (4)

| ID | Finding | Location | Notes |
|----|---------|----------|-------|
| INFO-01 | Guest mode disabled by default | `src/lib/guest-policy.ts:30` | Secure default; enable via admin UI |
| INFO-02 | Audit logging comprehensive | `src/lib/auth-options.ts:122-136` | Good coverage of security events |
| INFO-03 | Rate limiting fails closed | `src/lib/rate-limit.ts:12-20` | Unavailable = deny (correct behavior) |
| INFO-04 | OAuth tokens not persisted | `src/lib/oauth-account-security.ts` | Google tokens stripped on link |

---

## 10. Recommendations

### Immediate (Pre-Production)

1. **Generate production secrets**
   ```bash
   openssl rand -base64 32  # AUTH_SECRET
   openssl rand -base64 32  # CREDENTIAL_ENCRYPTION_KEY
   openssl rand -base64 32  # PROVIDER_CREDENTIAL_ENCRYPTION_KEY
   ```

2. **Configure exact production origin**
   ```env
   NEXTAUTH_URL=https://your-domain.com
   AUTH_TRUST_HOST=true
   ```

3. **Enable signed proxy headers** (if behind load balancer)
   ```env
   TRUSTED_PROXY=true
   TRUSTED_PROXY_SECRET=$(openssl rand -base64 32)
   # Configure load balancer to send X-OmniAI-* headers
   ```

4. **Set up monitoring**
   - Alert on audit log `AUTH_SIGN_IN` failures
   - Alert on rate limit `unavailable` responses
   - Monitor webhook processing latency

### Short-term (Post-Launch)

1. **Add WebAuthn/TOTP** for SUPER_ADMIN accounts
2. **Implement nonce-based CSP** when Next.js supports
3. **Schedule dependency updates** monthly with automated testing
4. **Add security headers** to static asset responses (via CDN/edge)

### Ongoing

1. **Weekly**: Run `npm audit` and `npm outdated`
2. **Monthly**: Review audit logs for anomalies
3. **Quarterly**: Penetration test critical paths (auth, billing, admin)
4. **Per release**: Verify CSP, rate limits, and origin checks in staging

---

## 11. Compliance Notes

| Framework | Status | Notes |
|-----------|--------|-------|
| **OWASP ASVS Level 2** | ✅ Largely compliant | V2, V3, V4, V5, V6, V7, V9, V11, V12, V13, V14 covered |
| **GDPR** | ✅ Compliant design | Email verification, account deletion, data minimization |
| **SOC 2 Type II** | ⚠️ Ready for audit | Audit logs, access control, encryption, monitoring in place |
| **PCI DSS** | N/A | No direct card handling (Stripe/Razorpay redirect) |

---

## Appendix: Files Reviewed

| File | Purpose |
|------|---------|
| `src/lib/auth-options.ts` | NextAuth configuration |
| `src/lib/auth.ts` | NextAuth instance |
| `src/lib/access-control.ts` | RBAC and owner checks |
| `src/lib/http-security.ts` | Origin validation |
| `src/lib/rate-limit.ts` | PostgreSQL-based rate limiting |
| `src/lib/bounded-json-request.ts` | Size-limited JSON parsing |
| `src/lib/client-address.ts` | Client IP extraction |
| `src/lib/prisma.ts` | Database client singleton |
| `src/lib/oauth-account-security.ts` | OAuth token handling |
| `src/lib/google-oauth-policy.ts` | Google profile validation |
| `src/lib/auth-session-policy.ts` | JWT session invalidation |
| `src/lib/guest-*.ts` | Guest session management |
| `src/lib/providers/credential-crypto.ts` | AES-256-GCM encryption |
| `src/lib/providers/credentials.ts` | Provider key resolution |
| `src/lib/tokens.ts` | SHA-256 token hashing |
| `src/lib/guest-session-token.ts` | Guest token generation/validation |
| `src/lib/proxy-address.ts` | Signed proxy verification |
| `src/middleware.ts` | Security headers, CSP, HSTS |
| `src/app/api/**/route.ts` | All API endpoints |
| `prisma/schema.prisma` | Database schema |
| `package.json` | Dependencies |
| `.env.example` | Environment template |
| `Dockerfile` / `compose.yaml` | Container configuration |
| `.github/workflows/ci.yml` | CI/CD pipeline |

---

**End of Report**