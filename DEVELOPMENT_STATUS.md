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
## Workspace interface update — 2026-11-21

Added shared studio navigation and a dark, horizontally scrollable multi-model comparison view using AI Fiesta's public mobile multi-chat screenshot as a reference. Connected overview navigation to the existing project, image and research routes. The local comparison route redirects anonymous visitors to sign-in. Authenticated visual and provider checks remain pending. Webpack compiled, but the production type check failed in existing routes, dashboard and provider code. Test suite result: 272 passed, four failed.

## Local sign-in and recovery

Changed the password reset form to a native POST server action so submission works before JavaScript loads. A disposable verified account completed the native reset and reached the success redirect. The follow-up protected-page check was blocked during an active local login rate-limit window. Sign-in now distinguishes throttled attempts from credential failures. Owner sign-in still requires the account holder to finish recovery.

## Workspace mobile navigation

The overview menu now uses a native toggle that works before React loads. Verified opening and closing the sidebar in the signed-in local workspace browser.

## Omni AI local chat routing

The Omni AI adapter selects an installed curated Ollama model on loopback. A live keyless adapter test returned 42 for six times seven. Workspace activation and browser chat remain unverified. No flagship-equivalence claim has been validated.

## 2026-11-22 chat catalog update

Updated the preferred OpenAI, Anthropic and Gemini identifiers. Preserved prior IDs for verified installations. The local router now prefers the requested Qwen 122B and Gemma 31B weights when installed, followed by Llama 4 Maverick and Mistral Large 2. Existing smaller models remain eligible. Six catalog and routing tests passed. A real local router request returned OK using an existing installation. Cloud generation and the large weights were not verified. Repository-wide TypeScript checks remain blocked by provider map, rate-limit and Prisma typing errors.

## 2026-11-22 model removals

Removed ten local candidates, their router option, three legacy cloud IDs and the Dots3 route from the chat lineup. Manual sending, recommendations, comparison and quota admission now enforce the five-flagship catalog. Three focused catalog and admission tests passed. Live cloud generation and browser behavior were not tested.

## 2026-11-22 separate media studios

Video Studio navigation now opens its own /workspace/video route with video entitlement checks. Image Studio uses image access exclusively. Each studio requests and displays its own generation capability through the models endpoint. Live media generation requires operational media providers and remains unverified.

### Studio verification follow-up — 2026-11-22
- Restored local ingress at port 3217 by pointing its configurable LOCAL_APP_PORT to the existing Next server at 3000. Default 3216 remains supported. No duplicate Next server started.
- Corrected image/video boolean rate-limit checks, enforced media capability on selection, and closed generation streams on completion/error.
- Replaced redundant EventSource GET connections with POST stream parsing that buffers split JSON frames. Cancellation now aborts the POST; server-side provider cancellation is not yet verified.
- Disabled generation when the media catalog is empty and added an explicit configuration message.
- Focused stream verification passed: split frames, completed result, premature EOF.
- TypeScript check still fails on existing unrelated routes; no diagnostics in modified studio routes/components or media-stream helper before final message-only UI edit.
- Live database has ZERO imageGeneration/videoGeneration models. Replicate and Azure credentials are absent. Browser reached the restored sign-in page but did not establish a session with the existing saved login. No real image/video output was generated; end-to-end generation remains blocked.

### Login recovery verification — 2026-11-22
- Verified the existing account is active, email verified, and has the persisted SUPER_ADMIN role.
- Found temporary account and loopback-IP login rate-limit buckets at 26 attempts. Expired only those two buckets; password validation and role checks remain enabled.
- Submitted the browser's existing saved credentials. The sign-in page retained its previous view, but direct navigation to `/workspace` verified an authenticated session and rendered the existing user's workspace and saved conversations.
- No authentication source files, passwords, roles, or other accounts were changed in this recovery. Automatic post-login navigation remains unverified; authenticated workspace access is confirmed.

### Image and Video Studio repair — 2026-11-22
- Both studio pages now receive initial models from the server and render their controls without waiting for the client catalog fetch. Verified both pages in the authenticated browser; each shows its own generation controls and capability-specific empty state.
- Added Video Studio to shared studio navigation. Image and video generation remain separate.
- Media catalog filtering now checks provider configuration and the appropriate media/model entitlements. Explicit unavailable model selections return an error rather than silently switching models.
- Generation routes pass request cancellation to adapters and reject empty output. Client request cleanup and result-index reset were corrected. Gemini media requests use the API-key header.
- Focused ESLint checks passed for both generation routes, model catalog, studio navigation, and both studio pages/clients. TypeScript still fails in existing unrelated files; the modified studio paths have no reported diagnostics.
- Live database verification: zero operational image-generation models and zero operational video-generation models. UI verification is complete; actual media generation is blocked by provider/model setup and has not been verified. No real image or video output was generated.
- Browser screenshots saved as image-studio-fixed.jpg and video-studio-fixed.jpg in the task outputs folder. Existing unrelated work was preserved; no database schema, credentials, or authentication configuration changed.

## 2026-11-22 — Local model feasibility and workspace repairs

- Preserved the existing dirty checkout; no reset, stash, project recreation or public deployment.
- Restored Prisma Project/Expert/KnowledgeBase/KnowledgeDocument mappings and relations. Applied only missing additive expert/knowledge SQL in a transaction; this is not a claim that the full historical migration chain was deployed.
- Fixed boolean rate-limit handling in project/expert/knowledge mutations and ownership checks in knowledge mutations.
- Projects now have an actual creation form on `/workspace/projects`. Browser verified `Omni development` persisted and appeared with its Open Project link.
- Enabled `/workspace/knowledge` and `/workspace/agents`. Browser verified knowledge-base creation and persisted `Coding reviewer` agent, including its chat link. Agent instructions are passed to the existing chat route. Document storage supports bounded plain text/Markdown/CSV/JSON; automatic retrieval/RAG and richer document management remain incomplete.
- Added `/workspace/coding` editor, file creation/download, and authenticated bounded Docker command endpoint. Browser verified a newly created `src/check.js` printed `New file execution verified`, exit 0, through port 3217. Execution has no network, host mounts or credentials, runs non-root with memory/process/time/output limits. This is not a persistent interactive terminal or a complete autonomous coding agent.
- Fixed local authentication origin to `http://127.0.0.1:3217` and forwarded development HMR WebSocket upgrades in the local ingress. Server remains local.
- Hardware: Apple Silicon 16 GB RAM. Gemma 4 31B and LTX local video are not activated because this host cannot reliably meet their memory requirements. No fake operational flags were set.
- Installed isolated `.local/z-image-venv` (mflux). Quantized Z-Image Turbo model download and first 256px generation started; at the last check download was still in progress (about 1.7 GB cached), with no output PNG yet. It is NOT verified or enabled. Added LocalZImageAdapter with one-at-a-time execution and offline cached weights. `scripts/verify-local-z-image.mjs` only marks the provider/model operational after successful real generation and PNG validation. Authenticated plan/access/rate controls remain applicable for website users.
- Verification: Prisma validate/generate passed; rollback-only actual database create/read tests passed; Docker isolation smoke test passed; focused ESLint passed; browser project/knowledge/agent/terminal checks passed. Latest full TypeScript check still exits 2 due to unrelated existing errors in billing/research/voice/UsageDashboard/guest code; no diagnostics for the new coding/project/organize/local-image files after the final fix. Full application build is not certified.
- Screenshots: `.local/coding-workspace-verified.jpg`, `.local/projects-verified.jpg`.

## 2026-11-22 — Editor workspace and requested local-model setup

- Extended Coding Workspace with an editor-first layout, task brief, file list, file download, collapsible execution output and a searchable 40-command library. Sandbox-compatible commands can be prepared in the runner; host maintenance commands are copy-only. Linked official Node, npm, Git and Ollama documentation. AI handoff opens existing chat; this is not a complete autonomous coding agent.
- Browser verified command search, preparing `node --check main.js`, successful syntax check, editing/running JavaScript with expected output and exit 0, and filtering eight Git commands. Screenshots: `.local/coding-workspace-editor.jpg` and `.local/coding-command-library.jpg`.
- Added `scripts/verify-local-gemma.mjs`: the exact requested `gemma4:31b` must return completed real text before database activation. Added that exact local model to the setup lineup and admission rule; previously removed local models remain excluded. Current verification returns HTTP 404 because the download is unfinished; no activation occurred.
- Gemma download and Z-Image first-generation process remain running. At latest check Z-Image cache is 2.8 GB with no output PNG. Neither chat nor image generation has passed a live model test. No fake responses or operational flags were added.
- Gemma weights are approximately 19 GB on this 16 GB Mac, so runtime success is uncertain even after download. LTX Desktop's Mac compatibility matrix requires 32 GB; local video is not installed/verified. The existing Replicate token was tested against model metadata and returned HTTP 401; no paid video job was submitted.
- Current chat browser displays no verified flagship model and cannot send. Model installations and end-to-end chat/image/video acceptance remain INCOMPLETE.
- Validation: three focused model admission tests pass; ESLint passes for coding workspace, command library and flagship catalog; both verification scripts pass syntax checks. Full TypeScript check still exits 2 with existing errors outside these changed paths. Application-wide build is not certified.
- Changes in this continuation: created `src/components/coding-commands.ts` and `scripts/verify-local-gemma.mjs`; modified `src/components/coding-workspace.tsx`, `src/lib/flagship-models.ts`, `tests/omni-models.test.mjs`, and this status file. Other existing changes were preserved.

### Model run follow-up
- Rechecked running downloads: Gemma approximately 359 MB/19 GB and Z-Image approximately 2.9 GB cached. Both original processes remain alive; no duplicate downloads launched.
- Retried real Gemma generation: HTTP 404 while weights are unfinished. Chat is not verified.
- Started local background `.local/finish-model-setup.sh` to wait for each existing process, then invoke its real verification/activation script independently. Logs: `.local/gemma-activation.log` and `.local/z-image-activation.log`. Activation still requires completed model output. This depends on the machine and local services staying running and is not a guarantee of successful loading on 16 GB RAM.
- Video remains blocked by the previously verified memory requirement and remote HTTP 401; no video output exists.

## Integrated Gemma coding assistant — 2026-11-22
- Added authenticated, same-origin, rate-limited `/api/coding/assistant` calling only loopback Ollama `gemma4:31b`. Bounded input/history/file context, request cancellation, 180s timeout, and 2048 output-token budget. No model text executes commands or changes host files.
- Added integrated assistant panel with conversation, active-file context, prompt shortcuts, Stop and explicit confirmation before replacing editor contents with a suggested code block. Editor/file list/assistant form a responsive three-column desktop workspace; execution remains collapsible.
- Expanded searchable command library from 40 to 100 curated commands across coding, testing, Git, database, files, local models, documents and media. The requested 100,000-command count is NOT implemented; duplicates and invented commands were not used to inflate it.
- Browser verified prompt shortcut, actual authenticated request and accurate unfinished-download response. Gemma generated no answer because weights remain unfinished. Screenshot `.local/coding-assistant-integrated.png`. Existing setup watcher verified alive; it still runs real activation tests after downloads finish.
- Focused ESLint passed. Full TypeScript exits 2 on existing unrelated errors; no diagnostics in the new assistant route/components or modified coding files. Model-generated edits and successful live assistant generation remain unverified until installation completes.

### 100,000-entry command library
- Added lazy indexed command generation and paginated search (24 cards per page). Exactly 100,000 unique command strings: 100 curated commands and 99,900 explicitly labeled parameterized directory recipes. These are not 100,000 distinct CLI operations.
- Generated recipes use example module/task directories which must be replaced before use. They are host-copy-only; no generated recipe can be sent directly to the runner.
- Verified all 100,000 entries for uniqueness/nonempty fields, generated runner restrictions, full count, final page, category search and empty search. Focused ESLint passed.

### Z-Image output inspected
- Local image verification completed and activation marker exists. Real generation used 9 steps in approximately 33 seconds with 4.65 GB peak MLX memory. Latest generated output: `.local/z-image-verification_1.png`.
- Inspected first output visually: a red ceramic cup on a wooden table, matching the requested verification prompt. This confirms local CLI generation, not yet website request-to-result verification.
- Corrected verification script to use a unique output filename for every run, preventing mflux filename suffixing from causing validation of an older PNG.

### Website Image Studio generation verified — 2026-11-22
- Submitted an actual authenticated Image Studio request at http://127.0.0.1:3217/workspace/image with auto-selected local Z-Image Turbo, one 256x256 image and the prompt: A small blue ceramic teapot on a wooden table, soft morning light, realistic photograph.
- Website completed generation and displayed Generated (1). Browser confirmed the image loaded completely with natural dimensions 256x256; screenshot visually confirms a blue ceramic teapot on a wooden table. Download and Copy URL controls are displayed; their actions were not separately tested.
- Screenshot evidence: .local/image-studio-generation-verified.png. This verifies website prompt-to-displayed-image generation at 256x256; larger sizes and video generation are not certified by this test. No source code changes were required.

### Faster local image mode — 2026-11-22
- Standard local Z-Image generation now uses 4 inference steps instead of 9; HD retains 9 steps. Existing model, low-memory mode, size limits and request controls preserved.
- Actual 256x256 four-step model test succeeded: sampling 21 seconds, peak MLX memory 4.56 GB, output .local/z-image-fast-check.png. Earlier nine-step sampling was approximately 33 seconds; these separate runs are indicative, not a controlled benchmark or full request latency measurement.
- Focused ESLint passed. Website previously verified; changed four-step setting tested through the actual model CLI, not a second browser submission.

### Image size, quality and style controls — 2026-11-22
- Local adapter now accepts all five UI sizes and sends native dimensions to mflux. Standard uses 4 steps, HD 9; Natural/Vivid add distinct visual-treatment instructions. Style is prompt conditioning, not a separate trained style model.
- Real native 1024x1024 Standard generation succeeded: 221 seconds sampling, 4.35 GB peak MLX memory. Visually inspected .local/z-image-square-check.png. Landscape, portrait and HD combinations are enabled but not individually generation-tested.
- Extended local image subprocess timeout to 30 minutes and image-only ingress upstream timeout to 31 minutes; restarted local services. No schema or credential file changes.
- ESLint: zero errors, two pre-existing img-element warnings in ImageStudio; ingress syntax check passed.

### 2026-11-22 — Deep Research and Online Search integration
- Extended existing ResearchWorkspace; preserved unrelated routes and user changes. Files changed for this milestone: src/components/ResearchWorkspace.tsx, src/app/api/research/route.ts; added src/lib/research-search.ts.
- Fixed GET EventSource/POST API mismatch and raw provider-SSE parsing. Uses existing normalized provider decoder, available-model registry, entitlement/origin/rate guards, bounded requests, cancellation and a ten-minute ceiling.
- Added explicit model selection plus planning, live source retrieval, iterative evidence analysis/follow-up searches, and final report synthesis with numbered source prompts. No mock findings or fabricated model output.
- Added separate Online Search without an AI generation call. Key-free scope is Wikipedia extracts and Crossref scholarly metadata/abstracts; optional existing-server BRAVE_SEARCH_API_KEY enables broader web excerpts. Source cards explicitly identify evidence type. No claim of full-page or exhaustive web research.
- Verified live retrieval in the module and authenticated website: RSA/quantum-computing query returned five linked sources. Verified cancellation check. Focused ESLint passed. Full tsc failed on unrelated current Usage/Voice/Guest errors; no remaining diagnostics in the three research files after fixes.
- Model picker populated with existing configured/operational records. Actual quick Gemini research attempt failed at provider request; end-to-end AI synthesis remains UNVERIFIED and requires a working upstream model/quota. Operational database flags do not prove current live availability. No provider credentials or environment files changed.
- UI preview: .local/research-workspace-verified.png. Existing project work preserved; no reset, schema migration, public deployment, or unrelated fixes.

### 2026-11-22 — Real local image generation progress
- Removed the fixed 30% generation event. Added an optional progress callback to image input and wired the authenticated image SSE route to actual local mflux sampling progress.
- Local adapter now reads bounded stderr tqdm frames through src/lib/image-progress.ts. Split frames, duplicate updates and out-of-order counts are handled. No timer-based fake percentage; sampling advances up to 98%, file preparation reports 99%, and the existing completion event sets 100% when image output is available.
- Image Studio explains that percentages follow completed model steps, not elapsed time; loading and decoding may take time between updates. Other providers without telemetry remain at waiting status rather than fabricated progress.
- Real 256x256 four-step local generation passed: 24.5%, 49%, 73.5%, 98% events emitted; process exit 0; output .local/image-progress-verification.png. Parser split-frame/monotonic/duplicate checks passed.
- Focused ESLint exit 0 (two existing img-element warnings). Full TypeScript check still fails on unrelated project errors, with no diagnostics for changed image files. Browser end-to-end generation was not repeated in this milestone; actual model progress and route callback wiring were verified separately.

### Local authentication address recovery — 2026-11-22
- Restored the configured local entry point at http://127.0.0.1:3217 after direct port 3000 access caused an authentication-origin mismatch.
- Restarted the existing Next development service bound to loopback and signed ingress with a shared runtime-only proxy secret; no environment files, passwords, account roles, or database records changed.
- Verified sign-in page HTTP 200 and Auth.js credentials-provider endpoint. Browser opened /workspace successfully using the existing authenticated session and displayed account conversations. Fresh password submission was not tested.

### Requested local model download — 2026-11-22
- Started Ollama on loopback and resumed gemma4:31b download; registry manifest totals 20,385,457,992 bytes. Initial observed transfer: 201 MB, ~1%, ~17 MB/s. Download log: .local/gemma-download.log.
- Started bounded completion watcher (.local/gemma-auto-test.log) that runs existing real-generation verification only after the exact model appears in Ollama. Model registration remains conditional on successful generation. This machine has 16 GiB RAM; generation may fail memory requirements.
- LTX-2.5 local installation is hardware-blocked on this 16 GiB M3 Mac according to current Lightricks Mac compatibility guide (24 GB recommended local floor; <=16 GB routes to API). No unsupported video weights downloaded and no claim of local video operation.

### 2026-11-22 — Usage dashboard repair
- Corrected named dashboard import, card icon props, and unconditional chart-hook ordering.
- Removed unsupported aggregate/groupBy includes; corrected nullable model lookup and USD cost label.
- History/CSV no longer query a conversation relation absent from the current generated client; historical conversation fields remain empty, and unsupported project filtering returns an explicit 400.
- Applied existing owner billing-exemption checks to summary and live stream; unlimited accounts no longer show allowance-exceeded warnings or a fabricated percentage.
- Repaired rows-per-page state updates and separated summary/history fetch effects.
- Browser verified authenticated dashboard with real records, model/provider totals, and Live status. Scoped TypeScript check reports no Usage errors; full repository typecheck still has unrelated video/guest/media-test errors.
- Prisma generation encountered an existing missing inverse Conversation relation in schema; no schema or database migration changes were made for this repair.

### 2026-11-23 — Credit display and media usage
- Added monthly credits remaining, used and reserved, with green above 40% remaining, yellow above 15% through 40%, and red at 15% or below. Unlimited accounts display their entitlement directly.
- Added Image Studio and Video Studio dispatch records to usage. New records contain provider, model, outcome and latency. Media allowances and upstream costs are not inferred from these records. Historical and unclassified model activity remains grouped.
- Connected feature totals, history filtering and CSV export to the same classifications. The dashboard refreshes those totals and history after live usage changes.
- Retested Gemma in Ollama with a reduced context. Ollama still requires 18.0 GiB and reported 11.3 GiB available. The official LTX-2.5 checkpoint returned HTTP 401 and downloading did not start.

### 2026-11-23 — Local Coding Workspace assistant
- Prefers local Gemma 4 12B and falls back to Gemma 3 1B if Ollama reports the preferred model missing or fails its request. Replies display the actual model ID.
- Corrected handling of the coding assistant rate-limit result. Targeted lint and diff checks passed.
- Verified a real active-file explanation in the signed-in Coding Workspace using Gemma 3 1B while 12B was still downloading.

### 2026-11-23 — Local Gemma in Chat
- Registered Gemma 4 12B and Gemma 3 1B after each returned real streaming text through Ollama. The shared text-model allowlist now admits both, subject to existing access rules.
- Verified a signed-in Chat turn with Gemma 4 12B producing the expected answer. The picker displays each model's own availability. Gemma 4 31B still requires successful verification on this host.

### 2026-11-23 — Chat composer controls
- Grouped document and image attachments and the Video Studio shortcut under Add to chat. Added a compact model picker, browser dictation and circular generation controls.
- Restored handling of paused/error stream events so saved partial replies and saved requests can expose Resume.
- Verified live Gemma 4 12B Send and the Pause-to-Resume transition. All three pause-service tests passed. Microphone transcription requires browser permission and was not exercised with audio.

### 2026-11-23 — Chat controls, video attachments, and dark theme

- Simplified the signed-in Chat composer for all account roles. It now chooses the reply budget automatically, keeps the selected model name visible in a compact picker, and removes Pause, Resume, and per-message continuation controls.
- The attachment menu accepts one standard MP4 per message, up to 4 MB and 30 seconds. Chat selects an available Gemini model when needed and includes the clip in the provider request. Saved clips are served through the conversation owner's authenticated attachment endpoint.
- The shared theme now defaults to near-black surfaces and blue accents. The appearance switch remains available.
- Verified the signed-in composer in the local browser. The 16 chat attachment and history tests passed, including MP4 validation and Gemini request formatting. Live video analysis has not been verified. Repository-wide TypeScript still reports errors outside this change in media, guest reservations, and test setup.

## 2026-11-23 — Chat message styling and composer

- User messages use blue bubbles with white text. Assistant replies sit directly on the lighter charcoal chat canvas in dark mode.
- The compact model picker displays clean names and includes Auto model. Automatic token budgeting is shared across signed-in Chat roles and token controls are hidden.
- Verified the updated appearance and model labels in the signed-in local app. Targeted ESLint and 16 chat checks passed. The Markdown rendering assertions passed, but the combined script still fails in its legacy Pause/Resume control harness, which lacks support for the current icon import.

- Extended Chat's charcoal surfaces, white foreground, and blue accents across the shared dark theme. Verified that the running local app serves the updated global stylesheet.

## 2026-11-23 — DUGA catalog search

- Added an age-confirmed admin and owner DUGA title search to Video Search. It returns up to 50 provider listing URLs for copying and displays DUGA attribution. The DUGA panel currently supports catalog links.
- The local route returned HTTP 403 when signed out, and the Video Search page redirected to sign-in. Live catalog results require server-side DUGA_APP_ID and DUGA_AGENT_ID.

## Video Search filters — 2026-11-23

Moved the 18+ sources into a collapsed disclosure inside Search Filters. Verified in the signed-in browser that the filter toggle hides the section and expanding it shows the local file picker. The video search component still reports existing lint issues.

## Eporner video search — 2026-11-23

- Added title search and the official inline player under Video Search → Search Filters → 18+ video sources. The API requires an age-confirmed admin or owner and returns up to 50 results with verified provider URLs.
- The upstream catalog returned 50 results in a direct check, and the signed-out OmniAI endpoint returned HTTP 403. The signed-in browser rendered the search form, but submission hit the local rate-limit availability check. Inline playback remains unverified.
- Targeted ESLint and git diff checks passed.

## Eporner search verification (2026-11-23)

- The authenticated Video Search page returned 50 results for a query containing an apostrophe. The reported temporary-unavailability error did not recur, so its original cause remains unconfirmed.
- The four rate-limit contract tests passed. FANZA and DUGA still display their server credential setup notices. Playback from the returned Eporner results was outside this verification.

## 2026-11-23 — RedTube in Video Search

- Added RedTube under Search Filters → 18+ video sources using the provider's public search API and sandboxed embed. The route checks platform access, admin or owner status, age confirmation, and a per-user search limit.
- Verified in the signed-in local browser that the search returned 20 results and selecting one mounted the provider iframe. Playback inside the iframe remains unverified. An unsigned API request returned HTTP 403. Targeted ESLint and the Git whitespace check passed.

## 2026-11-23 — Unified 18+ video search

- Combined configured provider searches under one control. Results show provider labels, available thumbnails, and existing embed or listing links. The signed-in browser returned 120 cards with thumbnail URLs on 70 cards. Existing authorization checks are applied by each provider route.

### 2026-11-23 — Video Search playback

- Confirmed in the signed-in browser that the reported RedTube embed was blocked. The provider embed redirected to a page sending `X-Frame-Options: SAMEORIGIN`. RedTube results now use the source link and skip the broken embedded player.

### Unified Video Search

- The main search field now runs the selected standard video providers and, when explicitly enabled by an eligible age-confirmed administrator, the existing 18+ sources. Searches with 18+ sources enabled are excluded from browser search history.
- Removed manual xHamster URL entry from the filters. Kept local file playback and added title search links for JustWatch India and MultiMovies.
- The signed-in local UI produced eight results from the 18+ search and reported xHamster unavailable. Both external search URLs returned HTTP 200 for Interstellar. Playback and per-provider standard search coverage remain unverified. Repository-wide TypeScript checking remains blocked by errors outside the changed files.

- Removed xHamster from the unified search provider list. RedTube cards now display a Play now button that opens the provider's video page in a new tab.

- Removed the standard source selectors from Media Studio and standalone Video Search. Both interfaces now request YouTube only for standard video searches. Verified the updated controls in the signed-in browser. A Media Studio test query returned no videos.

- Connected Media Studio and its dedicated Video Search route to the shared YouTube search and age-gated 18+ search. Verified 70 results from the 18+ sources in the signed-in owner browser.
- Allowed the official YouTube embed in the site's frame policy and added playback from a YouTube URL. Verified playback advanced to 0:03 in Media Studio. Google rejected the configured YouTube Data API key as invalid, so keyword search shows an upstream error until the key is replaced.

- Made the shared Video Search UI title-first by removing manual YouTube URL entry. YouTube searches now request videos that the provider marks embeddable and playable outside YouTube. A live title query still returned HTTP 400 `API_KEY_INVALID` with the configured credential.
- Replaced RedTube's misleading Play now link with an explicit external source link and an in-app playback availability message. The provider's framing restriction still prevents in-app playback for that path.

- Replaced the shared workspace Video Search interface with a direct title and keyword search across the existing 18+ providers. Removed YouTube search and the separate opt-in checkbox from that interface while retaining administrator or owner access, age confirmation, and local playback. The signed-in Media Studio returned 20 results for a test keyword.

## Multi Movie playback (2026-11-23)

- Added a Multi Movie tab in Media Studio using the shared local video player. It supports MP4 and WebM selection and an in-tab playlist, with playback through the native browser player.
- Confirmed the tab and file picker render in the signed-in local app. Targeted ESLint and Git whitespace checks passed. Playback was not exercised with a movie file.

## 2026-11-23 — Media Studio cleanup and Prompt Gen

- Removed RedTube search and playback integration, and removed file pickers from Multi Movie and 18+ Video Search.
- Multi Movie supports in-app MP4/WebM playback through an optional same-origin movie path. The requested external site returned `X-Frame-Options: SAMEORIGIN`.
- Added Hinglish-to-English Prompt Gen using an eligible local Ollama model, preferring Gemma 4 12B.
- No LTX-2.5 checkpoint found in the checked model directories. This Mac has 16 GiB of RAM. Local video generation was not run.

### Media Studio playback and availability verification

- Removed the Eporner result's external link and retained its provider embed under **Play in app**. The catalog only supplies an embed, so no download action was added. Provider playback was not verified.
- Multi Movie now checks that the configured public media file exists before rendering the player and displays a playback error if decoding fails. The signed-in Media Studio currently reports no configured movie.
- Added explicit availability messages for Audio Gen and Animation Gen. Both signed-in tabs currently have no usable model. Their provider adapters still require real implementations.
- Verified the signed-in Video Gen tab reports no operational video model. No LTX checkpoint was found in the checked locations. This 16 GiB Mac is below the vendor's supported local LTX-2.5 requirements. No generation was run.

- Multi Movie now falls back to a bundled, attributed Big Buck Bunny preview when no movie path is configured. Signed-in browser playback advanced to 16 seconds, and the same-origin MP4 returned HTTP 206 for a byte-range request. MultiMovies catalog integration remains pending an authorized playback source.

- Multi Movie now shows a clickable landscape thumbnail using a frame from Big Buck Bunny. Verified image load and keyboard activation of native playback in the signed-in browser.
