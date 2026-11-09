# Guest Mode: implementation and activation

Updated 2026-11-09. The core local guest chat, history and verified account conversion flow is operational at http://localhost:3217/guest. The full Guest Mode requirement still has gaps: conversation context, comparison, optional images, independent model/feature quotas, CAPTCHA/abuse tooling, stale reservations and browser-driven verification. The full SaaS is not declared complete.

The local demo enables only the verified anonymous OVH Qwen route: 3 requests/session, 5/day/network, one concurrent request, two-hour expiry, a conservative 1,000-token input bound and 2,048 output tokens. One real verification request consumed anonymous allowance. The owner controls settings through /admin; code defaults remain disabled. Provider limits still apply.

## Implemented

Anonymous session tokens are random, stored only as hashes, and bound to a keyed network digest. Issuance uses host-only HttpOnly/SameSite Strict cookies and Secure production cookies. Persistent creation throttles and globally serialized request reservations prevent refreshing or clearing a cookie from resetting the shared daily network budget. Missing configuration, secret, trusted network identity, or enabled policy fails closed.

`POST /api/guest/chat` accepts only a registry model ID, unique request ID and bounded prompt. The request body is capped at 48 KB, prompt bytes plus framing at 8,000 and then at the smaller owner input allowance. The provider receives one user turn and the policy output cap; the client cannot inject history, roles, output caps or prices. Multi-turn model context is not implemented yet.

The reservation transaction checks operational USD-priced model state, model context/output support, session expiry, allowlist, per-session/day/network/concurrency limits and global spending headroom. It snapshots provider identifiers and prices. Adapters are invoked only after reservation. The stream has a policy-derived output byte cap, request cancellation and a four-minute timeout; provider-side output token controls still apply. Reported usage outside the reserved envelope is treated as a failed generation and any reported spending overrun is recorded. Missing provider usage is labeled estimated. Failures never refund uncertain upstream spending.

Temporary prompts and full or partial replies are persisted in the guest request ledger through additive migration `20261123_guest_temporary_history`. `/api/guest/history` requires the same valid cookie and network digest; neither user-supplied session IDs nor other guests' identifiers can select history. It returns server-calculated remaining session/daily requests and expiry. Expired/blocked sessions lose access; financial usage and quota records remain separate from temporary transcript retention.

## Content expiry

Run `node --conditions=react-server --env-file=.env.local --experimental-strip-types scripts/expire-guest-history.mjs` with the intended database environment for a single bounded pass. The local preview supervisor now starts `scripts/guest-retention-worker.mjs`, running a pass immediately and once per minute. Its actual timer was verified with a synthetic expired fixture; the worker removed text and preserved accounting before the fixture was cleaned up. Production scheduling still requires deployment configuration. In production, use deployment-managed environment variables rather than copying this local environment file. Each pass clears up to 500 expired requests while preserving request IDs, counts, usage and spending. Monitor backlog and increase scheduling frequency if necessary. This clears application fields; it is not a guarantee of immediate erasure from database backups or storage media.

The SQL compares Prisma's UTC timestamp fields with the database clock explicitly converted to UTC. A real PostgreSQL test switches the database session to Asia/Kolkata and confirms active text survives, expired text is cleared, and the quota/spending ledger remains intact.

## Account conversion

`POST /api/guest/convert` accepts a bounded empty object; the account and session come only from the authenticated session and original guest cookie/network proof. It rechecks the active verified user under a row lock and serializes against guest reservations, refuses an in-flight request, creates owned conversations and records the claim/audit atomically. Each independent guest turn imports as a separate conversation; partial replies retain incomplete status. It neither reassigns financial usage nor grants a trial/subscription. Same-account retries return existing owned conversations, never duplicates or deleted conversations; another account cannot claim a converted session. Expired/blocked unclaimed sessions cannot be imported. Already imported cloud history follows normal account retention and deletion rules.

## Local ingress and operation

After building, start the local preview with `node --env-file=.env.local scripts/start-local-preview.mjs`. The supervisor runs the Next production app at loopback port 3216, a signed ingress at port 3217, and the retention worker. Keep the PostgreSQL and Docker FreeLLMAPI services running separately. Public deployment is not part of this command.

`TRUSTED_PROXY_SECRET` is a private signing secret in the ignored mode-0600 local environment file. The ingress discards all caller-supplied forwarding/signature headers and signs its real socket peer with HMAC and a 30-second timestamp window. When this secret is configured, `getClientAddress` rejects unsigned/forged/expired identities, including direct requests to port 3216. The local ingress accepts only loopback Host values on port 3217 and a fixed loopback upstream; it does not change OmniRoute. This local ingress is not a TLS-enabled public production proxy.

Owner activation now requires signed ingress/authentication configuration and operational, explicitly priced curated streaming models whose context/output envelopes fit the entire policy. Zero configured rates on the local Qwen route are based on the verified anonymous OVH keyless configuration with no billable upstream account; they are not claimed as provider-reported financial measurements. Revalidate rates and guest configuration after gateway credential/routing changes. `scripts/setup-local-guest.mjs` refuses nonlocal databases, non-anonymous gateway entries, unverified models, nonzero existing prices, or replacement of an already enabled policy.

## Remaining requirements

- Finish bounded multi-turn context, independent feature/model quotas, guest comparison and optionally enabled image workflows.
- Verify full browser interactions, signup/email/OAuth and guest-cookie behavior across intended production origins. HTTP cookie-attribute tests are not browser visual tests.
- Add appropriate CAPTCHA and abuse monitoring, stale-reservation recovery and operational alerts.
- Configure and verify production HTTPS ingress and retention scheduling. `TRUSTED_PROXY=true` alone is not proof of trustworthy forwarding headers; require signed identity or an equivalently verified inaccessible upstream.
- Protect upstream credentials and keep provider quota/pricing evidence current. No unlimited allowance or hard billing guarantee is implied by token-price estimates.

## Evidence

`tests/guest-chat-api.test.mjs`, `tests/guest-history-api.test.mjs` and `tests/guest-stream.test.mjs` test request guards, strict input, streaming limits, cancellation, incomplete output, usage labeling and sanitized failures using controlled fixtures.

`scripts/test-guest-stream-integration.mjs` exercises production preparation, reservation, parsing, settlement, history and expiry against the isolated PostgreSQL integration database. It explicitly uses a controlled provider stream and rolls back fixtures. `scripts/test-guest-conversion-integration.mjs` verifies ownership, a concurrent claim race, partial/deleted history, replay and full rollback on forced audit failure. Existing reservation/network/global concurrency tests remain separate.

`scripts/test-local-guest-http.mjs` ran the real local HTTP flow, including anonymous Qwen inference and actual Auth.js credentials login for synthetic verified accounts. It verified secure cookie attributes, session reuse, selector/history, spoofed-header replacement, direct-backend refusal, persisted output/usage allowance, import/replay and cross-account denial. It consumed one real anonymous request; the accounting row remains, while only synthetic accounts and imported test conversations were removed. It did not use the user's browser cookies or verify live signup delivery/browser UI. SSR component tests verify the guest/landing entry and initial control states separately.
