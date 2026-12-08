# Graph Report - multi ap  (2026-11-29)

## Corpus Check
- 797 files · ~887,027 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 203 file(s) not represented in the graph (top: .xsd 117, .ttf 54, (none) 11)

## Summary
- 4990 nodes · 13243 edges · 251 communities (216 shown, 35 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 128 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `b4c88a15`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- readBoundedJsonRequest
- ref_node_assert
- AdminPageHeader
- evaluation.py
- DOCXSchemaValidator
- BaseSchemaValidator
- BaseSchemaValidator
- local-motion-resolution.tsx
- ref_node_crypto
- json
- DOCX Change Acceptance
- VideoStudio.tsx
- video-search/route.ts
- package.json
- Conversation Block Probe
- Easing Functions
- deploy-production
- api/compare/route.ts
- Button
- useTheme
- pathlib
- generate_review.py
- sys
- Environment Config Variables
- test-guest-reservation-concurrency.mjs
- server-only
- store.js
- admin-guard.ts
- zod
- MediaStudioClient.tsx
- Server Core Utilities
- verify-model.ts
- auth-options.ts
- Test Harness Runner
- getCurrentUser
- Run Merging Utility
- admin-auth.ts
- Report Build Lite
- ESLint and Build Config
- email.ts
- provider-verification-form.tsx
- automation-engine.ts
- react
- chat-workspace.tsx
- prisma.ts
- Graphics Generator Template
- Slide Adding Script
- Wizard Script Template
- OmniBrand
- TypeScript Configuration
- posixpath
- GIF Builder
- comment.py
- Frame Composer Utilities
- watchlists/route.ts
- PPTXSchemaValidator
- Chat Markdown Rendering
- coding-commands.ts
- credential/route.ts
- ResearchWorkspace.tsx
- BaseSchemaValidator
- workflows-client.tsx
- anthropics-skills-pptx/scripts/office/helpers/pptx_theme.py
- leaflet.js
- adultembed/route.ts
- OmniCanvasWorkspace.tsx
- image-providers.ts
- track.js
- research/route.ts
- video/edit/route.ts
- anthropics-skills-docx/scripts/office/helpers/pptx_theme.py
- PowerPoint Theme Helpers
- Project Scripts
- auto-router.ts
- Bootstrap Page Handler
- WebSocket Broadcast Server
- Service Migration Context
- video-providers.ts
- AdultVideoSearch.tsx
- memory/route.ts
- app/layout.tsx
- evaluation.py
- paperclip-integration.ts
- WebSocket Helper
- Browser Launcher
- Docker Compose Config
- getPrisma
- Graph Rendering Script
- Docker Environment Config
- test-local-chat-http.mjs
- subscription-policy.test.mjs
- GIF Validator
- Server Stop Script
- Healthcheck Config
- Env Variable Definitions
- Office Parser Library
- http-security.ts
- experts/route.ts
- Matt Pocock Skill Agent
- Matt Pocock Skill Agent
- Claude Handoff
- Grill Me
- Grill With Docs
- Handoff
- Implement
- Implement Spec
- Improve Architecture
- Loop Me
- Retro
- Setup Skills
- Setup TS Modules
- Teach
- To Questionnaire
- To Spec
- To Tickets
- Triage
- Wait What
- Wayfinder
- Writing Beats
- Writing Fragments
- Writing Shape
- stripe/webhook/route.ts
- chat-markdown.tsx
- video/projects/route.ts
- Brand Markup
- Tailwind Config
- AuthorizedVideoPlayer.tsx
- VideoFfmpegToolsCard.tsx
- UsageDashboard.tsx
- jsonNoStore
- RedliningValidator
- knowledge-workspace.tsx
- enhance/route.ts
- prefix_diff.py
- Code Review Skill
- Codebase Design
- Diagnosing Bugs
- Human Loop Template
- Domain Modeling
- Git Guardrails
- Grilling
- Migrate to Shoehorn
- Pull Request Skill
- Prototype
- Research
- Scaffold Exercises
- Setup Pre-commit
- Test-Driven Development
- Wizard
- Writing for Agents
- canvas/route.ts
- Model Pricing Policy
- RedliningValidator
- aggregate_benchmark.py
- courier-map.js
- media-providers/types.ts
- wave2-wave3-engines.test.mjs
- Start Server Script
- next
- server.py
- CompareWorkspace
- anthropics-skills-xlsx/scripts/office/helpers/pptx_chart.py
- Bundle Artifact Script
- Init Artifact Script
- Block Dangerous Git
- Find Polluter Script
- Design Tokens
- RedliningValidator
- project-switcher.tsx
- workspace-shell.tsx
- VideoSearchStudio.tsx
- F
- requireAdminApi
- e
- test-pause-stream-integration.mjs
- p
- route-editor.js
- Jt
- next
- select.tsx
- d
- MeshAPIAdapter
- admin-user-detail.tsx
- auth.ts
- discovery-ui.js
- i
- bi
- oi
- addChandigarhStreets
- credits/route.ts
- tts/route.ts
- admin/notifications/route.ts
- workflows/route.ts
- verify-email/page.tsx
- AdminPlansClient
- test-pause-stream-integration.mjs
- src_generated_prisma_client
- ImageEditToolsCard
- [userId]/route.ts
- users/page.tsx
- adult-search.ts
- razorpay/webhook/route.ts
- VideoSearchStudioClient
- coding/projects/route.ts
- register/page.tsx
- eporner/route.ts
- providers/page.tsx
- image/projects/route.ts
- start-production.mjs
- coding-workspace.tsx
- admin-auth.ts
- ImageEditToolsCard.tsx
- AdminUserDetailClient
- prisma
- MovieLibrary
- GuestWorkspace
- CodingWorkspace
- AdminNotificationsClient
- admin-shell.tsx
- [userId]/permissions/route.ts
- AdminGuestPolicy
- test-local-guest-http.mjs
- settings/route.ts
- admin-dashboard.tsx
- AdminFeatureManager
- passkey/route.ts
- guests/route.ts
- subscriptions/route.ts
- support/route.ts
- admin-sidebar.tsx
- AdminFeatureFlagsClient
- CodingToolsSuite
- XhamsterSearch.tsx

## God Nodes (most connected - your core abstractions)
1. `getPrisma()` - 393 edges
2. `getCurrentUser()` - 328 edges
3. `next` - 246 edges
4. `readBoundedJsonRequest()` - 214 edges
5. `isTrustedSameOrigin()` - 212 edges
6. `consumeRateLimit()` - 159 edges
7. `isOwnerAccount()` - 138 edges
8. `hasPlatformAccess()` - 128 edges
9. `react` - 127 edges
10. `zod` - 111 edges

## Surprising Connections (you probably didn't know these)
- `harness()` --indirect_call--> `readBoundedJsonRequest()`  [INFERRED]
  tests/conversation-management.test.mjs → src/lib/bounded-json-request.ts
- `api()` --indirect_call--> `readBoundedJsonRequest()`  [INFERRED]
  tests/guest-admin.test.mjs → src/lib/bounded-json-request.ts
- `api()` --indirect_call--> `readBoundedJsonRequest()`  [INFERRED]
  tests/guest-chat-api.test.mjs → src/lib/bounded-json-request.ts
- `api()` --indirect_call--> `readBoundedJsonRequest()`  [INFERRED]
  tests/guest-conversion-api.test.mjs → src/lib/bounded-json-request.ts
- `getRateLimitIdentity()` --calls--> `getClientAddress()`  [EXTRACTED]
  tests/rate-limit-contract.test.mjs → src/lib/client-address.ts

## Import Cycles
- None detected.

## Communities (251 total, 35 thin omitted)

### Community 0 - "readBoundedJsonRequest"
Cohesion: 0.03
Nodes (96): dynamic, PATCH(), runtime, checkoutInput, dynamic, error(), POST(), runtime (+88 more)

### Community 1 - "ref_node_assert"
Cohesion: 0.05
Nodes (19): typescript, detectLocalLtxCapability(), LocalLtxCapability, repositoryRoot, repositoryRoot, verified, repositoryRoot, repositoryRoot (+11 more)

### Community 2 - "AdminPageHeader"
Cohesion: 0.11
Nodes (41): AdminAnalyticsPage(), dynamic, AdminHealthPage(), checkDatabaseHealth(), dynamic, AdminModelsPage(), dynamic, AdminAuditClient() (+33 more)

### Community 3 - "evaluation.py"
Cohesion: 0.08
Nodes (4): MCPConnection, MCPConnectionHTTP, MCPConnectionSSE, MCPConnectionStdio

### Community 5 - "BaseSchemaValidator"
Cohesion: 0.07
Nodes (7): find_chart_problems(), fatal_slide_errors(), is_schema_verdict(), BaseSchemaValidator, _load_schema(), DOCXSchemaValidator, PPTXSchemaValidator

### Community 6 - "BaseSchemaValidator"
Cohesion: 0.07
Nodes (6): fatal_slide_errors(), is_schema_verdict(), BaseSchemaValidator, _load_schema(), DOCXSchemaValidator, PPTXSchemaValidator

### Community 7 - "local-motion-resolution.tsx"
Cohesion: 0.16
Nodes (20): AnimationGenerateResponse, AnimationStudioClient(), AnimationStudioClientProps, stylePresets, dimensions(), LocalMotionResolution(), pixelCount(), resolutionGroup() (+12 more)

### Community 8 - "ref_node_crypto"
Cohesion: 0.05
Nodes (38): pg, ownerEmail, pool, pool, encrypted, input, pool, selected (+30 more)

### Community 9 - "json"
Cohesion: 0.09
Nodes (13): generate_html(), main(), _call_claude(), improve_description(), main(), find_project_root(), main(), run_eval() (+5 more)

### Community 10 - "DOCX Change Acceptance"
Cohesion: 0.08
Nodes (23): accept_changes(), _setup_libreoffice_macro(), _ensure_shim(), get_soffice_env(), _needs_shim(), run_soffice(), _ensure_shim(), get_soffice_env() (+15 more)

### Community 11 - "VideoStudio.tsx"
Cohesion: 0.12
Nodes (15): GeneratedImage, ImageStudio(), ImageStudioState, Model, QUALITY_OPTIONS, SIZE_OPTIONS, STYLE_OPTIONS, GeneratedVideo (+7 more)

### Community 12 - "video-search/route.ts"
Cohesion: 0.18
Nodes (15): dynamic, POST(), runtime, verifySchema, dynamic, jsonError(), POST(), runtime (+7 more)

### Community 13 - "package.json"
Cohesion: 0.05
Nodes (50): dependencies, @aws-sdk/client-bedrock@^3.1163.0, @aws-sdk/client-bedrock-runtime@^3.1163.0, bcrypt@^6.0.0, bcryptjs@^3.0.3, class-variance-authority@^0.7.1, framer-motion@^14.10.1, @headlessui/react@^2.2.10 (+42 more)

### Community 14 - "Conversation Block Probe"
Cohesion: 0.07
Nodes (27): block_key(), count_thinking(), estimate_input_tokens(), is_conversation_check_400(), iter_lines(), load_capture(), main(), flush() (+19 more)

### Community 15 - "Easing Functions"
Cohesion: 0.06
Nodes (19): apply_squash_stretch(), calculate_arc_motion(), ease_back_in(), ease_back_in_out(), ease_back_out(), ease_in_bounce(), ease_in_cubic(), ease_in_elastic() (+11 more)

### Community 16 - "deploy-production"
Cohesion: 0.07
Nodes (33): environment, if, needs, runs-on, steps, environment, if, needs (+25 more)

### Community 17 - "api/compare/route.ts"
Cohesion: 0.09
Nodes (39): calculateProviderCost(), dynamic, encoder, jsonError(), POST(), runtime, schema, dynamic (+31 more)

### Community 18 - "Button"
Cohesion: 0.12
Nodes (23): tailwind-merge@^3.7.0, @heroicons/react, tailwind-merge, ImageStudioClientProps, VideoSearchClient(), VideoSearchClientProps, VideoSearchResult, VideoStudioClientProps (+15 more)

### Community 19 - "useTheme"
Cohesion: 0.16
Nodes (13): HomePage(), WorkspaceLayout(), HERO_MODES, LandingPage(), navItems, SHOWCASE_ITEMS, USE_CASES, destinations (+5 more)

### Community 20 - "pathlib"
Cohesion: 0.05
Nodes (9): _fail(), _has_tracked_changes(), main(), _fail(), _has_tracked_changes(), main(), _fail(), _has_tracked_changes() (+1 more)

### Community 21 - "generate_review.py"
Cohesion: 0.12
Nodes (10): build_run(), embed_file(), find_runs(), _find_runs_recursive(), generate_html(), get_mime_type(), _kill_port(), load_previous_iteration() (+2 more)

### Community 22 - "sys"
Cohesion: 0.06
Nodes (18): main(), _merge_or_die(), get_field_info(), get_full_annotation_field_id(), make_field_dict(), write_field_info(), extract_form_structure(), main() (+10 more)

### Community 23 - "Environment Config Variables"
Cohesion: 0.06
Nodes (32): ANTHROPIC_API_KEY, AUTH_SECRET, AUTH_TRUST_HOST, AWS_ACCESS_KEY_ID, AWS_DEFAULT_REGION, AWS_REGION, AWS_SECRET_ACCESS_KEY, AWS_SESSION_TOKEN (+24 more)

### Community 24 - "test-guest-reservation-concurrency.mjs"
Cohesion: 0.06
Nodes (30): @prisma/adapter-pg@^7.10.1, @prisma/adapter-pg, db, db, tick(), timer, db, exports (+22 more)

### Community 25 - "server-only"
Cohesion: 0.09
Nodes (32): normalizeProviderUsdCost(), AnthropicMessagesAdapter, readProviderJson(), DeepSeekResponsesAdapter, getProviderErrorCode(), isRecord(), GeminiGenerateContentAdapter, OllamaChatAdapter (+24 more)

### Community 26 - "store.js"
Cohesion: 0.05
Nodes (71): brandKey(), drawPins(), feedback, getJSON(), loadArea(), markers, matchingBrand(), nearestPickup() (+63 more)

### Community 27 - "admin-guard.ts"
Cohesion: 0.09
Nodes (26): dynamic, GET(), runtime, dynamic, GET(), runtime, cancelSchema, dynamic (+18 more)

### Community 28 - "zod"
Cohesion: 0.06
Nodes (39): zod, dynamic, POST(), resolveChromiumPath(), runtime, schema, dynamic, GET() (+31 more)

### Community 29 - "MediaStudioClient.tsx"
Cohesion: 0.17
Nodes (14): FeatureLocked(), ImageGenTab, MediaStudioClient(), MediaStudioClientProps, TabFallback(), VideoGenTab, MediaStudioClientProviderProps, MediaStudioContext (+6 more)

### Community 30 - "Server Core Utilities"
Cohesion: 0.08
Nodes (24): clients, CONTENT_DIR, crypto, debounceTimers, frameTemplate, fs, helperScript, http (+16 more)

### Community 31 - "verify-model.ts"
Cohesion: 0.06
Nodes (43): meshapi-node-sdk@^2.0.1, meshapi-node-sdk, dynamic, POST(), runtime, dynamic, POST(), runtime (+35 more)

### Community 32 - "auth-options.ts"
Cohesion: 0.11
Nodes (16): @auth/prisma-adapter@^2.11.3, @auth/prisma-adapter, authenticationAdapter, credentialsSchema, LoginRateLimited, prismaAdapter, profile(), providers (+8 more)

### Community 33 - "Test Harness Runner"
Cohesion: 0.19
Nodes (25): appendFileNoFollow(), assertInFlow(), checkHarness(), eprint(), gradeCase(), isSymlink(), lexists(), loadCases() (+17 more)

### Community 34 - "getCurrentUser"
Cohesion: 0.04
Nodes (95): analyzeSchema, dynamic, POST(), runtime, dynamic, generateSchema, jsonError(), POST() (+87 more)

### Community 35 - "Run Merging Utility"
Cohesion: 0.16
Nodes (24): _can_merge(), _consolidate_text(), _consolidate_text_elements(), _element_text(), _find_elements(), traverse(), _find_runs(), _first_child_run() (+16 more)

### Community 36 - "admin-auth.ts"
Cohesion: 0.08
Nodes (33): AdminAuditPage(), dynamic, AdminBillingPage(), dynamic, AdminFeatureFlagsPage(), dynamic, AdminGuestsPage(), dynamic (+25 more)

### Community 37 - "Report Build Lite"
Cohesion: 0.19
Nodes (23): assertContained(), build(), coerceScores(), countErrors(), CSS, discoverVariants(), eprint(), esc() (+15 more)

### Community 38 - "ESLint and Build Config"
Cohesion: 0.06
Nodes (32): autoprefixer@10.4.14, postcss@8.4.24, devDependencies, autoprefixer@^10.4.14, eslint@^9.39.5, eslint-config-next@^16.4.5, jsdom@^31.0.1, pdf-lib@1.17.1 (+24 more)

### Community 39 - "email.ts"
Cohesion: 0.19
Nodes (16): dynamic, LocalInboxPage(), metadata, dynamic, metadata, ResetPasswordPage(), ResetPasswordForm(), requiredBaseUrl() (+8 more)

### Community 40 - "provider-verification-form.tsx"
Cohesion: 0.13
Nodes (13): chunks, db, events, model, chunks, db, events, model (+5 more)

### Community 41 - "automation-engine.ts"
Cohesion: 0.07
Nodes (37): createSchema, DELETE(), dynamic, GET(), mutateSchema, POST(), runtime, dynamic (+29 more)

### Community 42 - "react"
Cohesion: 0.04
Nodes (41): lucide-react, react, AudioPlayer(), AudioPlayerProps, AudioGenerateResponse, AudioStudioClient(), AudioStudioClientProps, dynamic (+33 more)

### Community 43 - "chat-workspace.tsx"
Cohesion: 0.03
Nodes (97): dynamic, encoder, jsonError(), runtime, settleUsage(), zodInput, dynamic, runtime (+89 more)

### Community 44 - "prisma.ts"
Cohesion: 0.05
Nodes (67): assignmentSchema, dynamic, jsonError(), PUT(), runtime, dynamic, jsonError(), POST() (+59 more)

### Community 45 - "Graphics Generator Template"
Cohesion: 0.11
Nodes (5): Entity, initializeSeed(), params, regenerate(), setup()

### Community 46 - "Slide Adding Script"
Cohesion: 0.26
Nodes (18): main(), run_scan(), add_slide(), add_slide_to_package(), _add_to_content_types(), _add_to_presentation_rels(), create_slide_from_layout(), _die() (+10 more)

### Community 47 - "Wizard Script Template"
Cohesion: 0.22
Nodes (18): ask(), ask_secret(), banner(), _clear(), _existing(), finish(), note(), open_url() (+10 more)

### Community 48 - "OmniBrand"
Cohesion: 0.18
Nodes (11): dynamic, ForgotPasswordPage(), BillingPage(), dynamic, AppSidebar(), navigation, SidebarProps, CheckoutButton() (+3 more)

### Community 49 - "TypeScript Configuration"
Cohesion: 0.10
Nodes (19): compilerOptions, allowImportingTsExtensions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib (+11 more)

### Community 50 - "posixpath"
Cohesion: 0.11
Nodes (23): clean_unused_files(), get_referenced_files(), get_slides_in_sldidlst(), _referenced_by(), RefusedToClean, remove_orphaned_files(), remove_orphaned_rels_files(), remove_orphaned_slides() (+15 more)

### Community 52 - "comment.py"
Cohesion: 0.24
Nodes (12): add_comment(), _append_xml(), _encode_smart_quotes(), _ensure_comment_content_types(), _ensure_comment_relationships(), _find_para_id(), _generate_hex_id(), _get_next_rid() (+4 more)

### Community 53 - "Frame Composer Utilities"
Cohesion: 0.19
Nodes (5): create_blank_frame(), create_gradient_background(), draw_circle(), draw_star(), draw_text()

### Community 54 - "watchlists/route.ts"
Cohesion: 0.17
Nodes (16): dynamic, FactCheckVerdict, POST(), runtime, schema, createOrCheckSchema, DELETE(), dynamic (+8 more)

### Community 55 - "PPTXSchemaValidator"
Cohesion: 0.21
Nodes (3): fatal_slide_errors(), is_schema_verdict(), PPTXSchemaValidator

### Community 56 - "Chat Markdown Rendering"
Cohesion: 0.10
Nodes (19): react-dom@^19.3.1, react-markdown@10.1.0, rehype-katex@^7.0.1, remark-gfm@4.0.1, remark-math@^6.0.0, react-dom, react-markdown, rehype-katex (+11 more)

### Community 57 - "coding-commands.ts"
Cohesion: 0.24
Nodes (9): CODING_COMMANDS, CodingCommand, COMMAND_CATEGORIES, COMMAND_LIBRARY_SIZE, commandAt(), HOST_COMMANDS, quoteShell(), RECIPE_PATHS (+1 more)

### Community 58 - "credential/route.ts"
Cohesion: 0.08
Nodes (35): dynamic, GET(), json(), PUT(), runtime, dynamic, jsonError(), PATCH() (+27 more)

### Community 59 - "ResearchWorkspace.tsx"
Cohesion: 0.06
Nodes (35): dynamic, GET(), runtime, ResearchPage(), EvidenceSourceItem, ResearchEvidencePanel(), SnapshotItem, WatchlistItem (+27 more)

### Community 61 - "workflows-client.tsx"
Cohesion: 0.05
Nodes (28): AgentsPage(), dynamic, dynamic, WorkflowsPage(), AgentPermissionsCard(), AgentPolicy, AgentItem, AgentsWorkspace() (+20 more)

### Community 62 - "anthropics-skills-pptx/scripts/office/helpers/pptx_theme.py"
Cohesion: 0.15
Nodes (19): part_text(), _canonical_ids(), _check_chart_axis_references(), _check_stacked_label_positions(), _declared_axes(), _ext_lst_spans(), find_chart_problems(), _strip_ext_lst() (+11 more)

### Community 63 - "leaflet.js"
Cohesion: 0.09
Nodes (4): a(), Ci(), l(), x()

### Community 64 - "adultembed/route.ts"
Cohesion: 0.16
Nodes (12): catalog, categories, directCatalog, directEntry, entry, fetchCatalog(), GET(), headers (+4 more)

### Community 65 - "OmniCanvasWorkspace.tsx"
Cohesion: 0.09
Nodes (22): CreateProjectForm(), PROJECT_COLORS, projectColorDot(), KIND_STYLES, nextArtifactId(), OmniCanvasWorkspace(), addNode(), handleKeyNudge() (+14 more)

### Community 66 - "image-providers.ts"
Cohesion: 0.17
Nodes (11): getImageProvider(), ImageGenerationInput, ImageGenerationResult, ImageProviderAdapter, VideoGenerationInput, VideoGenerationResult, GeminiImageAdapter, OpenAIImageAdapter (+3 more)

### Community 67 - "track.js"
Cohesion: 0.19
Nodes (19): brandKey(), byId(), descriptions, endSharing(), inFlight, mapData(), money, nextLabels (+11 more)

### Community 68 - "research/route.ts"
Cohesion: 0.06
Nodes (54): POST(), dynamic, json(), POST(), runtime, dynamic, GET(), json() (+46 more)

### Community 69 - "video/edit/route.ts"
Cohesion: 0.11
Nodes (27): decodeDataUrl(), dynamic, editSchema, POST(), runtime, actionSchema, dynamic, GET() (+19 more)

### Community 70 - "anthropics-skills-docx/scripts/office/helpers/pptx_theme.py"
Cohesion: 0.08
Nodes (26): opc_target(), part_text(), rels_source_part(), rezip(), safe_extract(), _canonical_ids(), _check_chart_axis_references(), _check_stacked_label_positions() (+18 more)

### Community 71 - "PowerPoint Theme Helpers"
Cohesion: 0.29
Nodes (11): part_text(), find_shared_master_themes(), _is_inert(), live_shared_master_themes(), _masters(), _notes_master_share_is_inert(), _rels_path(), _resolve() (+3 more)

### Community 72 - "Project Scripts"
Cohesion: 0.14
Nodes (14): scripts, build, db:deploy, db:generate, db:migrate, db:seed-trial, db:validate, dev (+6 more)

### Community 73 - "auto-router.ts"
Cohesion: 0.23
Nodes (10): AutoBudgetCap, AutoCandidate, AutoHistoryMessage, AutoProfile, AutoTask, classifyAutoTask(), hasRecordFlag(), modelSignals() (+2 more)

### Community 74 - "Bootstrap Page Handler"
Cohesion: 0.22
Nodes (11): bootstrapPage(), getNewestScreen(), handleRequest(), isAuthorized(), isFullDocument(), isRegularFileInsideContentDir(), parseCookies(), pathnameOf() (+3 more)

### Community 75 - "WebSocket Broadcast Server"
Cohesion: 0.22
Nodes (9): broadcast(), computeAcceptKey(), decodeFrame(), encodeFrame(), handleMessage(), handleUpgrade(), isAllowedWebSocketOrigin(), startServer() (+1 more)

### Community 76 - "Service Migration Context"
Cohesion: 0.20
Nodes (11): context, target, migrate, build, condition, web, build, depends_on (+3 more)

### Community 77 - "video-providers.ts"
Cohesion: 0.17
Nodes (11): DailymotionProvider, getAvailableProviders(), parseDailymotionDuration(), parseDuration(), UnifiedSearchResult, VideoDetails, VideoSearchOptions, VideoSearchProvider (+3 more)

### Community 78 - "AdultVideoSearch.tsx"
Cohesion: 0.20
Nodes (15): AdultVideoSearch(), check(), openVideo(), toggleFavorite(), authorizedEmbed(), authorizedListing(), formatDuration(), HistoryEntry (+7 more)

### Community 79 - "memory/route.ts"
Cohesion: 0.14
Nodes (21): deleteSchema, dynamic, GET(), patchSchema, POST(), postSchema, runtime, MemorySettingsCard() (+13 more)

### Community 80 - "app/layout.tsx"
Cohesion: 0.27
Nodes (7): inter, metadata, RootLayout(), getInitialTheme(), Theme, ThemeContext, ThemeProvider()

### Community 81 - "evaluation.py"
Cohesion: 0.14
Nodes (9): create_connection(), agent_loop(), evaluate_single_task(), extract_xml_content(), main(), parse_env_vars(), parse_evaluation_file(), parse_headers() (+1 more)

### Community 82 - "paperclip-integration.ts"
Cohesion: 0.07
Nodes (56): dynamic, GET(), runtime, appUrl(), cookieValue(), dynamic, finish(), GET() (+48 more)

### Community 83 - "WebSocket Helper"
Cohesion: 0.42
Nodes (7): connect(), nextReconnectDelay(), reloadAfterRecovery(), sessionKey(), setStatus(), showTombstone(), websocketUrl()

### Community 84 - "Browser Launcher"
Cohesion: 0.22
Nodes (8): browserLauncherForPlatform(), chmodOwnerOnly(), companionUrl(), generateToken(), initialToken(), maybeOpenBrowser(), onListen(), urlHostForHttp()

### Community 85 - "Docker Compose Config"
Cohesion: 0.22
Nodes (8): condition, db, depends_on, restart, services, migrate, volumes, postgres_data

### Community 86 - "getPrisma"
Cohesion: 0.04
Nodes (90): GET(), dynamic, POST(), runtime, POST(), updateProfileSchema, brandKitSchema, dynamic (+82 more)

### Community 87 - "Graph Rendering Script"
Cohesion: 0.39
Nodes (5): combineGraphs(), extractDotBlocks(), extractGraphBody(), main(), renderToSvg()

### Community 88 - "Docker Environment Config"
Cohesion: 0.25
Nodes (8): environment, image, restart, volumes, POSTGRES_DB, POSTGRES_PASSWORD, POSTGRES_USER, db

### Community 89 - "test-local-chat-http.mjs"
Cohesion: 0.08
Nodes (22): officeparser@8.6.0, bcryptjs, officeparser, pdf-lib, playwright-core, sharp, findChromiumExecutable(), run() (+14 more)

### Community 90 - "subscription-policy.test.mjs"
Cohesion: 0.24
Nodes (7): AssignablePlan, ManualSubscriptionInput, SubscriptionTarget, validateManualSubscriptionAssignment(), starterPlan, trialPlan, verifiedTarget

### Community 92 - "Server Stop Script"
Cohesion: 0.52
Nodes (6): command_has_server_id(), command_line_for_pid(), is_brainstorm_server(), mark_stopped(), read_expected_server_id(), stop-server.sh script

### Community 93 - "Healthcheck Config"
Cohesion: 0.48
Nodes (7): healthcheck, interval, retries, start_period, test, timeout, healthcheck

### Community 94 - "Env Variable Definitions"
Cohesion: 0.29
Nodes (7): DATABASE_URL, DIRECT_URL, OWNER_EMAIL, TRIAL_DURATION_DAYS, TRIAL_MODEL_IDS, TRIAL_TOKEN_ALLOWANCE, environment

### Community 95 - "Office Parser Library"
Cohesion: 0.29
Nodes (4): yauzl@3.4.0, yauzl, formats, inspectArchive()

### Community 96 - "http-security.ts"
Cohesion: 0.06
Nodes (48): dynamic, GET(), runtime, AgentPermissionPolicy, DEFAULT_POLICY, dynamic, GET(), keyFor() (+40 more)

### Community 97 - "experts/route.ts"
Cohesion: 0.22
Nodes (10): createSchema, dynamic, GET(), mapExpert(), POST(), runtime, DEFAULT_EXPERTS, DefaultExpertSeed (+2 more)

### Community 98 - "Matt Pocock Skill Agent"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 99 - "Matt Pocock Skill Agent"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 100 - "Claude Handoff"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 101 - "Grill Me"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 102 - "Grill With Docs"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 103 - "Handoff"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 104 - "Implement"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 105 - "Implement Spec"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 106 - "Improve Architecture"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 107 - "Loop Me"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 108 - "Retro"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 109 - "Setup Skills"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 110 - "Setup TS Modules"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 111 - "Teach"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 112 - "To Questionnaire"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 113 - "To Spec"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 114 - "To Tickets"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 115 - "Triage"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 116 - "Wait What"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 117 - "Wayfinder"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 118 - "Writing Beats"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 119 - "Writing Fragments"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 120 - "Writing Shape"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 121 - "stripe/webhook/route.ts"
Cohesion: 0.24
Nodes (12): customerId(), dateFromEpoch(), dynamic, fetchSubscription(), json(), POST(), RetryWebhook, runtime (+4 more)

### Community 122 - "chat-markdown.tsx"
Cohesion: 0.11
Nodes (15): katex@^0.19.1, mermaid@^12.4.0, katex, mermaid, AssistantMessage(), AssistantMessageProps, splitReasoning(), ChatMarkdown() (+7 more)

### Community 123 - "video/projects/route.ts"
Cohesion: 0.27
Nodes (11): clipSchema, DELETE(), dynamic, GET(), keyFor(), POST(), readProjects(), runtime (+3 more)

### Community 125 - "Brand Markup"
Cohesion: 0.40
Nodes (5): brandMarkup(), escapeHtmlText(), renderBranding(), waitingPage(), wrapInFrame()

### Community 127 - "Tailwind Config"
Cohesion: 0.40
Nodes (4): tailwindcss@3.3.2, tailwindcss@^3.3.2, tailwindcss, config

### Community 128 - "AuthorizedVideoPlayer.tsx"
Cohesion: 0.29
Nodes (7): AuthorizedVideoPlayer(), PlaybackAttempt(), PlaybackSource, clientSnapshot(), LocalVideoPlayer(), serverSnapshot(), subscribeToHydration()

### Community 129 - "VideoFfmpegToolsCard.tsx"
Cohesion: 0.12
Nodes (13): cuesToSrt(), cuesToVtt(), parseSrtToCues(), ReviewNote, SubtitleCue, VideoFfmpegToolsCard(), importSubtitleFile(), runTool() (+5 more)

### Community 130 - "UsageDashboard.tsx"
Cohesion: 0.13
Nodes (23): UsagePage(), UsagePageContent(), CommandCenterCard(), CommandCenterResponse, FilterPanel(), formatCurrency(), formatDate(), formatNumber() (+15 more)

### Community 131 - "jsonNoStore"
Cohesion: 0.15
Nodes (15): dynamic, GET(), runtime, createSchema, DELETE(), dynamic, GET(), PATCH() (+7 more)

### Community 132 - "RedliningValidator"
Cohesion: 0.25
Nodes (3): RedliningValidator, group(), text_of()

### Community 133 - "knowledge-workspace.tsx"
Cohesion: 0.13
Nodes (11): BaseDetail, formatBytes(), KnowledgeBaseItem, KnowledgeDoc, KnowledgeWorkspace(), handleUpload(), refreshDetail(), KnowledgeRagPanel() (+3 more)

### Community 134 - "enhance/route.ts"
Cohesion: 0.22
Nodes (11): dynamic, enhanceSchema, POST(), runtime, detectLanguage(), ENGLISH_MODE_SYSTEM_PROMPT, ENHANCE_MODE_SYSTEM_PROMPT, EnhancedPromptResult (+3 more)

### Community 135 - "prefix_diff.py"
Cohesion: 0.05
Nodes (43): digests(), attribute(), _block_diffs(), block_type(), canon_blocks(), canon_messages(), canon_system(), canon_tool_entry() (+35 more)

### Community 136 - "Code Review Skill"
Cohesion: 0.50
Nodes (3): interface, display_name, short_description

### Community 137 - "Codebase Design"
Cohesion: 0.50
Nodes (3): interface, display_name, short_description

### Community 138 - "Diagnosing Bugs"
Cohesion: 0.50
Nodes (3): interface, display_name, short_description

### Community 139 - "Human Loop Template"
Cohesion: 0.83
Nodes (3): capture(), hitl-loop.template.sh script, step()

### Community 140 - "Domain Modeling"
Cohesion: 0.50
Nodes (3): interface, display_name, short_description

### Community 141 - "Git Guardrails"
Cohesion: 0.50
Nodes (3): interface, display_name, short_description

### Community 142 - "Grilling"
Cohesion: 0.50
Nodes (3): interface, display_name, short_description

### Community 143 - "Migrate to Shoehorn"
Cohesion: 0.50
Nodes (3): interface, display_name, short_description

### Community 144 - "Pull Request Skill"
Cohesion: 0.50
Nodes (3): interface, display_name, short_description

### Community 145 - "Prototype"
Cohesion: 0.50
Nodes (3): interface, display_name, short_description

### Community 146 - "Research"
Cohesion: 0.50
Nodes (3): interface, display_name, short_description

### Community 147 - "Scaffold Exercises"
Cohesion: 0.50
Nodes (3): interface, display_name, short_description

### Community 148 - "Setup Pre-commit"
Cohesion: 0.50
Nodes (3): interface, display_name, short_description

### Community 149 - "Test-Driven Development"
Cohesion: 0.50
Nodes (3): interface, display_name, short_description

### Community 150 - "Wizard"
Cohesion: 0.50
Nodes (3): interface, display_name, short_description

### Community 151 - "Writing for Agents"
Cohesion: 0.50
Nodes (3): interface, display_name, short_description

### Community 153 - "canvas/route.ts"
Cohesion: 0.25
Nodes (14): actionSchema, canvasKey(), dynamic, edgeSchema, GET(), loadState(), nodeSchema, persistState() (+6 more)

### Community 155 - "RedliningValidator"
Cohesion: 0.25
Nodes (3): RedliningValidator, group(), text_of()

### Community 156 - "aggregate_benchmark.py"
Cohesion: 0.13
Nodes (14): aggregate_results(), calculate_stats(), generate_benchmark(), generate_markdown(), load_run_results(), main(), city(), distance() (+6 more)

### Community 157 - "courier-map.js"
Cohesion: 0.27
Nodes (14): animateRider(), checkTiles(), clearRetry(), createMap(), destroy(), drawRoute(), follow(), message() (+6 more)

### Community 158 - "media-providers/types.ts"
Cohesion: 0.11
Nodes (16): animationProviders, audioProviders, MediaProviderInfo, MediaProviderType, AnimationGenerateResponse, AnimationProvider, AudioGenerateRequest, AudioGenerateResponse (+8 more)

### Community 159 - "wave2-wave3-engines.test.mjs"
Cohesion: 0.18
Nodes (16): buildSafeFailoverPlan(), circuitOpenUntil, FailoverCandidate, FailoverPlan, isCircuitOpen(), recordProviderFailure(), recordProviderSuccess(), buildTermVector() (+8 more)

### Community 163 - "server.py"
Cohesion: 0.14
Nodes (10): connect(), Handler, initialize(), main(), now(), order_payload(), receipt(), RequestError (+2 more)

### Community 164 - "CompareWorkspace"
Cohesion: 0.15
Nodes (4): CompareWorkspace(), Model, Result, SavedComparison

### Community 165 - "anthropics-skills-xlsx/scripts/office/helpers/pptx_chart.py"
Cohesion: 0.31
Nodes (8): _canonical_ids(), _check_chart_axis_references(), _check_stacked_label_positions(), _declared_axes(), _ext_lst_spans(), find_chart_problems(), _strip_ext_lst(), _undeclared_axes()

### Community 180 - "RedliningValidator"
Cohesion: 0.25
Nodes (3): RedliningValidator, group(), text_of()

### Community 181 - "project-switcher.tsx"
Cohesion: 0.14
Nodes (8): getColorDot(), Project, PROJECT_COLORS, ProjectSwitcher(), ProjectSwitcherProps, cn(), Input, InputProps

### Community 182 - "workspace-shell.tsx"
Cohesion: 0.21
Nodes (6): MonthlyUsage, MonthlyUsageCard(), RecentConversationRow(), RecentConversation, WorkspaceShell(), WorkspaceViewer

### Community 183 - "VideoSearchStudio.tsx"
Cohesion: 0.11
Nodes (20): metricFormat, VideoCard(), VideoCardProps, formatTime(), isValidHttpUrl(), QUALITY_OPTIONS, VideoPlayer(), VideoPlayerProps (+12 more)

### Community 184 - "F"
Cohesion: 0.24
Nodes (11): F(), G(), h(), j(), k(), ke(), me(), Oe() (+3 more)

### Community 185 - "requireAdminApi"
Cohesion: 0.19
Nodes (13): createSchema, DELETE(), dynamic, GET(), PATCH(), POST(), runtime, updateSchema (+5 more)

### Community 186 - "e"
Cohesion: 0.27
Nodes (10): c(), e(), hi(), m(), q(), Qe(), ve(), xe() (+2 more)

### Community 187 - "test-pause-stream-integration.mjs"
Cohesion: 0.06
Nodes (24): cache, { convertGuestHistory }, db, fixturePrefix, nativeRequire, root, sessionIds, url (+16 more)

### Community 188 - "p"
Cohesion: 0.22
Nodes (9): Ae(), be(), De(), ei(), Ie(), ii(), p(), pe() (+1 more)

### Community 189 - "route-editor.js"
Cohesion: 0.33
Nodes (6): addPin(), feedback, fillRoutePins(), pins, routeEditor, saveRoad

### Community 190 - "Jt"
Cohesion: 0.29
Nodes (7): Jt(), Le(), O(), Qt(), Re(), $t(), te()

### Community 191 - "next"
Cohesion: 0.07
Nodes (20): next, dynamic, GET(), isDatabaseHealthy(), runtime, dynamic, GET(), jsonError() (+12 more)

### Community 192 - "select.tsx"
Cohesion: 0.26
Nodes (10): clsx@^2.1.0, clsx, MediaProviderSelector(), MediaProviderSelectorProps, Model, cn(), Select, SelectItem (+2 more)

### Community 193 - "d"
Cohesion: 0.33
Nodes (6): at(), d(), ht(), Li(), v(), W()

### Community 195 - "admin-user-detail.tsx"
Cohesion: 0.09
Nodes (28): ActivityTab(), AdminUserDetail(), fetchUser(), grantSubscription(), revokeSubscription(), updatePermission(), updateUser(), AuditTab() (+20 more)

### Community 196 - "auth.ts"
Cohesion: 0.10
Nodes (23): next-auth@^5.0.0-beta.32, next-auth, dynamic, GET, POST(), runtime, dynamic, SignInPage() (+15 more)

### Community 197 - "discovery-ui.js"
Cohesion: 0.50
Nodes (3): cuisines, navigate(), setFilter()

### Community 198 - "i"
Cohesion: 0.50
Nodes (5): i(), Mi(), ne(), e(), zi()

### Community 199 - "bi"
Cohesion: 0.50
Nodes (4): bi(), Pi(), Ti(), u()

### Community 200 - "oi"
Cohesion: 0.67
Nodes (4): Je(), ni(), oi(), si()

### Community 202 - "credits/route.ts"
Cohesion: 0.22
Nodes (9): creditSchema, dynamic, GET(), POST(), runtime, canAdjustTargetCredits(), admin, check() (+1 more)

### Community 204 - "tts/route.ts"
Cohesion: 0.10
Nodes (25): dynamic, GET(), runtime, buildSvgFrame(), dynamic, exportSchema, POST(), runtime (+17 more)

### Community 205 - "admin/notifications/route.ts"
Cohesion: 0.25
Nodes (7): createSchema, dynamic, GET(), PATCH(), POST(), runtime, updateSchema

### Community 206 - "workflows/route.ts"
Cohesion: 0.32
Nodes (7): createSchema, DELETE(), dynamic, GET(), keyFor(), runtime, stepSchema

### Community 207 - "verify-email/page.tsx"
Cohesion: 0.38
Nodes (4): dynamic, metadata, VerifyEmailPage(), VerifyEmailForm()

### Community 208 - "AdminPlansClient"
Cohesion: 0.19
Nodes (12): AdminPlansClient(), createCoupon(), deleteCoupon(), reloadCoupons(), toggleCoupon(), AdminPlanManager(), ModelOption, newPlan() (+4 more)

### Community 209 - "test-pause-stream-integration.mjs"
Cohesion: 0.09
Nodes (14): cache, db, fixtureId, {reserveChatRequest,ConversationNotFoundError,ConversationBusyError,DuplicateRequestError,EntitlementError}, root, cache, captured, chat (+6 more)

### Community 210 - "src_generated_prisma_client"
Cohesion: 0.09
Nodes (36): server-only, db, db, email, modelNames, newSession(), dynamic, json() (+28 more)

### Community 211 - "ImageEditToolsCard"
Cohesion: 0.15
Nodes (4): ImageEditToolsCard(), handleDrop(), handleFileUpload(), loadFile()

### Community 212 - "[userId]/route.ts"
Cohesion: 0.17
Nodes (15): dynamic, GET(), jsonError(), runtime, DELETE(), dynamic, GET(), jsonError() (+7 more)

### Community 213 - "users/page.tsx"
Cohesion: 0.24
Nodes (10): AdminUsersPage(), dynamic, AdminUsersClient(), fetchUsers(), handleSearch(), patchUser(), submitGrant(), submitRemoveAccount() (+2 more)

### Community 215 - "adult-search.ts"
Cohesion: 0.38
Nodes (8): Video, VideoSort, ProviderStatus, statusLabels, VideoSearchStudioClientProps, AdultVideoSource, adultVideoSources, readAdultSearchFilters()

### Community 216 - "razorpay/webhook/route.ts"
Cohesion: 0.47
Nodes (5): dynamic, POST(), runtime, verifyWebhookSignature(), razorpayStatus()

### Community 217 - "VideoSearchStudioClient"
Cohesion: 0.28
Nodes (6): readEntries(), SearchEntry, VideoSearchLibrary(), VideoSearchStudioClient(), loadMore(), pageHref()

### Community 220 - "coding/projects/route.ts"
Cohesion: 0.24
Nodes (12): CodingProjectRecord, CodingProjectVersion, DELETE(), dynamic, fileSchema, GET(), keyFor(), POST() (+4 more)

### Community 221 - "register/page.tsx"
Cohesion: 0.47
Nodes (3): dynamic, RegisterPage(), RegisterForm()

### Community 222 - "eporner/route.ts"
Cohesion: 0.36
Nodes (9): catalog, GET(), headers, video, epornerListingUrl(), epornerOrigin, epornerPlayerUrl(), epornerThumbnailUrl() (+1 more)

### Community 223 - "providers/page.tsx"
Cohesion: 0.25
Nodes (5): AdminProvidersPage(), dynamic, PROVIDERS, ModelPricingForm(), ProviderCredentialForm()

### Community 224 - "image/projects/route.ts"
Cohesion: 0.27
Nodes (11): DELETE(), dynamic, GET(), ImageProjectRecord, keyFor(), layerSchema, POST(), readProjects() (+3 more)

### Community 225 - "start-production.mjs"
Cohesion: 0.40
Nodes (3): fileSetKeys, root, standalone

### Community 226 - "coding-workspace.tsx"
Cohesion: 0.24
Nodes (6): CodingAssistant(), Message, WorkspaceFile, ProjectSummary, CodingPreviewBrowser(), PreviewConsoleEntry

### Community 227 - "admin-auth.ts"
Cohesion: 0.13
Nodes (11): dynamic, GET(), runtime, dynamic, GET(), runtime, dynamic, GET() (+3 more)

### Community 228 - "ImageEditToolsCard.tsx"
Cohesion: 0.22
Nodes (9): downloadZip(), AssetRecord, DEFAULT_PARAMS, EditorLayer, EditParams, EditResult, SavedImageProject, crc32() (+1 more)

### Community 229 - "AdminUserDetailClient"
Cohesion: 0.70
Nodes (5): AdminUserDetailClient(), reload(), submitCreditAdjustment(), toggleBillingExempt(), toggleStatus()

### Community 230 - "prisma"
Cohesion: 0.50
Nodes (3): prisma@^7.10.1, commandArgs, prisma

### Community 231 - "MovieLibrary"
Cohesion: 0.67
Nodes (3): MovieLibrary(), openMovie(), renderCard()

### Community 233 - "GuestWorkspace"
Cohesion: 0.17
Nodes (10): dynamic, GuestPage(), GuestWorkspace(), handleKeyDown(), handleSubmit(), sendMessage(), History, Model (+2 more)

### Community 234 - "CodingWorkspace"
Cohesion: 0.24
Nodes (5): dynamic, Page(), CodingWorkspace(), buildAppWithAi(), saveCurrentProject()

### Community 235 - "AdminNotificationsClient"
Cohesion: 0.83
Nodes (4): AdminNotificationsClient(), publish(), reload(), toggle()

### Community 236 - "admin-shell.tsx"
Cohesion: 0.22
Nodes (8): AdminLayout(), dynamic, AdminNavItem, AdminShell(), AdminShellViewer, NAV_ITEMS, AdminGuardOptions, AdminPermission

### Community 237 - "[userId]/permissions/route.ts"
Cohesion: 0.15
Nodes (14): defaultsSchema, dynamic, GET(), PUT(), runtime, DELETE(), dynamic, grantSchema (+6 more)

### Community 241 - "test-local-guest-http.mjs"
Cohesion: 0.29
Nodes (6): accounts, jar, login(), pool, request(), url

### Community 246 - "settings/route.ts"
Cohesion: 0.29
Nodes (6): DEFAULT_SETTINGS, dynamic, GET(), PUT(), runtime, settingsSchema

### Community 248 - "admin-dashboard.tsx"
Cohesion: 0.38
Nodes (5): AdminDashboard(), ChartData, DashboardStats, SimpleBarChart(), SimpleLineChart()

### Community 249 - "AdminFeatureManager"
Cohesion: 0.33
Nodes (3): AdminFeatureManager(), fetchSecurity(), rotateCredential()

### Community 250 - "passkey/route.ts"
Cohesion: 0.22
Nodes (16): challengeKeyFor(), DELETE(), dynamic, GET(), keyFor(), listPasskeys(), POST(), registerSchema (+8 more)

### Community 252 - "guests/route.ts"
Cohesion: 0.33
Nodes (5): blockSchema, dynamic, GET(), PATCH(), runtime

### Community 253 - "subscriptions/route.ts"
Cohesion: 0.33
Nodes (5): actionSchema, dynamic, GET(), PATCH(), runtime

### Community 254 - "support/route.ts"
Cohesion: 0.33
Nodes (5): dynamic, GET(), POST(), replySchema, runtime

### Community 255 - "admin-sidebar.tsx"
Cohesion: 0.33
Nodes (4): AdminSidebar(), AdminSidebarProps, NavItem, NavSection

### Community 257 - "AdminFeatureFlagsClient"
Cohesion: 0.21
Nodes (10): AdminSettingsPage(), DEFAULT_SETTINGS, dynamic, AdminFeatureFlagsClient(), createFlag(), deleteFlag(), reload(), toggleFlag() (+2 more)

## Knowledge Gaps
- **1 isolated node(s):** `RFC-6455`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1878 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **35 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `next` to `readBoundedJsonRequest`, `AdminFeatureFlagsClient`, `AdminPageHeader`, `jsonNoStore`, `UsageDashboard.tsx`, `knowledge-workspace.tsx`, `enhance/route.ts`, `AdultVideoSearch.tsx`, `video-search/route.ts`, `package.json`, `api/compare/route.ts`, `Button`, `useTheme`, `AdminPlansClient`, `canvas/route.ts`, `admin-guard.ts`, `zod`, `MediaStudioClient.tsx`, `verify-model.ts`, `getCurrentUser`, `admin-auth.ts`, `CompareWorkspace`, `email.ts`, `automation-engine.ts`, `react`, `chat-workspace.tsx`, `prisma.ts`, `OmniBrand`, `watchlists/route.ts`, `VideoSearchStudio.tsx`, `workspace-shell.tsx`, `credential/route.ts`, `ResearchWorkspace.tsx`, `workflows-client.tsx`, `adultembed/route.ts`, `OmniCanvasWorkspace.tsx`, `admin-user-detail.tsx`, `auth.ts`, `research/route.ts`, `video/edit/route.ts`, `tts/route.ts`, `workflows/route.ts`, `memory/route.ts`, `verify-email/page.tsx`, `test-pause-stream-integration.mjs`, `src_generated_prisma_client`, `paperclip-integration.ts`, `[userId]/route.ts`, `users/page.tsx`, `getPrisma`, `app/layout.tsx`, `razorpay/webhook/route.ts`, `VideoSearchStudioClient`, `adult-search.ts`, `coding/projects/route.ts`, `register/page.tsx`, `eporner/route.ts`, `providers/page.tsx`, `http-security.ts`, `experts/route.ts`, `image/projects/route.ts`, `coding-workspace.tsx`, `ImageEditToolsCard.tsx`, `admin-auth.ts`, `GuestWorkspace`, `CodingWorkspace`, `admin-shell.tsx`, `admin-dashboard.tsx`, `stripe/webhook/route.ts`, `passkey/route.ts`, `video/projects/route.ts`, `admin-sidebar.tsx`?**
  _High betweenness centrality (0.125) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `readBoundedJsonRequest()` (e.g. with `harness()` and `api()`) actually correct?**
  _`readBoundedJsonRequest()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **What connects `RFC-6455` to the rest of the system?**
  _1 weakly-connected nodes found - possible missing edges._
- **Should `readBoundedJsonRequest` be split into smaller, more focused modules?**
  _Cohesion score 0.032419687592101384 - nodes in this community are weakly interconnected._
- **Why does `react` connect `react` to `AuthorizedVideoPlayer.tsx`, `AdminFeatureFlagsClient`, `UsageDashboard.tsx`, `AdminPageHeader`, `VideoFfmpegToolsCard.tsx`, `knowledge-workspace.tsx`, `local-motion-resolution.tsx`, `XhamsterSearch.tsx`, `VideoStudio.tsx`, `package.json`, `Button`, `useTheme`, `test-guest-reservation-concurrency.mjs`, `MediaStudioClient.tsx`, `CompareWorkspace`, `provider-verification-form.tsx`, `automation-engine.ts`, `chat-workspace.tsx`, `OmniBrand`, `project-switcher.tsx`, `workspace-shell.tsx`, `VideoSearchStudio.tsx`, `Chat Markdown Rendering`, `test-pause-stream-integration.mjs`, `ResearchWorkspace.tsx`, `workflows-client.tsx`, `next`, `select.tsx`, `OmniCanvasWorkspace.tsx`, `admin-user-detail.tsx`, `research/route.ts`, `auth.ts`, `AdultVideoSearch.tsx`, `memory/route.ts`, `app/layout.tsx`, `AdminPlansClient`, `verify-email/page.tsx`, `users/page.tsx`, `adult-search.ts`, `VideoSearchStudioClient`, `register/page.tsx`, `providers/page.tsx`, `coding-workspace.tsx`, `ImageEditToolsCard.tsx`, `GuestWorkspace`, `admin-shell.tsx`, `admin-dashboard.tsx`, `AdminFeatureManager`, `chat-markdown.tsx`, `admin-sidebar.tsx`?**
  _High betweenness centrality (0.050) - this node is a cross-community bridge._
- **Should `ref_node_assert` be split into smaller, more focused modules?**
  _Cohesion score 0.052503052503052504 - nodes in this community are weakly interconnected._
- **Why does `getPrisma()` connect `getPrisma` to `readBoundedJsonRequest`, `AdminFeatureFlagsClient`, `AdminPageHeader`, `jsonNoStore`, `enhance/route.ts`, `video-search/route.ts`, `api/compare/route.ts`, `canvas/route.ts`, `admin-guard.ts`, `zod`, `verify-model.ts`, `auth-options.ts`, `getCurrentUser`, `admin-auth.ts`, `automation-engine.ts`, `chat-workspace.tsx`, `prisma.ts`, `OmniBrand`, `watchlists/route.ts`, `requireAdminApi`, `credential/route.ts`, `workflows-client.tsx`, `next`, `research/route.ts`, `video/edit/route.ts`, `credits/route.ts`, `tts/route.ts`, `admin/notifications/route.ts`, `workflows/route.ts`, `memory/route.ts`, `src_generated_prisma_client`, `paperclip-integration.ts`, `[userId]/route.ts`, `users/page.tsx`, `razorpay/webhook/route.ts`, `coding/projects/route.ts`, `providers/page.tsx`, `http-security.ts`, `experts/route.ts`, `image/projects/route.ts`, `admin-auth.ts`, `[userId]/permissions/route.ts`, `settings/route.ts`, `stripe/webhook/route.ts`, `passkey/route.ts`, `video/projects/route.ts`, `guests/route.ts`, `subscriptions/route.ts`, `support/route.ts`?**
  _High betweenness centrality (0.047) - this node is a cross-community bridge._