# OmniAI Studio active development sequence

Updated 2026-11-09. This is a prioritized continuation list for the full 28-section Ultimate Master Development Directive, not a completion certification. Dated evidence and limitations live in DEVELOPMENT_STATUS.md. Earlier setup warnings in that document are historical when superseded by newer dated verification.

## Current priority: finish Phase 5 Guest Mode

1. Add bounded server-side guest conversation context; existing guest messages are deliberately independent turns. Preserve token/spend admission for all retained context rather than trusting client history.
2. Implement guest comparison and optionally enabled image generation with independent owner/model-specific limits and the same global spending ledger. Add appropriate CAPTCHA/abuse monitoring and stale-reservation handling.
3. Complete browser-driven guest/signup/import interaction verification. Actual local HTTP tests already cover real anonymous Qwen inference, Auth.js conversion/replay, header-spoofing refusal, account isolation and cookie attributes; SSR checks are not a visual/browser claim.
4. Preserve the implemented local signed ingress, retention scheduler and bounded guest demo. Production infrastructure, email/OAuth configuration and deployment verification remain separate requirements. Keep repository defaults disabled and verify production activation explicitly.
5. Preserve the user's newly integrated Dots3 Note Preview manual-chat route: real direct/gateway/app inference verified, 512,000 configured context, 65,536 app output cap, keyless free Kilo access with a documented shared 200/hour/IP limit. Explicit data-use consent is enforced before sending prompts/files/history; no silent default, Auto Mode, guest or comparison access is allowed. Add equivalent consent-aware workflows if those features expand. Do not treat screenshot catalog ranks/monthly estimates as intelligence or remaining-quota proof; long-context/maximum-output stress testing remains pending.

Implemented core: PostgreSQL sessions/policy, hashed tokens/network digests, serialized issuance/spend reservations, streaming/settlement, temporary history/expiry, verified account conversion, visitor workspace, guarded owner activation, signed local ingress and a local retention worker. The core local flow has real anonymous-provider/HTTP evidence plus controlled API and PostgreSQL tests. The remaining guest requirements above and the full SaaS directive remain incomplete.

## Continue through the original phases

- Phases 1–4: preservation and Git setup already performed; do not repeat. Local PostgreSQL, maintained authentication, owner initialization and server authorization have prior verification. Live email/OAuth and production identity/provider settings still need deployment-specific verification. Retain working source and data.
- Phase 6: preserve modular adapters, encrypted credentials, genuine status and pricing. Five native flagship choices plus the user-requested FreeLLMAPI Qwen route are curated. Broader adapter code is not proof of live operational models. Respect current user selection and upstream quota/billing constraints.
- Phase 7: preserve working registered chat, attachments, streaming, persistence, Markdown, pause/resume, continuation and large-input controls. Add remaining server-backed system instructions and justified improvements with regression tests.
- Phase 8: finish comparison/consensus/Auto Mode gaps, Arena and real benchmarking. Never fabricate scores or treat heuristic routing as measured intelligence.
- Phase 9: implement verified image/video/audio adapters, asynchronous jobs, storage, accounting and usable studio workflows. Do not substitute text chat for media generation.
- Phases 10–13: implement Research with citations, Slides, Website Builder, Coding Workspace/GitHub, Agents/MCP, persistent project workspaces, document intelligence/search/RAG. Document attachment extraction is not full RAG, OCR or tool execution.
- Phases 14–16: finish usage/financial analytics, billing (including Razorpay), invoices, admin controls, organizations/team permissions and tenant isolation. Keep provider costs separate from subscription revenue and owner platform exemptions.
- Phase 17: finish privacy/export/deletion/retention, support/help/onboarding, referrals/promotions and internationalization/regional pricing/tax support. No unverified compliance claims.
- Phase 18: optimize and verify performance, pagination/storage/jobs, monitoring, backup/recovery and incident handling.
- Phases 19–20: complete security and regression review, operational checks, deployment/environment/migration/recovery documentation and a requirement-by-requirement readiness audit. Public deployment, purchases and irreversible production operations require approval.

## Completion gate

Preserve the full directive scope and verify each named module and invariant against authoritative runtime, database, test or deployment evidence. Mark external blockers and incomplete modules explicitly. A green build, working frontend or single working AI route does not establish production readiness. The autonomous goal remains active.
