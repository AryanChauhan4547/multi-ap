# Graph Report - multi ap  (2026-11-22)

## Corpus Check
- 510 files · ~694,609 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 197 file(s) not represented in the graph (top: .xsd 117, .ttf 54, .css 7)

## Summary
- 3298 nodes · 8076 edges · 220 communities (178 shown, 42 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 115 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `0a71a5eb`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- getPrisma
- ref_node_assert
- prefix_diff.py
- MCP Connection Management
- PowerPoint Schema Errors
- DOCX Validation
- PPTX Validation
- isOwnerAccount
- Database and Crypto Setup
- Report Generation Scripts
- DOCX Change Acceptance
- test-guest-reservation-concurrency.mjs
- getPrisma
- package.json
- Conversation Block Probe
- Easing Functions
- build
- api/compare/route.ts
- Button
- next
- Guest Stream Integration
- extract_form_field_info.py
- Environment Config Variables
- test-continuation-database.mjs
- Provider Adapter Implementations
- store.js
- Review Generation Script
- Guest Conversion Tests
- rate-limit-contract.test.mjs
- Server Core Utilities
- list-models.ts
- Office File Merging
- Test Harness Runner
- getCurrentUser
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
- verify-model.ts
- TypeScript Configuration
- PPTX Cleanup Script
- GIF Builder
- Office Document Comment Handler
- Frame Composer Utilities
- Provider Event Stream Consumers
- Validation Image Generator
- Chat Markdown Rendering
- test-local-chat-http.mjs
- Plan Management API
- Guest Page UI
- Chat Workspace Attachment Handling
- src_generated_prisma_client_prismaclient
- PowerPoint Theme Helpers
- leaflet.js
- anthropics-skills-docx/scripts/office/validate.py
- evaluation.py
- image-providers.ts
- track.js
- Email Verification Page
- package.json
- PowerPoint Theme Helpers
- PowerPoint Theme Helpers
- Project Scripts
- Auto Routing
- Bootstrap Page Handler
- WebSocket Broadcast Server
- Service Migration Context
- prisma.ts
- PowerPoint Chart Validation
- PowerPoint Chart Validation
- Root Layout Provider
- Landing Page UI
- PowerPoint Chart Validation
- WebSocket Helper
- Browser Launcher
- Docker Compose Config
- json
- Graph Rendering Script
- Docker Environment Config
- test-local-guest-http.mjs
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
- react
- neighborhood.js
- Brand Markup
- Tailwind Config
- chat-workspace.tsx
- Alibaba Adapter
- UsageDashboard.tsx
- DeepSeek Adapter
- ImageStudioClient.tsx
- OpenRouter Adapter
- recommend/route.ts
- diff_conversation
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
- RedliningValidator
- discovery.py
- courier-map.js
- ResearchWorkspace.tsx
- auth-session-policy.test.mjs
- Start Server Script
- next
- .api
- RedliningValidator
- auth-options.ts
- Bundle Artifact Script
- Init Artifact Script
- Block Dangerous Git
- Find Polluter Script
- Design Tokens
- api/chat/route.ts
- project-switcher.tsx
- server.py
- flagship-models.ts
- F
- guest/compare/route.ts
- e
- test-pause-stream-integration.mjs
- p
- route-editor.js
- Jt
- verify-email/page.tsx
- canon_blocks
- d
- LlamaAdapter
- AdminUserManager
- [...nextauth]/route.ts
- discovery-ui.js
- i
- bi
- oi
- addChandigarhStreets
- admin-plan-manager.tsx
- test-database-integration.mjs
- MistralChatCompletionsAdapter
- knowledge/route.ts
- OllamaChatAdapter
- sign-in-form.tsx
- get_easing
- test-local-registration-http.mjs
- cancel/route.ts
- compaction_start
- FreeLLMAPIAdapter
- _item_count

## God Nodes (most connected - your core abstractions)
1. `getPrisma()` - 135 edges
2. `getCurrentUser()` - 110 edges
3. `consumeRateLimit()` - 94 edges
4. `next` - 89 edges
5. `isTrustedSameOrigin()` - 86 edges
6. `readBoundedJsonRequest()` - 83 edges
7. `isOwnerAccount()` - 76 edges
8. `server-only` - 54 edges
9. `consumeProviderEventStream()` - 53 edges
10. `hasPlatformAccess()` - 43 edges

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

## Communities (220 total, 42 thin omitted)

### Community 0 - "getPrisma"
Cohesion: 0.06
Nodes (58): dynamic, PATCH(), runtime, checkoutInput, dynamic, error(), POST(), runtime (+50 more)

### Community 1 - "ref_node_assert"
Cohesion: 0.06
Nodes (21): typescript, root, standalone, guestGenerationInputSchema, repositoryRoot, repositoryRoot, verified, repositoryRoot (+13 more)

### Community 2 - "prefix_diff.py"
Cohesion: 0.10
Nodes (24): attribute(), _block_diffs(), block_type(), canon_messages(), _carries_tool_changes(), _classify_in_place(), _classify_runs(), diff_compaction_request() (+16 more)

### Community 3 - "MCP Connection Management"
Cohesion: 0.08
Nodes (5): create_connection(), MCPConnection, MCPConnectionHTTP, MCPConnectionSSE, MCPConnectionStdio

### Community 4 - "PowerPoint Schema Errors"
Cohesion: 0.05
Nodes (9): fatal_slide_errors(), is_schema_verdict(), BaseSchemaValidator, _load_schema(), DOCXSchemaValidator, PPTXSchemaValidator, RedliningValidator, group() (+1 more)

### Community 5 - "DOCX Validation"
Cohesion: 0.07
Nodes (6): fatal_slide_errors(), is_schema_verdict(), BaseSchemaValidator, _load_schema(), DOCXSchemaValidator, PPTXSchemaValidator

### Community 6 - "PPTX Validation"
Cohesion: 0.07
Nodes (6): fatal_slide_errors(), is_schema_verdict(), BaseSchemaValidator, _load_schema(), DOCXSchemaValidator, PPTXSchemaValidator

### Community 7 - "isOwnerAccount"
Cohesion: 0.09
Nodes (34): dynamic, jsonError(), POST(), runtime, schema, dynamic, POST(), runtime (+26 more)

### Community 8 - "Database and Crypto Setup"
Cohesion: 0.05
Nodes (37): pg, ownerEmail, pool, pool, cache, connection, { consumeProviderEventStream }, db (+29 more)

### Community 9 - "Report Generation Scripts"
Cohesion: 0.08
Nodes (15): generate_html(), main(), _call_claude(), improve_description(), main(), find_project_root(), main(), run_eval() (+7 more)

### Community 10 - "DOCX Change Acceptance"
Cohesion: 0.10
Nodes (21): accept_changes(), _setup_libreoffice_macro(), _ensure_shim(), get_soffice_env(), _needs_shim(), run_soffice(), _ensure_shim(), get_soffice_env() (+13 more)

### Community 11 - "test-guest-reservation-concurrency.mjs"
Cohesion: 0.33
Nodes (4): db, fixture, secret, sessionIds

### Community 12 - "getPrisma"
Cohesion: 0.15
Nodes (20): dynamic, GET(), json(), PUT(), runtime, POST(), settleUsage(), dynamic (+12 more)

### Community 13 - "package.json"
Cohesion: 0.07
Nodes (27): dependencies, @auth/prisma-adapter@^2.11.3, @aws-sdk/client-bedrock@^3.1163.0, class-variance-authority@^0.7.1, framer-motion@^14.10.1, @headlessui/react@^2.2.10, next@^16.4.5, pg@^8.23.1 (+19 more)

### Community 14 - "Conversation Block Probe"
Cohesion: 0.08
Nodes (22): block_key(), count_thinking(), digests(), estimate_input_tokens(), is_conversation_check_400(), iter_lines(), load_capture(), main() (+14 more)

### Community 15 - "Easing Functions"
Cohesion: 0.08
Nodes (14): apply_squash_stretch(), calculate_arc_motion(), ease_back_in(), ease_back_in_out(), ease_back_out(), ease_in_bounce(), ease_in_cubic(), ease_in_out_bounce() (+6 more)

### Community 16 - "build"
Cohesion: 0.06
Nodes (35): name, needs, runs-on, steps, timeout-minutes, env, NODE_ENV, POSTGRES_DB (+27 more)

### Community 17 - "api/compare/route.ts"
Cohesion: 0.09
Nodes (38): dynamic, encoder, jsonError(), POST(), runtime, schema, dynamic, encoder (+30 more)

### Community 18 - "Button"
Cohesion: 0.15
Nodes (18): AppSidebar(), navigation, SidebarProps, ChatHeader(), ChatHeaderProps, Conversation, ConversationLibrary(), Button (+10 more)

### Community 19 - "next"
Cohesion: 0.11
Nodes (19): next, AdminPage(), dynamic, providers, stringArray(), authorize(), bodySchema, DELETE() (+11 more)

### Community 21 - "Guest Stream Integration"
Cohesion: 0.10
Nodes (15): cache, { createGuestSession }, db, { expireGuestHistory }, nativeRequire, { readGuestHistory }, rollback, root (+7 more)

### Community 22 - "extract_form_field_info.py"
Cohesion: 0.22
Nodes (7): get_field_info(), get_full_annotation_field_id(), make_field_dict(), write_field_info(), fill_pdf_fields(), monkeypatch_pydpf_method(), validation_error_for_field_value()

### Community 23 - "Environment Config Variables"
Cohesion: 0.06
Nodes (32): ANTHROPIC_API_KEY, AUTH_SECRET, AUTH_TRUST_HOST, AWS_ACCESS_KEY_ID, AWS_DEFAULT_REGION, AWS_REGION, AWS_SECRET_ACCESS_KEY, AWS_SESSION_TOKEN (+24 more)

### Community 24 - "test-continuation-database.mjs"
Cohesion: 0.29
Nodes (5): cache, db, fixtureId, {reserveChatRequest,ConversationNotFoundError,ConversationBusyError,DuplicateRequestError,EntitlementError}, root

### Community 25 - "Provider Adapter Implementations"
Cohesion: 0.10
Nodes (17): server-only, AnthropicMessagesAdapter, readProviderJson(), CohereChatAdapter, getProviderErrorCode(), isRecord(), FREELLMAPI_BASE_URL, GeminiGenerateContentAdapter (+9 more)

### Community 26 - "store.js"
Cohesion: 0.07
Nodes (53): bill(), brands, byId(), cart, cheapest(), coupon, discount(), esc() (+45 more)

### Community 27 - "Review Generation Script"
Cohesion: 0.12
Nodes (10): build_run(), embed_file(), find_runs(), _find_runs_recursive(), generate_html(), get_mime_type(), _kill_port(), load_previous_iteration() (+2 more)

### Community 28 - "Guest Conversion Tests"
Cohesion: 0.12
Nodes (24): cache, { convertGuestHistory }, db, fixturePrefix, nativeRequire, newSession(), root, sessionIds (+16 more)

### Community 30 - "Server Core Utilities"
Cohesion: 0.08
Nodes (24): clients, CONTENT_DIR, crypto, debounceTimers, frameTemplate, fs, helperScript, http (+16 more)

### Community 31 - "list-models.ts"
Cohesion: 0.14
Nodes (18): getDashScopeBaseUrl(), BedrockConverseAdapter, encoder, getBedrockRegion(), listBedrockModels(), mapBedrockModels(), asRecord(), catalogueText() (+10 more)

### Community 32 - "Office File Merging"
Cohesion: 0.19
Nodes (7): opc_target(), rels_source_part(), rendered_text(), rezip(), safe_extract(), rezip(), safe_extract()

### Community 33 - "Test Harness Runner"
Cohesion: 0.19
Nodes (25): appendFileNoFollow(), assertInFlow(), checkHarness(), eprint(), gradeCase(), isSymlink(), lexists(), loadCases() (+17 more)

### Community 34 - "getCurrentUser"
Cohesion: 0.10
Nodes (31): POST(), POST(), dynamic, GET(), runtime, dynamic, GET(), jsonError() (+23 more)

### Community 35 - "Run Merging Utility"
Cohesion: 0.17
Nodes (23): _can_merge(), _consolidate_text(), _consolidate_text_elements(), _element_text(), _find_elements(), traverse(), _find_runs(), _first_child_run() (+15 more)

### Community 36 - "Chat Attachment UI"
Cohesion: 0.27
Nodes (8): AttachmentButtons(), AttachmentCards(), DisplayAttachment, ChatComposer(), ChatComposerProps, ChatGenerationControls(), UserMessage(), UserMessageProps

### Community 37 - "Report Build Lite"
Cohesion: 0.19
Nodes (23): assertContained(), build(), coerceScores(), countErrors(), CSS, discoverVariants(), eprint(), esc() (+15 more)

### Community 38 - "ESLint and Build Config"
Cohesion: 0.09
Nodes (23): autoprefixer@10.4.14, postcss@8.4.24, devDependencies, autoprefixer@^10.4.14, eslint@^9.39.5, eslint-config-next@^16.4.5, pdf-lib@1.17.1, postcss@^8.4.24 (+15 more)

### Community 39 - "User Management API"
Cohesion: 0.13
Nodes (19): dynamic, GET(), jsonError(), requireOwner(), runtime, dynamic, jsonError(), PATCH() (+11 more)

### Community 40 - "bounded-json-request.ts"
Cohesion: 0.31
Nodes (7): dynamic, json(), POST(), RazorpayEvent, runtime, razorpayStatus(), verifyRazorpaySignature()

### Community 41 - "Chat Context Utilities"
Cohesion: 0.19
Nodes (18): AccessPrincipal, attachmentImages(), imageTokenReserve(), supportsChatImages(), estimateMessageTokens(), fitChatContext(), FittedChatContext, ProviderChatMessage (+10 more)

### Community 42 - "next-auth"
Cohesion: 0.18
Nodes (7): next-auth@^5.0.0-beta.32, next-auth, AccountDeletionForm(), JWT, next-auth, next-auth/jwt, Session

### Community 43 - "Attachment Processing"
Cohesion: 0.21
Nodes (18): sharp, dynamic, runtime, ChatAttachment, DOCUMENT_EXTENSIONS, IMAGE_MIME_TYPES, IMAGE_TOKEN_RESERVE, MAX_ATTACHMENT_BYTES (+10 more)

### Community 44 - "Local Inbox & Registration"
Cohesion: 0.11
Nodes (22): dynamic, ForgotPasswordPage(), dynamic, LocalInboxPage(), metadata, dynamic, RegisterPage(), dynamic (+14 more)

### Community 45 - "Graphics Generator Template"
Cohesion: 0.11
Nodes (5): Entity, initializeSeed(), params, regenerate(), setup()

### Community 46 - "Slide Adding Script"
Cohesion: 0.31
Nodes (16): add_slide(), add_slide_to_package(), _add_to_content_types(), _add_to_presentation_rels(), create_slide_from_layout(), _die(), duplicate_slide(), _find_slide_relationship() (+8 more)

### Community 47 - "Wizard Script Template"
Cohesion: 0.22
Nodes (18): ask(), ask_secret(), banner(), _clear(), _existing(), finish(), note(), open_url() (+10 more)

### Community 48 - "verify-model.ts"
Cohesion: 0.15
Nodes (18): dynamic, POST(), runtime, dynamic, POST(), runtime, getProviderApiKey(), hasProviderApiKey() (+10 more)

### Community 49 - "TypeScript Configuration"
Cohesion: 0.10
Nodes (19): compilerOptions, allowImportingTsExtensions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib (+11 more)

### Community 50 - "PPTX Cleanup Script"
Cohesion: 0.25
Nodes (13): clean_unused_files(), get_referenced_files(), get_slides_in_sldidlst(), _referenced_by(), RefusedToClean, remove_orphaned_files(), remove_orphaned_rels_files(), remove_orphaned_slides() (+5 more)

### Community 52 - "Office Document Comment Handler"
Cohesion: 0.11
Nodes (18): add_comment(), _append_xml(), _encode_smart_quotes(), _ensure_comment_content_types(), _ensure_comment_relationships(), _find_para_id(), _generate_hex_id(), _get_next_rid() (+10 more)

### Community 53 - "Frame Composer Utilities"
Cohesion: 0.14
Nodes (5): create_blank_frame(), create_gradient_background(), draw_circle(), draw_star(), draw_text()

### Community 54 - "Provider Event Stream Consumers"
Cohesion: 0.31
Nodes (17): normalizeProviderUsdCost(), appendProviderOutput(), consumeAnthropicEventStream(), consumeChatCompletionEventStream(), consumeCohereEventStream(), consumeGeminiEventStream(), consumeOpenAIEventStream(), consumePerplexityAgentEventStream() (+9 more)

### Community 55 - "Validation Image Generator"
Cohesion: 0.29
Nodes (8): build_slide_list(), convert_to_images(), create_grid(), create_grids(), create_hidden_placeholder(), get_slide_info(), _is_hidden(), main()

### Community 56 - "Chat Markdown Rendering"
Cohesion: 0.12
Nodes (13): react-dom@^19.3.1, react-markdown@10.1.0, remark-gfm@4.0.1, react-dom, react-markdown, remark-gfm, active, controls (+5 more)

### Community 57 - "test-local-chat-http.mjs"
Cohesion: 0.17
Nodes (12): bcryptjs@^3.0.3, officeparser@8.6.0, bcryptjs, officeparser, pdf-lib, id, jar, password (+4 more)

### Community 58 - "Plan Management API"
Cohesion: 0.17
Nodes (15): zod, dynamic, jsonError(), PATCH(), runtime, dynamic, jsonError(), planData() (+7 more)

### Community 59 - "Guest Page UI"
Cohesion: 0.17
Nodes (9): dynamic, GuestPage(), AssistantMessage(), AssistantMessageProps, ChatMarkdown(), GuestWorkspace(), History, Model (+1 more)

### Community 60 - "Chat Workspace Attachment Handling"
Cohesion: 0.20
Nodes (10): readAttachmentFiles(), ChatWorkspace(), addFiles(), handleKeyDown(), handlePaste(), handleResume(), requestRecommendation(), send() (+2 more)

### Community 61 - "src_generated_prisma_client_prismaclient"
Cohesion: 0.07
Nodes (25): @prisma/adapter-pg, db, db, tick(), timer, db, email, modelNames (+17 more)

### Community 62 - "PowerPoint Theme Helpers"
Cohesion: 0.29
Nodes (11): part_text(), find_shared_master_themes(), _is_inert(), live_shared_master_themes(), _masters(), _notes_master_share_is_inert(), _rels_path(), _resolve() (+3 more)

### Community 63 - "leaflet.js"
Cohesion: 0.09
Nodes (4): a(), Ci(), l(), x()

### Community 64 - "anthropics-skills-docx/scripts/office/validate.py"
Cohesion: 0.06
Nodes (15): main(), _merge_or_die(), _fail(), _has_tracked_changes(), main(), _fail(), _has_tracked_changes(), main() (+7 more)

### Community 65 - "evaluation.py"
Cohesion: 0.15
Nodes (8): agent_loop(), evaluate_single_task(), extract_xml_content(), main(), parse_env_vars(), parse_evaluation_file(), parse_headers(), run_evaluation()

### Community 66 - "image-providers.ts"
Cohesion: 0.16
Nodes (11): getImageProvider(), ImageGenerationInput, ImageGenerationResult, ImageProviderAdapter, VideoGenerationInput, VideoGenerationResult, AzureImageAdapter, BedrockImageAdapter (+3 more)

### Community 67 - "track.js"
Cohesion: 0.19
Nodes (19): brandKey(), byId(), descriptions, endSharing(), inFlight, mapData(), money, nextLabels (+11 more)

### Community 69 - "package.json"
Cohesion: 0.10
Nodes (19): @aws-sdk/client-bedrock-runtime@^3.1163.0, clsx@^2.1.0, @radix-ui/react-slot@^1.0.0, react-hook-form@^7.45.2, @tanstack/query-core@^5.28.0, description, engines, node (+11 more)

### Community 70 - "PowerPoint Theme Helpers"
Cohesion: 0.29
Nodes (11): part_text(), find_shared_master_themes(), _is_inert(), live_shared_master_themes(), _masters(), _notes_master_share_is_inert(), _rels_path(), _resolve() (+3 more)

### Community 71 - "PowerPoint Theme Helpers"
Cohesion: 0.18
Nodes (15): opc_target(), part_text(), rels_source_part(), rezip(), safe_extract(), find_shared_master_themes(), _is_inert(), live_shared_master_themes() (+7 more)

### Community 72 - "Project Scripts"
Cohesion: 0.15
Nodes (13): scripts, build, db:deploy, db:generate, db:migrate, db:seed-trial, db:validate, dev (+5 more)

### Community 73 - "Auto Routing"
Cohesion: 0.23
Nodes (10): AutoBudget, AutoCandidate, AutoHistoryMessage, AutoProfile, AutoTask, classifyAutoTask(), hasRecordFlag(), modelSignals() (+2 more)

### Community 74 - "Bootstrap Page Handler"
Cohesion: 0.22
Nodes (11): bootstrapPage(), getNewestScreen(), handleRequest(), isAuthorized(), isFullDocument(), isRegularFileInsideContentDir(), parseCookies(), pathnameOf() (+3 more)

### Community 75 - "WebSocket Broadcast Server"
Cohesion: 0.22
Nodes (9): broadcast(), computeAcceptKey(), decodeFrame(), encodeFrame(), handleMessage(), handleUpgrade(), isAllowedWebSocketOrigin(), startServer() (+1 more)

### Community 76 - "Service Migration Context"
Cohesion: 0.20
Nodes (11): context, target, migrate, build, condition, web, build, depends_on (+3 more)

### Community 77 - "prisma.ts"
Cohesion: 0.11
Nodes (20): dynamic, json(), POST(), runtime, dynamic, generateSchema, jsonError(), POST() (+12 more)

### Community 78 - "PowerPoint Chart Validation"
Cohesion: 0.31
Nodes (8): _canonical_ids(), _check_chart_axis_references(), _check_stacked_label_positions(), _declared_axes(), _ext_lst_spans(), find_chart_problems(), _strip_ext_lst(), _undeclared_axes()

### Community 79 - "PowerPoint Chart Validation"
Cohesion: 0.31
Nodes (8): _canonical_ids(), _check_chart_axis_references(), _check_stacked_label_positions(), _declared_axes(), _ext_lst_spans(), find_chart_problems(), _strip_ext_lst(), _undeclared_axes()

### Community 80 - "Root Layout Provider"
Cohesion: 0.23
Nodes (8): inter, metadata, RootLayout(), getInitialTheme(), Theme, ThemeContext, ThemeProvider(), useTheme()

### Community 81 - "Landing Page UI"
Cohesion: 0.27
Nodes (7): HomePage(), featureCards, LandingPage(), LogoMark(), navItems, plans, workflowSteps

### Community 82 - "PowerPoint Chart Validation"
Cohesion: 0.31
Nodes (8): _canonical_ids(), _check_chart_axis_references(), _check_stacked_label_positions(), _declared_axes(), _ext_lst_spans(), find_chart_problems(), _strip_ext_lst(), _undeclared_axes()

### Community 83 - "WebSocket Helper"
Cohesion: 0.42
Nodes (7): connect(), nextReconnectDelay(), reloadAfterRecovery(), sessionKey(), setStatus(), showTombstone(), websocketUrl()

### Community 84 - "Browser Launcher"
Cohesion: 0.22
Nodes (8): browserLauncherForPlatform(), chmodOwnerOnly(), companionUrl(), generateToken(), initialToken(), maybeOpenBrowser(), onListen(), urlHostForHttp()

### Community 85 - "Docker Compose Config"
Cohesion: 0.22
Nodes (8): condition, db, depends_on, restart, services, migrate, volumes, postgres_data

### Community 86 - "json"
Cohesion: 0.12
Nodes (11): post(), post_with_retries(), stream_error(), get_bounding_box_messages(), RectAndField, create_validation_image(), extract_form_structure(), main() (+3 more)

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
Cohesion: 0.25
Nodes (6): AssignablePlan, ManualSubscriptionInput, SubscriptionTarget, starterPlan, trialPlan, verifiedTarget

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
Cohesion: 0.09
Nodes (31): dynamic, genericResponse(), POST(), registrationSchema, runtime, dynamic, genericResponse(), POST() (+23 more)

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

### Community 122 - "react"
Cohesion: 0.14
Nodes (14): @heroicons/react@^2.0.18, @heroicons/react, react, WorkspaceLayout(), Model, Result, SavedComparison, DocumentAnalyzer() (+6 more)

### Community 123 - "neighborhood.js"
Cohesion: 0.20
Nodes (18): brandKey(), drawPins(), feedback, getJSON(), loadArea(), markers, matchingBrand(), nearestPickup() (+10 more)

### Community 125 - "Brand Markup"
Cohesion: 0.40
Nodes (5): brandMarkup(), escapeHtmlText(), renderBranding(), waitingPage(), wrapInFrame()

### Community 127 - "Tailwind Config"
Cohesion: 0.40
Nodes (4): tailwindcss@3.3.2, tailwindcss@^3.3.2, tailwindcss, config

### Community 128 - "chat-workspace.tsx"
Cohesion: 0.16
Nodes (15): Message, Model, Recommendation, RoutingProfile, Model, ModelSelector(), ModelSelectorProps, RoutingProfile (+7 more)

### Community 130 - "UsageDashboard.tsx"
Cohesion: 0.23
Nodes (16): UsagePage(), formatCurrency(), formatDate(), formatNumber(), HistoryResponse, HistoryTable(), ModelBreakdownTable(), ProgressBar() (+8 more)

### Community 132 - "ImageStudioClient.tsx"
Cohesion: 0.13
Nodes (14): ImageStudioClient(), ImageStudioClientProps, GeneratedImage, GeneratedVideo, GenerationMode, ImageStudio(), MediaStudioState, Model (+6 more)

### Community 134 - "recommend/route.ts"
Cohesion: 0.09
Nodes (28): dynamic, GET(), runtime, analyzeSchema, dynamic, runtime, budgetSchema, dynamic (+20 more)

### Community 135 - "diff_conversation"
Cohesion: 0.15
Nodes (9): diff_conversation(), header_line(), is_compaction_request(), load_requests(), main(), _model_key(), print_pair(), run_diff() (+1 more)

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

### Community 155 - "RedliningValidator"
Cohesion: 0.25
Nodes (3): RedliningValidator, group(), text_of()

### Community 156 - "discovery.py"
Cohesion: 0.22
Nodes (10): ease_in_elastic(), ease_out_elastic(), city(), distance(), lookup(), nearby(), osm_places(), remote() (+2 more)

### Community 157 - "courier-map.js"
Cohesion: 0.27
Nodes (14): animateRider(), checkTiles(), clearRetry(), createMap(), destroy(), drawRoute(), follow(), message() (+6 more)

### Community 158 - "ResearchWorkspace.tsx"
Cohesion: 0.38
Nodes (5): ResearchPage(), DEPTH_OPTIONS, ResearchFinding, ResearchState, ResearchWorkspace()

### Community 159 - "auth-session-policy.test.mjs"
Cohesion: 0.50
Nodes (3): PersistedSessionUser, shouldInvalidateAuthToken(), verifiedActive

### Community 163 - ".api"
Cohesion: 0.23
Nodes (3): Handler, RequestError, snapshot()

### Community 164 - "RedliningValidator"
Cohesion: 0.25
Nodes (3): RedliningValidator, group(), text_of()

### Community 165 - "auth-options.ts"
Cohesion: 0.17
Nodes (11): authenticationAdapter, credentialsSchema, LoginRateLimited, prismaAdapter, profile(), providers, GoogleAccountProfile, mapVerifiedGoogleProfile() (+3 more)

### Community 180 - "api/chat/route.ts"
Cohesion: 0.17
Nodes (11): calculateProviderCost(), dynamic, encoder, jsonError(), runtime, zodInput, MAX_CHAT_REQUEST_BYTES, PAUSED_ERROR (+3 more)

### Community 181 - "project-switcher.tsx"
Cohesion: 0.15
Nodes (5): getColorDot(), Project, PROJECT_COLORS, ProjectSwitcher(), ProjectSwitcherProps

### Community 182 - "server.py"
Cohesion: 0.24
Nodes (7): connect(), initialize(), main(), now(), order_payload(), receipt(), text_field()

### Community 183 - "flagship-models.ts"
Cohesion: 0.27
Nodes (6): db, ProviderVerificationForm(), loadModels(), submit(), MODEL_LINEUP, providerErrorMessage()

### Community 184 - "F"
Cohesion: 0.24
Nodes (11): F(), G(), h(), j(), k(), ke(), me(), Oe() (+3 more)

### Community 185 - "guest/compare/route.ts"
Cohesion: 0.13
Nodes (23): dynamic, json(), POST(), runtime, isAllowedChatModel(), requiresTrainingConsent(), validateGuestActivation(), guestComparisonInputSchema (+15 more)

### Community 186 - "e"
Cohesion: 0.27
Nodes (10): c(), e(), hi(), m(), q(), Qe(), ve(), xe() (+2 more)

### Community 187 - "test-pause-stream-integration.mjs"
Cohesion: 0.15
Nodes (9): cache, captured, chat, db, encoder, nativeRequire, pause, root (+1 more)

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

### Community 192 - "canon_blocks"
Cohesion: 0.20
Nodes (8): canon_blocks(), canon_system(), canon_tool_entry(), canon_tools(), walk(), clean(), _text_block(), _toolset_key()

### Community 193 - "d"
Cohesion: 0.33
Nodes (6): at(), d(), ht(), Li(), v(), W()

### Community 195 - "AdminUserManager"
Cohesion: 0.26
Nodes (11): AdminUserManager(), grantFor(), grantSubscription(), loadUsers(), search(), updateGrant(), updateUser(), defaultGrant() (+3 more)

### Community 196 - "[...nextauth]/route.ts"
Cohesion: 0.24
Nodes (8): dynamic, GET, POST(), runtime, handlers, authOptions, signOut, readBoundedRequestBody()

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

### Community 202 - "admin-plan-manager.tsx"
Cohesion: 0.27
Nodes (7): AdminPlanManager(), ModelOption, newPlan(), nullableInteger(), Plan, PlanEditor(), save()

### Community 204 - "test-database-integration.mjs"
Cohesion: 0.25
Nodes (3): parsed, pool, root

### Community 206 - "knowledge/route.ts"
Cohesion: 0.43
Nodes (7): createKnowledgeBaseSchema, dynamic, GET(), jsonError(), POST(), requireAuth(), runtime

### Community 208 - "sign-in-form.tsx"
Cohesion: 0.43
Nodes (6): dynamic, SignInPage(), SignInForm(), signInWithGoogle(), submit(), signIn

### Community 209 - "get_easing"
Cohesion: 0.33
Nodes (3): get_easing(), interpolate(), linear()

### Community 210 - "test-local-registration-http.mjs"
Cohesion: 0.40
Nodes (5): jar, password, pool, post(), request()

### Community 211 - "cancel/route.ts"
Cohesion: 0.50
Nodes (4): dynamic, error(), POST(), runtime

## Knowledge Gaps
- **1 isolated node(s):** `RFC-6455`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1191 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **42 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `next` to `getPrisma`, `chat-workspace.tsx`, `UsageDashboard.tsx`, `ImageStudioClient.tsx`, `recommend/route.ts`, `isOwnerAccount`, `getPrisma`, `package.json`, `api/compare/route.ts`, `Button`, `getCurrentUser`, `User Management API`, `bounded-json-request.ts`, `Local Inbox & Registration`, `verify-model.ts`, `api/chat/route.ts`, `guest/compare/route.ts`, `Plan Management API`, `test-pause-stream-integration.mjs`, `Guest Page UI`, `verify-email/page.tsx`, `[...nextauth]/route.ts`, `package.json`, `admin-plan-manager.tsx`, `prisma.ts`, `knowledge/route.ts`, `sign-in-form.tsx`, `Root Layout Provider`, `Landing Page UI`, `cancel/route.ts`, `http-security.ts`, `experts/route.ts`, `stripe/webhook/route.ts`, `react`?**
  _High betweenness centrality (0.038) - this node is a cross-community bridge._
- **What connects `RFC-6455` to the rest of the system?**
  _1 weakly-connected nodes found - possible missing edges._
- **Should `getPrisma` be split into smaller, more focused modules?**
  _Cohesion score 0.05835010060362173 - nodes in this community are weakly interconnected._
- **Why does `signal()` connect `store.js` to `src_generated_prisma_client_prismaclient`?**
  _High betweenness centrality (0.023) - this node is a cross-community bridge._
- **Should `ref_node_assert` be split into smaller, more focused modules?**
  _Cohesion score 0.05515832482124617 - nodes in this community are weakly interconnected._
- **Why does `react` connect `react` to `chat-workspace.tsx`, `UsageDashboard.tsx`, `ImageStudioClient.tsx`, `isOwnerAccount`, `package.json`, `Button`, `next`, `Guest Stream Integration`, `Guest Conversion Tests`, `ResearchWorkspace.tsx`, `Chat Attachment UI`, `next-auth`, `Attachment Processing`, `Local Inbox & Registration`, `project-switcher.tsx`, `flagship-models.ts`, `Chat Markdown Rendering`, `Guest Page UI`, `verify-email/page.tsx`, `AdminUserManager`, `package.json`, `admin-plan-manager.tsx`, `Root Layout Provider`, `Landing Page UI`?**
  _High betweenness centrality (0.018) - this node is a cross-community bridge._
- **Should `prefix_diff.py` be split into smaller, more focused modules?**
  _Cohesion score 0.09988385598141696 - nodes in this community are weakly interconnected._