# Graph Report - multi ap  (2026-11-18)

## Corpus Check
- 471 files · ~679,263 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 196 file(s) not represented in the graph (top: .xsd 117, .ttf 54, .xml 6)

## Summary
- 3112 nodes · 7436 edges · 208 communities (167 shown, 41 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 121 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `0a71a5eb`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- confirm-account-deletion/route.ts
- ref_node_assert
- Diff and Canonicalization Tools
- MCP Connection Management
- PowerPoint Schema Errors
- DOCX Validation
- PPTX Validation
- getCurrentUser
- Database and Crypto Setup
- Report Generation Scripts
- DOCX Change Acceptance
- test-guest-issuance-concurrency.mjs
- getPrisma
- dependencies
- Conversation Block Probe
- Easing Functions
- build
- api/compare/route.ts
- App Sidebar UI Components
- Admin Pages and Plans
- Office Validation CLI
- Guest Stream Integration
- extract_form_field_info.py
- Environment Config Variables
- readBoundedJsonRequest
- Provider Adapter Implementations
- store.js
- Review Generation Script
- Guest Conversion Tests
- requiresTrainingConsent
- Server Core Utilities
- Bedrock Adapter
- Office File Merging
- Test Harness Runner
- next
- Run Merging Utility
- Chat Attachment UI
- Report Build Lite
- ESLint and Build Config
- User Management API
- bounded-json-request.ts
- Chat Context Utilities
- next-auth
- Attachment Processing
- Local Inbox & Registration
- Graphics Generator Template
- Slide Adding Script
- Wizard Script Template
- consumeRateLimit
- TypeScript Configuration
- PPTX Cleanup Script
- GIF Builder
- Office Document Comment Handler
- Frame Composer Utilities
- Provider Event Stream Consumers
- Validation Image Generator
- Chat Markdown Rendering
- Security & Office Parsing
- Plan Management API
- Guest Page UI
- Chat Workspace Attachment Handling
- @prisma/adapter-pg
- PowerPoint Theme Helpers
- leaflet.js
- evaluation.py
- package.json
- index.ts
- track.js
- Email Verification Page
- Skill Packaging Script
- PowerPoint Theme Helpers
- PowerPoint Theme Helpers
- Project Scripts
- Auto Routing
- Bootstrap Page Handler
- WebSocket Broadcast Server
- Service Migration Context
- neighborhood.js
- PowerPoint Chart Validation
- PowerPoint Chart Validation
- Root Layout Provider
- Landing Page UI
- PowerPoint Chart Validation
- WebSocket Helper
- Browser Launcher
- Docker Compose Config
- api/chat/route.ts
- Graph Rendering Script
- Docker Environment Config
- test-local-guest-http.mjs
- subscription-policy.test.mjs
- GIF Validator
- Server Stop Script
- Healthcheck Config
- Env Variable Definitions
- Office Parser Library
- Reset Password Page
- RedliningValidator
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
- Forgot Password Flow
- OpenAI Adapter
- Brand Markup
- Tailwind Config
- Theme Hook
- Alibaba Adapter
- credential/route.ts
- DeepSeek Adapter
- test-database-integration.mjs
- OpenRouter Adapter
- Perplexity Adapter
- XAI Adapter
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
- Prisma Config
- Model Pricing Policy
- getTextProvider
- test-local-registration-http.mjs
- courier-map.js
- Moonshot Adapter
- discovery.py
- Start Server Script
- Next Config
- .api
- src_generated_prisma_client
- google-oauth-policy.ts
- Bundle Artifact Script
- Init Artifact Script
- Block Dangerous Git
- Find Polluter Script
- Design Tokens
- server.py
- test-pause-stream-integration.mjs
- auth-session-policy.test.mjs
- F
- guest/compare/route.ts
- e
- checkout-button.tsx
- p
- route-editor.js
- Jt
- verify-email/page.tsx
- get_easing
- d
- LlamaAdapter
- oauth-account-security.ts
- FreeLLMAPIAdapter
- discovery-ui.js
- i
- bi
- oi
- addChandigarhStreets
- GroqChatCompletionsAdapter

## God Nodes (most connected - your core abstractions)
1. `getPrisma()` - 98 edges
2. `consumeRateLimit()` - 78 edges
3. `getCurrentUser()` - 75 edges
4. `isOwnerAccount()` - 71 edges
5. `next` - 70 edges
6. `isTrustedSameOrigin()` - 66 edges
7. `readBoundedJsonRequest()` - 65 edges
8. `consumeProviderEventStream()` - 56 edges
9. `server-only` - 51 edges
10. `getProviderErrorCode()` - 39 edges

## Surprising Connections (you probably didn't know these)
- `harness()` --indirect_call--> `readBoundedJsonRequest()`  [INFERRED]
  tests/conversation-management.test.mjs → src/lib/bounded-json-request.ts
- `api()` --indirect_call--> `readBoundedJsonRequest()`  [INFERRED]
  tests/guest-admin.test.mjs → src/lib/bounded-json-request.ts
- `api()` --indirect_call--> `readBoundedJsonRequest()`  [INFERRED]
  tests/guest-chat-api.test.mjs → src/lib/bounded-json-request.ts
- `api()` --indirect_call--> `readBoundedJsonRequest()`  [INFERRED]
  tests/guest-conversion-api.test.mjs → src/lib/bounded-json-request.ts
- `api()` --indirect_call--> `consumeProviderEventStream()`  [INFERRED]
  tests/guest-compare-api.test.mjs → src/lib/providers/sse.ts

## Import Cycles
- None detected.

## Communities (208 total, 41 thin omitted)

### Community 0 - "confirm-account-deletion/route.ts"
Cohesion: 0.09
Nodes (35): dynamic, jsonError(), POST(), runtime, schema, dynamic, genericResponse(), POST() (+27 more)

### Community 1 - "ref_node_assert"
Cohesion: 0.06
Nodes (19): typescript, root, standalone, guestGenerationInputSchema, repositoryRoot, repositoryRoot, repositoryRoot, repositoryRoot (+11 more)

### Community 2 - "Diff and Canonicalization Tools"
Cohesion: 0.05
Nodes (44): attribute(), _block_diffs(), block_type(), canon_blocks(), canon_messages(), canon_system(), canon_tool_entry(), canon_tools() (+36 more)

### Community 3 - "MCP Connection Management"
Cohesion: 0.08
Nodes (5): create_connection(), MCPConnection, MCPConnectionHTTP, MCPConnectionSSE, MCPConnectionStdio

### Community 4 - "PowerPoint Schema Errors"
Cohesion: 0.07
Nodes (7): find_chart_problems(), fatal_slide_errors(), is_schema_verdict(), BaseSchemaValidator, _load_schema(), DOCXSchemaValidator, PPTXSchemaValidator

### Community 5 - "DOCX Validation"
Cohesion: 0.05
Nodes (10): find_chart_problems(), fatal_slide_errors(), is_schema_verdict(), BaseSchemaValidator, _load_schema(), DOCXSchemaValidator, PPTXSchemaValidator, RedliningValidator (+2 more)

### Community 6 - "PPTX Validation"
Cohesion: 0.05
Nodes (9): find_chart_problems(), fatal_slide_errors(), is_schema_verdict(), BaseSchemaValidator, DOCXSchemaValidator, PPTXSchemaValidator, RedliningValidator, group() (+1 more)

### Community 7 - "getCurrentUser"
Cohesion: 0.13
Nodes (28): dynamic, PATCH(), runtime, POST(), dynamic, GET(), runtime, BillingPage() (+20 more)

### Community 8 - "Database and Crypto Setup"
Cohesion: 0.05
Nodes (37): pg, ownerEmail, pool, pool, cache, connection, { consumeProviderEventStream }, db (+29 more)

### Community 9 - "Report Generation Scripts"
Cohesion: 0.05
Nodes (28): main(), _merge_or_die(), main(), get_bounding_box_messages(), RectAndField, create_validation_image(), extract_form_structure(), main() (+20 more)

### Community 10 - "DOCX Change Acceptance"
Cohesion: 0.08
Nodes (24): accept_changes(), _setup_libreoffice_macro(), _ensure_shim(), get_soffice_env(), _needs_shim(), run_soffice(), _ensure_shim(), get_soffice_env() (+16 more)

### Community 11 - "test-guest-issuance-concurrency.mjs"
Cohesion: 0.10
Nodes (15): db, exports, fixtureDb, ipHash, secret, settings, db, rollback (+7 more)

### Community 12 - "getPrisma"
Cohesion: 0.10
Nodes (26): dynamic, GET(), json(), PUT(), runtime, dynamic, GET(), runtime (+18 more)

### Community 13 - "dependencies"
Cohesion: 0.07
Nodes (28): dependencies, @auth/prisma-adapter@^2.11.3, @aws-sdk/client-bedrock@^3.1163.0, clsx@^2.1.0, framer-motion@^14.10.1, @heroicons/react@^2.0.18, next@^16.4.5, pg@^8.23.1 (+20 more)

### Community 14 - "Conversation Block Probe"
Cohesion: 0.07
Nodes (25): block_key(), count_thinking(), digests(), estimate_input_tokens(), is_conversation_check_400(), iter_lines(), load_capture(), main() (+17 more)

### Community 15 - "Easing Functions"
Cohesion: 0.08
Nodes (14): apply_squash_stretch(), calculate_arc_motion(), ease_back_in(), ease_back_in_out(), ease_back_out(), ease_in_bounce(), ease_in_cubic(), ease_in_out_bounce() (+6 more)

### Community 16 - "build"
Cohesion: 0.06
Nodes (35): name, needs, runs-on, steps, timeout-minutes, env, NODE_ENV, POSTGRES_DB (+27 more)

### Community 17 - "api/compare/route.ts"
Cohesion: 0.14
Nodes (24): dynamic, encoder, jsonError(), POST(), runtime, schema, dynamic, encoder (+16 more)

### Community 18 - "App Sidebar UI Components"
Cohesion: 0.11
Nodes (23): @heroicons/react, react, AppSidebar(), navigation, SidebarProps, ChatHeader(), ChatHeaderProps, Conversation (+15 more)

### Community 19 - "Admin Pages and Plans"
Cohesion: 0.06
Nodes (32): AdminPage(), dynamic, providers, stringArray(), AdminGuestPolicy(), AdminPlanManager(), ModelOption, newPlan() (+24 more)

### Community 20 - "Office Validation CLI"
Cohesion: 0.05
Nodes (10): _fail(), _has_tracked_changes(), main(), _fail(), _has_tracked_changes(), main(), _load_schema(), _fail() (+2 more)

### Community 21 - "Guest Stream Integration"
Cohesion: 0.10
Nodes (15): cache, { createGuestSession }, db, { expireGuestHistory, recoverStalledGuestRequests }, nativeRequire, { readGuestHistory }, rollback, root (+7 more)

### Community 22 - "extract_form_field_info.py"
Cohesion: 0.16
Nodes (10): get_field_info(), get_full_annotation_field_id(), make_field_dict(), write_field_info(), fill_pdf_fields(), monkeypatch_pydpf_method(), validation_error_for_field_value(), fill_pdf_form() (+2 more)

### Community 23 - "Environment Config Variables"
Cohesion: 0.06
Nodes (32): ANTHROPIC_API_KEY, AUTH_SECRET, AUTH_TRUST_HOST, AWS_ACCESS_KEY_ID, AWS_DEFAULT_REGION, AWS_REGION, AWS_SECRET_ACCESS_KEY, AWS_SESSION_TOKEN (+24 more)

### Community 24 - "readBoundedJsonRequest"
Cohesion: 0.11
Nodes (21): zod, dynamic, POST(), runtime, schema, checkoutInput, dynamic, error() (+13 more)

### Community 25 - "Provider Adapter Implementations"
Cohesion: 0.24
Nodes (9): server-only, getProviderErrorCode(), isRecord(), FREELLMAPI_BASE_URL, GeminiGenerateContentAdapter, consumeProviderEventStream(), ChatInputMessage, ProviderStreamEvent (+1 more)

### Community 26 - "store.js"
Cohesion: 0.05
Nodes (56): bill(), brands, byId(), cart, cheapest(), coupon, discount(), esc() (+48 more)

### Community 27 - "Review Generation Script"
Cohesion: 0.12
Nodes (8): build_run(), embed_file(), find_runs(), _find_runs_recursive(), generate_html(), get_mime_type(), load_previous_iteration(), ReviewHandler

### Community 28 - "Guest Conversion Tests"
Cohesion: 0.15
Nodes (20): cache, { convertGuestHistory }, db, fixturePrefix, nativeRequire, newSession(), root, sessionIds (+12 more)

### Community 29 - "requiresTrainingConsent"
Cohesion: 0.27
Nodes (13): dynamic, GET(), json(), runtime, POST(), isAllowedChatModel(), requiresTrainingConsent(), validateGuestActivation() (+5 more)

### Community 30 - "Server Core Utilities"
Cohesion: 0.08
Nodes (24): clients, CONTENT_DIR, crypto, debounceTimers, frameTemplate, fs, helperScript, http (+16 more)

### Community 31 - "Bedrock Adapter"
Cohesion: 0.12
Nodes (19): getDashScopeBaseUrl(), BedrockConverseAdapter, encoder, getBedrockRegion(), listBedrockModels(), mapBedrockModels(), readProviderJson(), asRecord() (+11 more)

### Community 32 - "Office File Merging"
Cohesion: 0.17
Nodes (9): opc_target(), rels_source_part(), rendered_text(), rezip(), safe_extract(), opc_target(), rels_source_part(), rezip() (+1 more)

### Community 33 - "Test Harness Runner"
Cohesion: 0.19
Nodes (25): appendFileNoFollow(), assertInFlow(), checkHarness(), eprint(), gradeCase(), isSymlink(), lexists(), loadCases() (+17 more)

### Community 34 - "next"
Cohesion: 0.18
Nodes (7): next, dynamic, metadata, SettingsPage(), AccountDeletionForm(), StripeCancellationForm(), config

### Community 35 - "Run Merging Utility"
Cohesion: 0.17
Nodes (23): _can_merge(), _consolidate_text(), _consolidate_text_elements(), _element_text(), _find_elements(), traverse(), _find_runs(), _first_child_run() (+15 more)

### Community 36 - "Chat Attachment UI"
Cohesion: 0.20
Nodes (13): AttachmentButtons(), AttachmentCards(), DisplayAttachment, ChatComposer(), ChatComposerProps, ChatGenerationControls(), Message, Model (+5 more)

### Community 37 - "Report Build Lite"
Cohesion: 0.19
Nodes (23): assertContained(), build(), coerceScores(), countErrors(), CSS, discoverVariants(), eprint(), esc() (+15 more)

### Community 38 - "ESLint and Build Config"
Cohesion: 0.09
Nodes (23): autoprefixer@10.4.14, postcss@8.4.24, devDependencies, autoprefixer@^10.4.14, eslint@^9.39.5, eslint-config-next@^16.4.5, pdf-lib@1.17.1, postcss@^8.4.24 (+15 more)

### Community 39 - "User Management API"
Cohesion: 0.11
Nodes (22): dynamic, GET(), jsonError(), requireOwner(), runtime, dynamic, jsonError(), PATCH() (+14 more)

### Community 40 - "bounded-json-request.ts"
Cohesion: 0.12
Nodes (21): dynamic, GET, POST(), runtime, checkoutInput, dynamic, error(), POST() (+13 more)

### Community 41 - "Chat Context Utilities"
Cohesion: 0.20
Nodes (18): AccessPrincipal, attachmentImages(), attachmentPrompt(), imageTokenReserve(), estimateMessageTokens(), fitChatContext(), FittedChatContext, ProviderChatMessage (+10 more)

### Community 42 - "next-auth"
Cohesion: 0.16
Nodes (9): next-auth@^5.0.0-beta.32, next-auth, dynamic, SignInPage(), SignInForm(), JWT, next-auth, next-auth/jwt (+1 more)

### Community 43 - "Attachment Processing"
Cohesion: 0.18
Nodes (20): sharp, dynamic, runtime, ChatAttachment, DOCUMENT_EXTENSIONS, IMAGE_MIME_TYPES, IMAGE_TOKEN_RESERVE, MAX_ATTACHMENT_BYTES (+12 more)

### Community 44 - "Local Inbox & Registration"
Cohesion: 0.20
Nodes (15): dynamic, LocalInboxPage(), metadata, dynamic, RegisterPage(), RegisterForm(), requiredBaseUrl(), sendAccountDeletionEmail() (+7 more)

### Community 45 - "Graphics Generator Template"
Cohesion: 0.11
Nodes (5): Entity, initializeSeed(), params, regenerate(), setup()

### Community 46 - "Slide Adding Script"
Cohesion: 0.31
Nodes (16): add_slide(), add_slide_to_package(), _add_to_content_types(), _add_to_presentation_rels(), create_slide_from_layout(), _die(), duplicate_slide(), _find_slide_relationship() (+8 more)

### Community 47 - "Wizard Script Template"
Cohesion: 0.22
Nodes (18): ask(), ask_secret(), banner(), _clear(), _existing(), finish(), note(), open_url() (+10 more)

### Community 48 - "consumeRateLimit"
Cohesion: 0.08
Nodes (40): dynamic, POST(), runtime, dynamic, GET(), runtime, dynamic, POST() (+32 more)

### Community 49 - "TypeScript Configuration"
Cohesion: 0.10
Nodes (19): compilerOptions, allowImportingTsExtensions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib (+11 more)

### Community 50 - "PPTX Cleanup Script"
Cohesion: 0.18
Nodes (15): clean_unused_files(), get_referenced_files(), get_slides_in_sldidlst(), _referenced_by(), RefusedToClean, remove_orphaned_files(), remove_orphaned_rels_files(), remove_orphaned_slides() (+7 more)

### Community 52 - "Office Document Comment Handler"
Cohesion: 0.22
Nodes (12): add_comment(), _append_xml(), _encode_smart_quotes(), _ensure_comment_content_types(), _ensure_comment_relationships(), _find_para_id(), _generate_hex_id(), _get_next_rid() (+4 more)

### Community 53 - "Frame Composer Utilities"
Cohesion: 0.14
Nodes (5): create_blank_frame(), create_gradient_background(), draw_circle(), draw_star(), draw_text()

### Community 54 - "Provider Event Stream Consumers"
Cohesion: 0.29
Nodes (16): appendProviderOutput(), consumeAnthropicEventStream(), consumeChatCompletionEventStream(), consumeCohereEventStream(), consumeGeminiEventStream(), consumeLlamaEventStream(), consumeOpenAIEventStream(), consumePerplexityAgentEventStream() (+8 more)

### Community 55 - "Validation Image Generator"
Cohesion: 0.29
Nodes (8): build_slide_list(), convert_to_images(), create_grid(), create_grids(), create_hidden_placeholder(), get_slide_info(), _is_hidden(), main()

### Community 56 - "Chat Markdown Rendering"
Cohesion: 0.12
Nodes (13): react-dom@^19.3.1, react-markdown@10.1.0, remark-gfm@4.0.1, react-dom, react-markdown, remark-gfm, active, controls (+5 more)

### Community 57 - "Security & Office Parsing"
Cohesion: 0.20
Nodes (10): officeparser@8.6.0, officeparser, pdf-lib, id, jar, password, pool, request() (+2 more)

### Community 58 - "Plan Management API"
Cohesion: 0.19
Nodes (14): dynamic, jsonError(), PATCH(), runtime, dynamic, jsonError(), planData(), POST() (+6 more)

### Community 59 - "Guest Page UI"
Cohesion: 0.17
Nodes (9): dynamic, GuestPage(), AssistantMessage(), AssistantMessageProps, ChatMarkdown(), GuestWorkspace(), History, Model (+1 more)

### Community 60 - "Chat Workspace Attachment Handling"
Cohesion: 0.14
Nodes (13): readAttachmentFiles(), ChatWorkspace(), addFiles(), handleKeyDown(), handlePaste(), handleResume(), requestRecommendation(), send() (+5 more)

### Community 61 - "@prisma/adapter-pg"
Cohesion: 0.11
Nodes (16): @prisma/adapter-pg, db, db, tick(), timer, cache, db, fixtureId (+8 more)

### Community 62 - "PowerPoint Theme Helpers"
Cohesion: 0.29
Nodes (11): part_text(), find_shared_master_themes(), _is_inert(), live_shared_master_themes(), _masters(), _notes_master_share_is_inert(), _rels_path(), _resolve() (+3 more)

### Community 63 - "leaflet.js"
Cohesion: 0.09
Nodes (4): a(), Ci(), l(), x()

### Community 64 - "evaluation.py"
Cohesion: 0.15
Nodes (7): agent_loop(), evaluate_single_task(), extract_xml_content(), parse_env_vars(), parse_evaluation_file(), parse_headers(), run_evaluation()

### Community 65 - "package.json"
Cohesion: 0.08
Nodes (24): @aws-sdk/client-bedrock-runtime@^3.1163.0, bcryptjs@^3.0.3, class-variance-authority@^0.7.1, @headlessui/react@^2.2.10, @radix-ui/react-slot@^1.0.0, razorpay@^2.9.8, @tanstack/react-query@^5.28.0, description (+16 more)

### Community 66 - "index.ts"
Cohesion: 0.27
Nodes (10): getProviderApiKey(), hasProviderApiKey(), PROVIDER_CREDENTIAL_ENVIRONMENT_KEYS, TextProviderKey, canActivateVerifiedModel(), ProviderLifecycle, providerStatusAfterFailedVerification(), verificationConfigurationChanged() (+2 more)

### Community 67 - "track.js"
Cohesion: 0.19
Nodes (19): brandKey(), byId(), descriptions, endSharing(), inFlight, mapData(), money, nextLabels (+11 more)

### Community 68 - "Email Verification Page"
Cohesion: 0.13
Nodes (14): CompareWorkspace(), compare(), synthesizeConsensus(), formatModelName(), Model, Result, SavedComparison, FLAGSHIP_MODELS (+6 more)

### Community 69 - "Skill Packaging Script"
Cohesion: 0.21
Nodes (4): main(), package_skill(), should_exclude(), validate_skill()

### Community 70 - "PowerPoint Theme Helpers"
Cohesion: 0.29
Nodes (11): part_text(), find_shared_master_themes(), _is_inert(), live_shared_master_themes(), _masters(), _notes_master_share_is_inert(), _rels_path(), _resolve() (+3 more)

### Community 71 - "PowerPoint Theme Helpers"
Cohesion: 0.29
Nodes (11): part_text(), find_shared_master_themes(), _is_inert(), live_shared_master_themes(), _masters(), _notes_master_share_is_inert(), _rels_path(), _resolve() (+3 more)

### Community 72 - "Project Scripts"
Cohesion: 0.15
Nodes (13): scripts, build, db:deploy, db:generate, db:migrate, db:seed-trial, db:validate, dev (+5 more)

### Community 73 - "Auto Routing"
Cohesion: 0.17
Nodes (14): budgetSchema, dynamic, runtime, schema, AutoBudget, AutoCandidate, AutoHistoryMessage, AutoProfile (+6 more)

### Community 74 - "Bootstrap Page Handler"
Cohesion: 0.22
Nodes (11): bootstrapPage(), getNewestScreen(), handleRequest(), isAuthorized(), isFullDocument(), isRegularFileInsideContentDir(), parseCookies(), pathnameOf() (+3 more)

### Community 75 - "WebSocket Broadcast Server"
Cohesion: 0.22
Nodes (9): broadcast(), computeAcceptKey(), decodeFrame(), encodeFrame(), handleMessage(), handleUpgrade(), isAllowedWebSocketOrigin(), startServer() (+1 more)

### Community 76 - "Service Migration Context"
Cohesion: 0.20
Nodes (11): context, target, migrate, build, condition, web, build, depends_on (+3 more)

### Community 77 - "neighborhood.js"
Cohesion: 0.20
Nodes (18): brandKey(), drawPins(), feedback, getJSON(), loadArea(), markers, matchingBrand(), nearestPickup() (+10 more)

### Community 78 - "PowerPoint Chart Validation"
Cohesion: 0.36
Nodes (7): _canonical_ids(), _check_chart_axis_references(), _check_stacked_label_positions(), _declared_axes(), _ext_lst_spans(), _strip_ext_lst(), _undeclared_axes()

### Community 79 - "PowerPoint Chart Validation"
Cohesion: 0.36
Nodes (7): _canonical_ids(), _check_chart_axis_references(), _check_stacked_label_positions(), _declared_axes(), _ext_lst_spans(), _strip_ext_lst(), _undeclared_axes()

### Community 80 - "Root Layout Provider"
Cohesion: 0.27
Nodes (7): inter, metadata, RootLayout(), getInitialTheme(), Theme, ThemeContext, ThemeProvider()

### Community 81 - "Landing Page UI"
Cohesion: 0.27
Nodes (7): HomePage(), featureCards, LandingPage(), LogoMark(), navItems, plans, workflowSteps

### Community 82 - "PowerPoint Chart Validation"
Cohesion: 0.36
Nodes (7): _canonical_ids(), _check_chart_axis_references(), _check_stacked_label_positions(), _declared_axes(), _ext_lst_spans(), _strip_ext_lst(), _undeclared_axes()

### Community 83 - "WebSocket Helper"
Cohesion: 0.42
Nodes (7): connect(), nextReconnectDelay(), reloadAfterRecovery(), sessionKey(), setStatus(), showTombstone(), websocketUrl()

### Community 84 - "Browser Launcher"
Cohesion: 0.22
Nodes (8): browserLauncherForPlatform(), chmodOwnerOnly(), companionUrl(), generateToken(), initialToken(), maybeOpenBrowser(), onListen(), urlHostForHttp()

### Community 85 - "Docker Compose Config"
Cohesion: 0.22
Nodes (8): condition, db, depends_on, restart, services, migrate, volumes, postgres_data

### Community 86 - "api/chat/route.ts"
Cohesion: 0.13
Nodes (18): calculateProviderCost(), dynamic, encoder, jsonError(), POST(), runtime, settleUsage(), zodInput (+10 more)

### Community 87 - "Graph Rendering Script"
Cohesion: 0.39
Nodes (5): combineGraphs(), extractDotBlocks(), extractGraphBody(), main(), renderToSvg()

### Community 88 - "Docker Environment Config"
Cohesion: 0.25
Nodes (8): environment, image, restart, volumes, POSTGRES_DB, POSTGRES_PASSWORD, POSTGRES_USER, db

### Community 89 - "test-local-guest-http.mjs"
Cohesion: 0.29
Nodes (6): accounts, jar, login(), pool, request(), url

### Community 90 - "subscription-policy.test.mjs"
Cohesion: 0.50
Nodes (3): starterPlan, trialPlan, verifiedTarget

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

### Community 96 - "Reset Password Page"
Cohesion: 0.38
Nodes (4): dynamic, metadata, ResetPasswordPage(), ResetPasswordForm()

### Community 97 - "RedliningValidator"
Cohesion: 0.25
Nodes (3): RedliningValidator, group(), text_of()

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

### Community 122 - "Forgot Password Flow"
Cohesion: 0.47
Nodes (3): dynamic, ForgotPasswordPage(), RequestPasswordResetForm()

### Community 125 - "Brand Markup"
Cohesion: 0.40
Nodes (5): brandMarkup(), escapeHtmlText(), renderBranding(), waitingPage(), wrapInFrame()

### Community 127 - "Tailwind Config"
Cohesion: 0.40
Nodes (4): tailwindcss@3.3.2, tailwindcss@^3.3.2, tailwindcss, config

### Community 128 - "Theme Hook"
Cohesion: 0.50
Nodes (4): Theme, useTheme(), setThemeValue(), toggleTheme()

### Community 130 - "credential/route.ts"
Cohesion: 0.36
Nodes (8): authorize(), bodySchema, DELETE(), dynamic, jsonError(), providerNames, PUT(), runtime

### Community 132 - "test-database-integration.mjs"
Cohesion: 0.25
Nodes (3): parsed, pool, root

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

### Community 153 - "Prisma Config"
Cohesion: 0.50
Nodes (3): prisma@^7.10.1, commandArgs, prisma

### Community 155 - "getTextProvider"
Cohesion: 0.15
Nodes (5): AnthropicMessagesAdapter, CohereChatAdapter, getTextProvider(), MistralChatCompletionsAdapter, OllamaChatAdapter

### Community 156 - "test-local-registration-http.mjs"
Cohesion: 0.40
Nodes (5): jar, password, pool, post(), request()

### Community 157 - "courier-map.js"
Cohesion: 0.27
Nodes (14): animateRider(), checkTiles(), clearRetry(), createMap(), destroy(), drawRoute(), follow(), message() (+6 more)

### Community 159 - "discovery.py"
Cohesion: 0.22
Nodes (10): ease_in_elastic(), ease_out_elastic(), city(), distance(), lookup(), nearby(), osm_places(), remote() (+2 more)

### Community 163 - ".api"
Cohesion: 0.23
Nodes (3): Handler, RequestError, snapshot()

### Community 164 - "src_generated_prisma_client"
Cohesion: 0.15
Nodes (10): db, db, email, modelNames, recoverInterruptedComparisonResults(), buildConsensusSynthesisPrompt(), CONSENSUS_SYNTHESIS_SYSTEM_PROMPT, ConsensusSourceAnswer (+2 more)

### Community 165 - "google-oauth-policy.ts"
Cohesion: 0.50
Nodes (3): profile(), GoogleAccountProfile, mapVerifiedGoogleProfile()

### Community 181 - "server.py"
Cohesion: 0.24
Nodes (7): connect(), initialize(), main(), now(), order_payload(), receipt(), text_field()

### Community 182 - "test-pause-stream-integration.mjs"
Cohesion: 0.15
Nodes (9): cache, captured, chat, db, encoder, nativeRequire, pause, root (+1 more)

### Community 183 - "auth-session-policy.test.mjs"
Cohesion: 0.50
Nodes (3): PersistedSessionUser, shouldInvalidateAuthToken(), verifiedActive

### Community 184 - "F"
Cohesion: 0.24
Nodes (11): F(), G(), h(), j(), k(), ke(), me(), Oe() (+3 more)

### Community 185 - "guest/compare/route.ts"
Cohesion: 0.12
Nodes (25): dynamic, json(), POST(), ReservedModel, runtime, guestComparisonInputSchema, prepareGuestComparison(), stableGuestRequestId() (+17 more)

### Community 186 - "e"
Cohesion: 0.27
Nodes (10): c(), e(), hi(), m(), q(), Qe(), ve(), xe() (+2 more)

### Community 187 - "checkout-button.tsx"
Cohesion: 0.20
Nodes (6): CheckoutButton(), RazorpayHandlerResponse, RazorpayOptions, RazorpayOrder, StripeCheckoutResponse, Window

### Community 188 - "p"
Cohesion: 0.22
Nodes (9): Ae(), be(), De(), ei(), Ie(), ii(), p(), pe() (+1 more)

### Community 189 - "route-editor.js"
Cohesion: 0.33
Nodes (6): addPin(), feedback, fillRoutePins(), pins, routeEditor, saveRoad

### Community 190 - "Jt"
Cohesion: 0.29
Nodes (7): Jt(), Le(), O(), Qt(), Re(), $t(), te()

### Community 191 - "verify-email/page.tsx"
Cohesion: 0.38
Nodes (4): dynamic, metadata, VerifyEmailPage(), VerifyEmailForm()

### Community 192 - "get_easing"
Cohesion: 0.33
Nodes (3): get_easing(), interpolate(), linear()

### Community 193 - "d"
Cohesion: 0.33
Nodes (6): at(), d(), ht(), Li(), v(), W()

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

## Knowledge Gaps
- **1 isolated node(s):** `RFC-6455`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1117 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **41 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `next` to `confirm-account-deletion/route.ts`, `credential/route.ts`, `getCurrentUser`, `getPrisma`, `dependencies`, `api/compare/route.ts`, `App Sidebar UI Components`, `Admin Pages and Plans`, `readBoundedJsonRequest`, `requiresTrainingConsent`, `Chat Attachment UI`, `User Management API`, `bounded-json-request.ts`, `next-auth`, `Local Inbox & Registration`, `consumeRateLimit`, `test-pause-stream-integration.mjs`, `guest/compare/route.ts`, `Plan Management API`, `Guest Page UI`, `verify-email/page.tsx`, `package.json`, `index.ts`, `Email Verification Page`, `Auto Routing`, `Root Layout Provider`, `Landing Page UI`, `api/chat/route.ts`, `Reset Password Page`, `stripe/webhook/route.ts`, `Forgot Password Flow`?**
  _High betweenness centrality (0.033) - this node is a cross-community bridge._
- **What connects `RFC-6455` to the rest of the system?**
  _1 weakly-connected nodes found - possible missing edges._
- **Should `confirm-account-deletion/route.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.08859357696567 - nodes in this community are weakly interconnected._
- **Why does `signal()` connect `store.js` to `@prisma/adapter-pg`?**
  _High betweenness centrality (0.018) - this node is a cross-community bridge._
- **Should `ref_node_assert` be split into smaller, more focused modules?**
  _Cohesion score 0.06018518518518518 - nodes in this community are weakly interconnected._
- **Why does `server-only` connect `Provider Adapter Implementations` to `getCurrentUser`, `getPrisma`, `dependencies`, `api/compare/route.ts`, `readBoundedJsonRequest`, `Guest Conversion Tests`, `requiresTrainingConsent`, `Bedrock Adapter`, `src_generated_prisma_client`, `bounded-json-request.ts`, `Chat Context Utilities`, `Attachment Processing`, `Local Inbox & Registration`, `consumeRateLimit`, `guest/compare/route.ts`, `@prisma/adapter-pg`, `package.json`, `index.ts`, `stripe/webhook/route.ts`?**
  _High betweenness centrality (0.014) - this node is a cross-community bridge._
- **Should `Diff and Canonicalization Tools` be split into smaller, more focused modules?**
  _Cohesion score 0.0547945205479452 - nodes in this community are weakly interconnected._