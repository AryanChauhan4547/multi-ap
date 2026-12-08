# OmniAI Studio application security audit

**December 7, 2026. Production readiness is unverified.** This assessment covers a local checkout of the Next.js application, Prisma/PostgreSQL access, authentication and authorization, media and file handling, billing and automation callbacks, and dependency metadata. The API inventory contained 155 route source files. Inventory and targeted inspection do not establish that every route was exercised. Tests used local code and fixtures. No third-party systems were tested for vulnerabilities.

## Confirmed findings and remediation

| Priority | Location | Finding and impact | Disposition |
|---|---|---|---|
| High, defense in depth | `prisma/migrations/` | No RLS enablement or policy SQL was found in the application migrations. Application query predicates carry the tenant isolation burden. | Open. Verify deployed policies and effective app role. RLS must be rolled out with transaction-scoped identity and separate service roles after mapping all legitimate reads and writes. |
| Medium | `src/middleware.ts:14` | CSP permitted string evaluation in production, weakening the browser's defense against script injection. | Fixed. Only development enables it. Production and test mode assertions cover the policy. Browser compatibility of the deployed policy remains unverified. |
| Medium | `src/app/api/automation/webhook/[taskId]/route.ts:27` | The route buffered the body before checking its size. Text decoding also preceded signature verification. | Fixed. The route caps streamed bytes at 64,000 and verifies the HMAC over the received bytes. The route regression covers valid signatures, rejection, and a body beyond the bound. |
| Medium | `src/app/api/media/image-webhooks/route.ts` | The image callback uses a shared bearer secret, accepts the cron secret as a fallback, reads unbounded JSON, coerces an unchecked payload, and returns an internal error message. A valid bearer credential permits submitting new ingestion jobs. | Open. Agree on signed event delivery with senders, isolate the credential, validate and bound payloads, return generic errors, and enforce idempotency. |
| Medium | `src/app/api/automation/webhook/[taskId]/route.ts` | Body integrity alone provides no freshness or durable replay rejection. | Open. Coordinate a signed timestamp and event identifier with senders and persist accepted IDs atomically with job dispatch. |

## Control results

| Control | Status | Evidence and coverage |
|---|---|---|
| 1. Row Level Security | FAIL | No policy SQL found in repo migrations. Deployed catalog and effective role privileges remain unverified. |
| 2. API authentication | BLOCKED | Session policy, guest-session and chat-reservation tests ran. A full authenticated and anonymous endpoint matrix was not executed. |
| 3. Server-side trust enforcement | BLOCKED | Conversation and admin policy fixtures exercise server decisions. Coverage across all protected mutations and roles remains incomplete. |
| 4. Rate limiting | BLOCKED | Rate-limit contract and proxy-address tests ran. Production ingress trust and concurrent enforcement across instances remain unverified. |
| 5. Input validation and sanitization | FAIL | Image ingestion has an unchecked JSON cast and unbounded parse. Markdown and bounded-body fixtures cover separate paths. |
| 6. Parameterized queries | PASS | Scoped to the checked source and ORM paths. Source search found no unsafe Prisma raw calls under `src`. The application suite exercised ordinary Prisma-facing flows. No live SQL injection test was performed. |
| 7. CORS and CSRF | BLOCKED | HTTP security and browser-session fixtures cover application origin handling. Public ingress response behavior remains unverified. |
| 8. HTTPS | BLOCKED | Production middleware HSTS assertion passed. The local listener is HTTP and cannot establish deployed TLS, redirect, or cookie behavior. |
| 9. IDOR prevention | BLOCKED | Conversation management fixtures verify owner-scoped operations against mock persistence. Authenticated two-account tests across storage, projects, jobs, and billing remain unverified. |
| 10. Production debug and errors | FAIL | Image webhook returns raw exception messages. Production deployment mode and secret redaction across logs remain unverified. |
| 11. CAPTCHA or equivalent | BLOCKED | Registration has verification and account/IP throttling. No CAPTCHA implementation was found. Production anti-bot coverage and effectiveness remain unverified. |
| 12. Admin audit logging | BLOCKED | Admin policy, account lock, and subscription-assignment tests cover selected operations. Completeness, log privileges, and retention at deployment remain unverified. |
| 13. Private storage | BLOCKED | Deployment storage policies, private object access, and signed URL expiration were not verified. |
| 14. Admin route protection | BLOCKED | Admin and guest policy fixtures verify selected server-side decisions. A live member/admin/owner route matrix remains outstanding. |
| 15. Vulnerable dependencies | PASS | `npm audit --omit=dev --json` reported zero known vulnerabilities in the production dependency graph at audit time. |
| 16. File uploads | BLOCKED | Chat attachment and extraction tests cover selected handlers. End-to-end signature, size and ownership coverage across upload routes remains unverified. |
| 17. Independent review | BLOCKED | A separate source review of webhook logic identified both callback findings. No Claude review was performed and a complete independent review is outstanding. |
| 18. Security headers | BLOCKED | Middleware tests verified CSP, HSTS, frame restrictions, and nosniff. Deployed headers and compatibility require browser verification. |
| 19. Webhook signatures and replay | FAIL | Automation HMAC verification now uses bounded raw bytes. Image webhook is bearer-authenticated. Automation replay protection remains absent. Stripe and Razorpay have signature logic in source. Live delivery and replay handling were not verified. |

## Additional security coverage

- Access control, privilege escalation, IDOR, session handling, and authentication bypass were checked through selected policy and ownership fixtures. Live account isolation remains outstanding.
- Markdown rendering, origin validation, proxy address handling, and attachment parsing have automated coverage. Complete XSS, CSRF, SSRF, path handling, open redirect, and upload coverage across all routes remains outstanding.
- The Git filename inventory exposed only the tracked `.env.example` among environment files. Secret scanning of Git history, deployment settings, logs, and credential stores remains outstanding.
- OAuth, registration and Stripe fixtures cover selected account and payment behavior. Production recovery, billing idempotency, callback permissions, and service-account privilege tests remain outstanding.

## Verification

| Command | Result |
|---|---|
| `npx tsc --noEmit` | Passed after the source edits. |
| `npm test` | 1,420 passed, 0 failed. Docker Desktop was running for the isolated Node sandbox test. |
| `npm audit --omit=dev --json` | Zero reported vulnerabilities. |
| `node scripts/verify-protected-checksums.mjs` | 24/28 passed. Existing checkout differences affect the image-search route, image gallery, adult video search, and video search client. The audit did not edit those files or the manifest. |
| Protected browser regression suite | 15 passed and 18 failed in 33 executed checks on the local server. I1-T2 was excluded from this run. Failures included adult video access and controls, image entitlement and rendering, and workspace navigation timeouts during typography checks. |

## Files changed for this audit

- `src/middleware.ts`
- `src/app/api/automation/webhook/[taskId]/route.ts`
- `tests/security-headers.test.mjs`
- `tests/automation-webhook-body.test.mjs`
- `docs/security/2026-12-07-application-audit.md`
- `CODEX-TAKEOVER-CHECKPOINT.md`

## Test follow-up

- `npm test` passed all 1,422 tests.
- The browser fixtures now use an active test plan. Page navigation waits for DOM readiness and explicit controls so unrelated background requests cannot block the assertions.
- Image Search exposes the existing Trending & Fresh panel again. Its protected checksum was already mismatched before this edit. The original checksum manifest remains intact, and the verifier still reports 24 of 28 matching files.
- The production build passed. Authenticated Chromium passed all 33 executed protected browser checks in 41.4 seconds, including all 12 Video Search checks and the inline Chat gallery. The inline Chat check now waits for model selection before submitting. I1-T2 was excluded from execution.

## Image proxy regression follow-up

I1-T2 now checks HTTP rejection of malformed input and uses injected host validation and fetch functions to verify that denied hosts and credentialed URLs never reach outbound fetch. The focused check passed against the local production preview. All 19 image-proxy resilience tests passed. A full development-server run passed 30 of 34 checks with zero skipped. V3-T2 through V6-T2 failed during Video Search interactions.

## Protected checksum recovery

The original ImageSearchGallery.tsx was recovered from Git blob `e59fc551f2f5266f52fe288bc1ac64fe0c15516a` and confirmed against the manifest. Restoring it made the checksum verifier report 25/28, but targeted ESLint reported four React effect errors in that exact source. The tested gallery version was restored and passes targeted lint. Scanning all 2,890 local Git blobs yielded no hash match for the three other changed files. Searches of local Codex worktrees, the Kilo worktree pool, the Codex workspace, and Trash yielded no additional candidates. Time Machine listed no local snapshots. The original manifest remains intact at 24/28.

## Remaining production verification

1. The configured local PostgreSQL connection used a superuser with BYPASSRLS, and none of the 51 public tables had RLS enabled. Obtain the staging database role and table policy inventory. Check policies using the real app role and two disposable accounts before granting production readiness. Verify background job and billing identities independently.
2. In staging, run the full role and resource matrix and check TLS, HTTP redirects, effective CORS, cookie attributes, production headers, log redaction, and private storage policies.
3. Coordinate sender support for signatures and replay protection. Assign the image callback its own secret, update senders, add signed freshness and event IDs, and verify duplicate deliveries stay idempotent.
4. Verify ingress rate limits and enrollment abuse controls under the actual proxy configuration. If a challenge provider is needed, configure its server secret and public site key in the deployment and validate responses server-side before accepting submissions.
5. Reconcile the four protected-file differences with the maintainer before changing the baseline.

Final protected browser rerun on a fresh standalone production preview with current static assets and local configuration passed 34/34 in 45.116 seconds, with zero failures or skips (exit 0). All four Video Search checks that failed in development passed in this run. The original checksum comparison remains 24/28.
