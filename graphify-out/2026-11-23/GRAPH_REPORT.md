# Graph Report - multi ap  (2026-11-23)

## Corpus Check
- 585 files · ~735,094 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 197 file(s) not represented in the graph (top: .xsd 117, .ttf 54, .css 7)

## Summary
- 3680 nodes · 9267 edges · 233 communities (180 shown, 53 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 119 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `56e6c1e2`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- consumeRateLimit
- ref_node_assert
- diff_pair
- MCP Connection Management
- BaseSchemaValidator
- BaseSchemaValidator
- BaseSchemaValidator
- media-providers/types.ts
- Database and Crypto Setup
- Report Generation Scripts
- DOCX Change Acceptance
- @heroicons/react
- getPrisma
- package.json
- Conversation Block Probe
- Easing Functions
- build
- api/compare/route.ts
- react
- next
- Guest Stream Integration
- extract_form_field_info.py
- Environment Config Variables
- @prisma/adapter-pg
- Provider Adapter Implementations
- store.js
- Review Generation Script
- src_generated_prisma_client
- MediaStudioClient.tsx
- Server Core Utilities
- list-models.ts
- flagship-models.ts
- Test Harness Runner
- getCurrentUser
- Run Merging Utility
- chat-composer.tsx
- Report Build Lite
- ESLint and Build Config
- User Management API
- bounded-json-request.ts
- api/chat/route.ts
- next-auth
- chat-attachments.ts
- Local Inbox & Registration
- Graphics Generator Template
- Slide Adding Script
- Wizard Script Template
- verification-state.ts
- TypeScript Configuration
- posixpath
- GIF Builder
- Office Document Comment Handler
- Frame Composer Utilities
- Provider Event Stream Consumers
- Validation Image Generator
- Chat Markdown Rendering
- coding-commands.ts
- Plan Management API
- Guest Page UI
- chat-workspace.tsx
- test-guest-issuance-concurrency.mjs
- PowerPoint Theme Helpers
- leaflet.js
- anthropics-skills-docx/scripts/office/validate.py
- evaluation.py
- image-providers.ts
- track.js
- isAllowedChatModel
- package.json
- PowerPoint Theme Helpers
- PowerPoint Theme Helpers
- Project Scripts
- Auto Routing
- Bootstrap Page Handler
- WebSocket Broadcast Server
- Service Migration Context
- video-providers.ts
- PowerPoint Chart Validation
- PowerPoint Chart Validation
- Root Layout Provider
- PPTXSchemaValidator
- PowerPoint Chart Validation
- WebSocket Helper
- Browser Launcher
- Docker Compose Config
- PPTXSchemaValidator
- Graph Rendering Script
- Docker Environment Config
- test-local-guest-http.mjs
- subscription-policy.test.mjs
- GIF Validator
- Server Stop Script
- Healthcheck Config
- Env Variable Definitions
- Office Parser Library
- prisma.ts
- experts.ts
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
- compare-workspace.tsx
- neighborhood.js
- Brand Markup
- Tailwind Config
- chat-settings.ts
- Alibaba Adapter
- UsageDashboard.tsx
- DeepSeek Adapter
- VideoStudio.tsx
- OpenRouter Adapter
- verify-model.ts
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
- PPTXSchemaValidator
- courier-map.js
- _block_diffs
- auth-session-policy.test.mjs
- Start Server Script
- next
- server.py
- RedliningValidator
- auth-options.ts
- Bundle Artifact Script
- Init Artifact Script
- Block Dangerous Git
- Find Polluter Script
- Design Tokens
- RedliningValidator
- project-switcher.tsx
- DOCXSchemaValidator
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
- local-z-image.ts
- MistralChatCompletionsAdapter
- knowledge/route.ts
- DOCXSchemaValidator
- sign-in-form.tsx
- DOCXSchemaValidator
- test-guest-conversion-integration.mjs
- chat-recovery.ts
- compaction_start
- consumeProviderEventStream
- search/route.ts
- MovieLibrary.tsx
- VideoSearchStudioClient.tsx
- OpenAIResponsesAdapter
- eslint
- CohereChatAdapter
- PerplexityAgentAdapter
- XAIResponsesAdapter
- FanzaSearch.tsx
- XhamsterSearch.tsx
- GeminiGenerateContentAdapter
- MoonshotChatCompletionsAdapter
- middleware.ts

## God Nodes (most connected - your core abstractions)
1. `getPrisma()` - 165 edges
2. `getCurrentUser()` - 162 edges
3. `isOwnerAccount()` - 122 edges
4. `next` - 117 edges
5. `consumeRateLimit()` - 114 edges
6. `isTrustedSameOrigin()` - 102 edges
7. `readBoundedJsonRequest()` - 99 edges
8. `hasPlatformAccess()` - 86 edges
9. `react` - 63 edges
10. `consumeProviderEventStream()` - 57 edges

## Surprising Connections (you probably didn't know these)
- `harness()` --indirect_call--> `readBoundedJsonRequest()`  [INFERRED]
  tests/conversation-management.test.mjs → src/lib/bounded-json-request.ts
- `api()` --indirect_call--> `readBoundedJsonRequest()`  [INFERRED]
  tests/guest-admin.test.mjs → src/lib/bounded-json-request.ts
- `api()` --indirect_call--> `readBoundedJsonRequest()`  [INFERRED]
  tests/guest-chat-api.test.mjs → src/lib/bounded-json-request.ts
- `api()` --indirect_call--> `readBoundedJsonRequest()`  [INFERRED]
  tests/guest-conversion-api.test.mjs → src/lib/bounded-json-request.ts
- `createMap()` --indirect_call--> `box()`  [INFERRED]
  food-delivery/public/courier-map.js → tests/chat-attachments.test.mjs

## Import Cycles
- None detected.

## Communities (233 total, 53 thin omitted)

### Community 0 - "consumeRateLimit"
Cohesion: 0.04
Nodes (114): zod, dynamic, PATCH(), runtime, assignmentSchema, dynamic, jsonError(), PUT() (+106 more)

### Community 1 - "ref_node_assert"
Cohesion: 0.05
Nodes (19): typescript, root, standalone, guestGenerationInputSchema, repositoryRoot, verified, repositoryRoot, repositoryRoot (+11 more)

### Community 2 - "diff_pair"
Cohesion: 0.14
Nodes (15): digests(), canon_messages(), canon_system(), canon_tools(), walk(), diff_compaction_request(), diff_pair(), diff_system() (+7 more)

### Community 3 - "MCP Connection Management"
Cohesion: 0.11
Nodes (5): create_connection(), MCPConnection, MCPConnectionHTTP, MCPConnectionSSE, MCPConnectionStdio

### Community 7 - "media-providers/types.ts"
Cohesion: 0.08
Nodes (25): animationProviders, KlingProvider, LumaProvider, PikaProvider, RunwayProvider, audioProviders, ElevenLabsProvider, MubertProvider (+17 more)

### Community 8 - "Database and Crypto Setup"
Cohesion: 0.05
Nodes (37): pg, ownerEmail, pool, pool, cache, connection, { consumeProviderEventStream }, db (+29 more)

### Community 9 - "Report Generation Scripts"
Cohesion: 0.05
Nodes (30): main(), get_bounding_box_messages(), RectAndField, create_validation_image(), extract_form_structure(), main(), _kill_port(), main() (+22 more)

### Community 10 - "DOCX Change Acceptance"
Cohesion: 0.09
Nodes (23): accept_changes(), _setup_libreoffice_macro(), rezip(), _ensure_shim(), get_soffice_env(), _needs_shim(), run_soffice(), rezip() (+15 more)

### Community 11 - "@heroicons/react"
Cohesion: 0.09
Nodes (29): clsx, @heroicons/react, AnimationGenerateResponse, AnimationStudioClient(), AnimationStudioClientProps, stylePresets, AudioPlayer(), AudioPlayerProps (+21 more)

### Community 12 - "getPrisma"
Cohesion: 0.06
Nodes (41): dynamic, GET(), json(), PUT(), runtime, dynamic, error(), POST() (+33 more)

### Community 13 - "package.json"
Cohesion: 0.07
Nodes (29): dependencies, @auth/prisma-adapter@^2.11.3, @aws-sdk/client-bedrock@^3.1163.0, bcryptjs@^3.0.3, clsx@^2.1.0, framer-motion@^14.10.1, @heroicons/react@^2.0.18, hls.js@^1.7.4 (+21 more)

### Community 14 - "Conversation Block Probe"
Cohesion: 0.08
Nodes (24): block_key(), count_thinking(), estimate_input_tokens(), is_conversation_check_400(), iter_lines(), load_capture(), main(), flush() (+16 more)

### Community 15 - "Easing Functions"
Cohesion: 0.06
Nodes (19): apply_squash_stretch(), calculate_arc_motion(), ease_back_in(), ease_back_in_out(), ease_back_out(), ease_in_bounce(), ease_in_cubic(), ease_in_elastic() (+11 more)

### Community 16 - "build"
Cohesion: 0.06
Nodes (35): name, needs, runs-on, steps, timeout-minutes, env, NODE_ENV, POSTGRES_DB (+27 more)

### Community 17 - "api/compare/route.ts"
Cohesion: 0.17
Nodes (15): dynamic, encoder, jsonError(), POST(), runtime, schema, dynamic, encoder (+7 more)

### Community 18 - "react"
Cohesion: 0.09
Nodes (34): react, tailwind-merge, VideoSearchClient(), VideoSearchClientProps, VideoSearchResult, VideoStudioClientProps, AppSidebar(), navigation (+26 more)

### Community 19 - "next"
Cohesion: 0.07
Nodes (30): next, AdminPage(), dynamic, providers, stringArray(), authorize(), bodySchema, DELETE() (+22 more)

### Community 21 - "Guest Stream Integration"
Cohesion: 0.10
Nodes (15): cache, { createGuestSession }, db, { expireGuestHistory }, nativeRequire, { readGuestHistory }, rollback, root (+7 more)

### Community 22 - "extract_form_field_info.py"
Cohesion: 0.16
Nodes (10): get_field_info(), get_full_annotation_field_id(), make_field_dict(), write_field_info(), fill_pdf_fields(), monkeypatch_pydpf_method(), validation_error_for_field_value(), fill_pdf_form() (+2 more)

### Community 23 - "Environment Config Variables"
Cohesion: 0.06
Nodes (32): ANTHROPIC_API_KEY, AUTH_SECRET, AUTH_TRUST_HOST, AWS_ACCESS_KEY_ID, AWS_DEFAULT_REGION, AWS_REGION, AWS_SECRET_ACCESS_KEY, AWS_SESSION_TOKEN (+24 more)

### Community 24 - "@prisma/adapter-pg"
Cohesion: 0.08
Nodes (17): @prisma/adapter-pg@^7.10.1, @prisma/adapter-pg, db, email, modelNames, cache, db, fixtureId (+9 more)

### Community 25 - "Provider Adapter Implementations"
Cohesion: 0.20
Nodes (11): server-only, AnthropicMessagesAdapter, getProviderErrorCode(), isRecord(), FREELLMAPI_BASE_URL, GroqChatCompletionsAdapter, ChatInputMessage, ProviderStreamEvent (+3 more)

### Community 26 - "store.js"
Cohesion: 0.07
Nodes (53): bill(), brands, byId(), cart, cheapest(), coupon, discount(), esc() (+45 more)

### Community 27 - "Review Generation Script"
Cohesion: 0.12
Nodes (8): build_run(), embed_file(), find_runs(), _find_runs_recursive(), generate_html(), get_mime_type(), load_previous_iteration(), ReviewHandler

### Community 28 - "src_generated_prisma_client"
Cohesion: 0.10
Nodes (31): db, db, tick(), timer, newSession(), dynamic, json(), POST() (+23 more)

### Community 29 - "MediaStudioClient.tsx"
Cohesion: 0.12
Nodes (19): ImageStudioClientProps, AnimationGenTab, AudioGenTab, FeatureLocked(), ImageGenTab, MediaStudioClient(), MediaStudioClientProps, TabFallback() (+11 more)

### Community 30 - "Server Core Utilities"
Cohesion: 0.08
Nodes (24): clients, CONTENT_DIR, crypto, debounceTimers, frameTemplate, fs, helperScript, http (+16 more)

### Community 31 - "list-models.ts"
Cohesion: 0.12
Nodes (19): getDashScopeBaseUrl(), BedrockConverseAdapter, encoder, getBedrockRegion(), listBedrockModels(), mapBedrockModels(), readProviderJson(), asRecord() (+11 more)

### Community 32 - "flagship-models.ts"
Cohesion: 0.11
Nodes (15): db, adapters, cache, { consumeProviderEventStream }, db, providerModule, root, selected (+7 more)

### Community 33 - "Test Harness Runner"
Cohesion: 0.19
Nodes (25): appendFileNoFollow(), assertInFlow(), checkHarness(), eprint(), gradeCase(), isSymlink(), lexists(), loadCases() (+17 more)

### Community 34 - "getCurrentUser"
Cohesion: 0.06
Nodes (82): POST(), POST(), POST(), POST(), GET(), dynamic, generateSchema, jsonError() (+74 more)

### Community 35 - "Run Merging Utility"
Cohesion: 0.15
Nodes (25): _can_merge(), _consolidate_text(), _consolidate_text_elements(), _element_text(), _find_elements(), traverse(), _find_runs(), _first_child_run() (+17 more)

### Community 36 - "chat-composer.tsx"
Cohesion: 0.17
Nodes (8): AttachmentButtons(), ChatComposer(), ChatComposerProps, ChatGenerationControls(), BrowserRecognition, RecognitionWindow, VoiceInput(), ChatAttachment

### Community 37 - "Report Build Lite"
Cohesion: 0.19
Nodes (23): assertContained(), build(), coerceScores(), countErrors(), CSS, discoverVariants(), eprint(), esc() (+15 more)

### Community 38 - "ESLint and Build Config"
Cohesion: 0.07
Nodes (27): autoprefixer@10.4.14, postcss@8.4.24, devDependencies, autoprefixer@^10.4.14, jsdom@^31.0.1, pdf-lib@1.17.1, postcss@^8.4.24, @testing-library/jest-native@^5.4.3 (+19 more)

### Community 39 - "User Management API"
Cohesion: 0.19
Nodes (13): dynamic, GET(), jsonError(), requireOwner(), runtime, dynamic, jsonError(), PATCH() (+5 more)

### Community 40 - "bounded-json-request.ts"
Cohesion: 0.36
Nodes (7): dynamic, json(), POST(), RazorpayEvent, runtime, razorpayStatus(), verifyRazorpaySignature()

### Community 41 - "api/chat/route.ts"
Cohesion: 0.13
Nodes (30): dynamic, encoder, jsonError(), POST(), runtime, settleUsage(), zodInput, estimateFailedRequestUsage() (+22 more)

### Community 42 - "next-auth"
Cohesion: 0.18
Nodes (7): next-auth@^5.0.0-beta.32, next-auth, AccountDeletionForm(), JWT, next-auth, next-auth/jwt, Session

### Community 43 - "chat-attachments.ts"
Cohesion: 0.09
Nodes (37): officeparser@8.6.0, officeparser, pdf-lib, sharp, id, jar, password, pool (+29 more)

### Community 44 - "Local Inbox & Registration"
Cohesion: 0.11
Nodes (22): dynamic, ForgotPasswordPage(), dynamic, LocalInboxPage(), metadata, dynamic, RegisterPage(), dynamic (+14 more)

### Community 45 - "Graphics Generator Template"
Cohesion: 0.11
Nodes (5): Entity, initializeSeed(), params, regenerate(), setup()

### Community 46 - "Slide Adding Script"
Cohesion: 0.30
Nodes (16): add_slide(), add_slide_to_package(), _add_to_content_types(), _add_to_presentation_rels(), create_slide_from_layout(), _die(), duplicate_slide(), _find_slide_relationship() (+8 more)

### Community 47 - "Wizard Script Template"
Cohesion: 0.22
Nodes (18): ask(), ask_secret(), banner(), _clear(), _existing(), finish(), note(), open_url() (+10 more)

### Community 48 - "verification-state.ts"
Cohesion: 0.53
Nodes (4): canActivateVerifiedModel(), ProviderLifecycle, providerStatusAfterFailedVerification(), verificationConfigurationChanged()

### Community 49 - "TypeScript Configuration"
Cohesion: 0.10
Nodes (19): compilerOptions, allowImportingTsExtensions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib (+11 more)

### Community 50 - "posixpath"
Cohesion: 0.11
Nodes (20): opc_target(), rels_source_part(), safe_extract(), clean_unused_files(), get_referenced_files(), get_slides_in_sldidlst(), _referenced_by(), RefusedToClean (+12 more)

### Community 52 - "Office Document Comment Handler"
Cohesion: 0.11
Nodes (16): add_comment(), _append_xml(), _encode_smart_quotes(), _ensure_comment_content_types(), _ensure_comment_relationships(), _find_para_id(), _generate_hex_id(), _get_next_rid() (+8 more)

### Community 53 - "Frame Composer Utilities"
Cohesion: 0.14
Nodes (5): create_blank_frame(), create_gradient_background(), draw_circle(), draw_star(), draw_text()

### Community 54 - "Provider Event Stream Consumers"
Cohesion: 0.26
Nodes (19): normalizeProviderUsdCost(), appendBoundedOutput(), encoder, MAX_PROVIDER_OUTPUT_BYTES, appendProviderOutput(), consumeAnthropicEventStream(), consumeChatCompletionEventStream(), consumeCohereEventStream() (+11 more)

### Community 55 - "Validation Image Generator"
Cohesion: 0.26
Nodes (8): build_slide_list(), convert_to_images(), create_grid(), create_grids(), create_hidden_placeholder(), get_slide_info(), _is_hidden(), main()

### Community 56 - "Chat Markdown Rendering"
Cohesion: 0.12
Nodes (13): react-dom@^19.3.1, react-markdown@10.1.0, remark-gfm@4.0.1, react-dom, react-markdown, remark-gfm, active, controls (+5 more)

### Community 57 - "coding-commands.ts"
Cohesion: 0.13
Nodes (14): dynamic, Page(), CodingAssistant(), Message, CODING_COMMANDS, CodingCommand, COMMAND_CATEGORIES, COMMAND_LIBRARY_SIZE (+6 more)

### Community 58 - "Plan Management API"
Cohesion: 0.19
Nodes (14): dynamic, jsonError(), PATCH(), runtime, dynamic, jsonError(), planData(), POST() (+6 more)

### Community 59 - "Guest Page UI"
Cohesion: 0.11
Nodes (18): dynamic, GuestPage(), ResearchPage(), AssistantMessage(), AssistantMessageProps, ChatMarkdown(), GuestWorkspace(), History (+10 more)

### Community 60 - "chat-workspace.tsx"
Cohesion: 0.12
Nodes (22): AttachmentCards(), DisplayAttachment, readAttachmentFiles(), ChatWorkspace(), addFiles(), automaticReplyBudget(), handleKeyDown(), handlePaste() (+14 more)

### Community 61 - "test-guest-issuance-concurrency.mjs"
Cohesion: 0.11
Nodes (13): db, exports, fixtureDb, ipHash, secret, settings, db, rollback (+5 more)

### Community 62 - "PowerPoint Theme Helpers"
Cohesion: 0.29
Nodes (11): part_text(), find_shared_master_themes(), _is_inert(), live_shared_master_themes(), _masters(), _notes_master_share_is_inert(), _rels_path(), _resolve() (+3 more)

### Community 63 - "leaflet.js"
Cohesion: 0.09
Nodes (4): a(), Ci(), l(), x()

### Community 64 - "anthropics-skills-docx/scripts/office/validate.py"
Cohesion: 0.11
Nodes (9): _fail(), _has_tracked_changes(), main(), _fail(), _has_tracked_changes(), main(), _fail(), _has_tracked_changes() (+1 more)

### Community 65 - "evaluation.py"
Cohesion: 0.15
Nodes (8): agent_loop(), evaluate_single_task(), extract_xml_content(), main(), parse_env_vars(), parse_evaluation_file(), parse_headers(), run_evaluation()

### Community 66 - "image-providers.ts"
Cohesion: 0.10
Nodes (21): dynamic, generateSchema, jsonError(), runtime, dynamic, generateSchema, jsonError(), runtime (+13 more)

### Community 67 - "track.js"
Cohesion: 0.19
Nodes (19): brandKey(), byId(), descriptions, endSharing(), inFlight, mapData(), money, nextLabels (+11 more)

### Community 68 - "isAllowedChatModel"
Cohesion: 0.22
Nodes (13): dynamic, GET(), json(), runtime, isAllowedChatModel(), requiresTrainingConsent(), validateGuestActivation(), fetchGuestContext() (+5 more)

### Community 69 - "package.json"
Cohesion: 0.08
Nodes (23): @aws-sdk/client-bedrock-runtime@^3.1163.0, class-variance-authority@^0.7.1, @headlessui/react@^2.2.10, @prisma/client@^7.10.1, @radix-ui/react-slot@^1.0.0, react-hook-form@^7.45.2, @tanstack/react-query@^5.28.0, description (+15 more)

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
Cohesion: 0.26
Nodes (9): AutoCandidate, AutoHistoryMessage, AutoProfile, AutoTask, classifyAutoTask(), hasRecordFlag(), modelSignals(), price() (+1 more)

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

### Community 78 - "PowerPoint Chart Validation"
Cohesion: 0.31
Nodes (8): _canonical_ids(), _check_chart_axis_references(), _check_stacked_label_positions(), _declared_axes(), _ext_lst_spans(), find_chart_problems(), _strip_ext_lst(), _undeclared_axes()

### Community 79 - "PowerPoint Chart Validation"
Cohesion: 0.31
Nodes (8): _canonical_ids(), _check_chart_axis_references(), _check_stacked_label_positions(), _declared_axes(), _ext_lst_spans(), find_chart_problems(), _strip_ext_lst(), _undeclared_axes()

### Community 80 - "Root Layout Provider"
Cohesion: 0.14
Nodes (15): inter, metadata, RootLayout(), HomePage(), featureCards, LandingPage(), LogoMark(), navItems (+7 more)

### Community 81 - "PPTXSchemaValidator"
Cohesion: 0.21
Nodes (3): fatal_slide_errors(), is_schema_verdict(), PPTXSchemaValidator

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

### Community 86 - "PPTXSchemaValidator"
Cohesion: 0.21
Nodes (3): fatal_slide_errors(), is_schema_verdict(), PPTXSchemaValidator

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

### Community 96 - "prisma.ts"
Cohesion: 0.11
Nodes (30): dynamic, GET(), json(), runtime, dynamic, escapeCsv(), GET(), jsonError() (+22 more)

### Community 97 - "experts.ts"
Cohesion: 0.33
Nodes (4): DEFAULT_EXPERTS, DefaultExpertSeed, EXPERT_CATEGORIES, ExpertCategory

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

### Community 122 - "compare-workspace.tsx"
Cohesion: 0.12
Nodes (7): WorkspaceLayout(), CompareWorkspace(), Model, Result, SavedComparison, destinations, StudioNavigation()

### Community 123 - "neighborhood.js"
Cohesion: 0.20
Nodes (18): brandKey(), drawPins(), feedback, getJSON(), loadArea(), markers, matchingBrand(), nearestPickup() (+10 more)

### Community 125 - "Brand Markup"
Cohesion: 0.40
Nodes (5): brandMarkup(), escapeHtmlText(), renderBranding(), waitingPage(), wrapInFrame()

### Community 127 - "Tailwind Config"
Cohesion: 0.40
Nodes (4): tailwindcss@3.3.2, tailwindcss@^3.3.2, tailwindcss, config

### Community 128 - "chat-settings.ts"
Cohesion: 0.19
Nodes (9): CONTINUATION_PROMPT, DEFAULT_REPLY_TOKENS, MAX_REPLY_TOKENS, PAUSED_ERROR, REPLY_LENGTH_OPTIONS, ReplyLengthKey, RESUME_PROMPT, requestGenerationPause() (+1 more)

### Community 130 - "UsageDashboard.tsx"
Cohesion: 0.24
Nodes (16): UsagePage(), FilterPanel(), formatCurrency(), formatDate(), formatNumber(), HistoryResponse, HistoryTable(), ModelBreakdownTable() (+8 more)

### Community 132 - "VideoStudio.tsx"
Cohesion: 0.13
Nodes (15): GeneratedImage, ImageStudio(), ImageStudioState, Model, QUALITY_OPTIONS, SIZE_OPTIONS, STYLE_OPTIONS, GeneratedVideo (+7 more)

### Community 134 - "verify-model.ts"
Cohesion: 0.05
Nodes (45): dynamic, POST(), runtime, dynamic, GET(), runtime, dynamic, POST() (+37 more)

### Community 135 - "diff_conversation"
Cohesion: 0.11
Nodes (15): _carries_tool_changes(), diff_conversation(), _has_signed_block(), header_line(), is_compaction_request(), _item_count(), load_requests(), main() (+7 more)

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

### Community 156 - "PPTXSchemaValidator"
Cohesion: 0.21
Nodes (3): fatal_slide_errors(), is_schema_verdict(), PPTXSchemaValidator

### Community 157 - "courier-map.js"
Cohesion: 0.27
Nodes (14): animateRider(), checkTiles(), clearRetry(), createMap(), destroy(), drawRoute(), follow(), message() (+6 more)

### Community 158 - "_block_diffs"
Cohesion: 0.17
Nodes (9): attribute(), _block_diffs(), block_type(), _classify_in_place(), _classify_runs(), diff_messages(), excerpt(), first_diff_char() (+1 more)

### Community 159 - "auth-session-policy.test.mjs"
Cohesion: 0.50
Nodes (3): PersistedSessionUser, shouldInvalidateAuthToken(), verifiedActive

### Community 163 - "server.py"
Cohesion: 0.10
Nodes (18): city(), distance(), lookup(), nearby(), osm_places(), remote(), remote_places(), road() (+10 more)

### Community 164 - "RedliningValidator"
Cohesion: 0.25
Nodes (3): RedliningValidator, group(), text_of()

### Community 165 - "auth-options.ts"
Cohesion: 0.15
Nodes (12): authenticationAdapter, authOptions, credentialsSchema, LoginRateLimited, prismaAdapter, profile(), providers, GoogleAccountProfile (+4 more)

### Community 180 - "RedliningValidator"
Cohesion: 0.25
Nodes (3): RedliningValidator, group(), text_of()

### Community 181 - "project-switcher.tsx"
Cohesion: 0.15
Nodes (5): getColorDot(), Project, PROJECT_COLORS, ProjectSwitcher(), ProjectSwitcherProps

### Community 183 - "flagship-models.ts"
Cohesion: 0.52
Nodes (4): ProviderVerificationForm(), loadModels(), submit(), providerErrorMessage()

### Community 184 - "F"
Cohesion: 0.24
Nodes (11): F(), G(), h(), j(), k(), ke(), me(), Oe() (+3 more)

### Community 185 - "guest/compare/route.ts"
Cohesion: 0.19
Nodes (13): calculateProviderCost(), dynamic, json(), POST(), runtime, guestComparisonInputSchema, finishGuestRequest(), estimateProviderTokenCost() (+5 more)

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
Cohesion: 0.33
Nodes (4): canon_blocks(), canon_tool_entry(), clean(), _text_block()

### Community 193 - "d"
Cohesion: 0.33
Nodes (6): at(), d(), ht(), Li(), v(), W()

### Community 195 - "AdminUserManager"
Cohesion: 0.26
Nodes (11): AdminUserManager(), grantFor(), grantSubscription(), loadUsers(), search(), updateGrant(), updateUser(), defaultGrant() (+3 more)

### Community 196 - "[...nextauth]/route.ts"
Cohesion: 0.28
Nodes (7): dynamic, GET, POST(), runtime, handlers, signOut, readBoundedRequestBody()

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

### Community 204 - "local-z-image.ts"
Cohesion: 0.12
Nodes (10): parsed, pool, root, db, output, root, createImageStepTracker(), isLocalImageReady() (+2 more)

### Community 206 - "knowledge/route.ts"
Cohesion: 0.43
Nodes (7): createKnowledgeBaseSchema, dynamic, GET(), jsonError(), POST(), requireAuth(), runtime

### Community 208 - "sign-in-form.tsx"
Cohesion: 0.43
Nodes (6): dynamic, SignInPage(), SignInForm(), signInWithGoogle(), submit(), signIn

### Community 210 - "test-guest-conversion-integration.mjs"
Cohesion: 0.15
Nodes (9): cache, { convertGuestHistory }, db, fixturePrefix, nativeRequire, root, sessionIds, url (+1 more)

### Community 211 - "chat-recovery.ts"
Cohesion: 0.27
Nodes (8): recoverStaleChatRequests(), recoverInterruptedComparisonResults(), buildConsensusSynthesisPrompt(), CONSENSUS_SYNTHESIS_SYSTEM_PROMPT, ConsensusSourceAnswer, MAX_SYNTHESIS_INPUT_CHARS, recoverInterruptedGenerations(), answers

### Community 213 - "consumeProviderEventStream"
Cohesion: 0.27
Nodes (4): FreeLLMAPIAdapter, OllamaChatAdapter, consumeProviderEventStream(), setup()

### Community 215 - "search/route.ts"
Cohesion: 0.38
Nodes (9): dynamic, GET(), jsonError(), POST(), resolveSafeSearch(), runtime, searchSchema, isVideoProviderConfigured() (+1 more)

### Community 216 - "MovieLibrary.tsx"
Cohesion: 0.29
Nodes (6): lucide-react@^1.78.0, lucide-react, Movie, MovieLibrary(), openMovie(), renderCard()

### Community 217 - "VideoSearchStudioClient.tsx"
Cohesion: 0.32
Nodes (4): AdultVideoSearch(), Video, VideoSearchStudioClient(), VideoSearchStudioClientProps

### Community 222 - "eslint"
Cohesion: 0.40
Nodes (4): eslint@^9.39.5, eslint-config-next@^16.4.5, eslint, eslint-config-next

## Knowledge Gaps
- **1 isolated node(s):** `RFC-6455`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1319 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **53 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `next` to `consumeRateLimit`, `UsageDashboard.tsx`, `verify-model.ts`, `getPrisma`, `package.json`, `api/compare/route.ts`, `react`, `src_generated_prisma_client`, `MediaStudioClient.tsx`, `getCurrentUser`, `User Management API`, `bounded-json-request.ts`, `api/chat/route.ts`, `Local Inbox & Registration`, `guest/compare/route.ts`, `Plan Management API`, `test-pause-stream-integration.mjs`, `coding-commands.ts`, `chat-workspace.tsx`, `Guest Page UI`, `verify-email/page.tsx`, `image-providers.ts`, `[...nextauth]/route.ts`, `package.json`, `isAllowedChatModel`, `admin-plan-manager.tsx`, `knowledge/route.ts`, `sign-in-form.tsx`, `Root Layout Provider`, `search/route.ts`, `MovieLibrary.tsx`, `VideoSearchStudioClient.tsx`, `prisma.ts`, `middleware.ts`, `stripe/webhook/route.ts`, `compare-workspace.tsx`?**
  _High betweenness centrality (0.052) - this node is a cross-community bridge._
- **What connects `RFC-6455` to the rest of the system?**
  _1 weakly-connected nodes found - possible missing edges._
- **Should `consumeRateLimit` be split into smaller, more focused modules?**
  _Cohesion score 0.04003831417624521 - nodes in this community are weakly interconnected._
- **Why does `react` connect `react` to `UsageDashboard.tsx`, `VideoStudio.tsx`, `@heroicons/react`, `getPrisma`, `package.json`, `next`, `Guest Stream Integration`, `MediaStudioClient.tsx`, `chat-composer.tsx`, `next-auth`, `chat-attachments.ts`, `Local Inbox & Registration`, `project-switcher.tsx`, `flagship-models.ts`, `Chat Markdown Rendering`, `coding-commands.ts`, `Guest Page UI`, `chat-workspace.tsx`, `test-guest-issuance-concurrency.mjs`, `verify-email/page.tsx`, `AdminUserManager`, `package.json`, `admin-plan-manager.tsx`, `Root Layout Provider`, `MovieLibrary.tsx`, `VideoSearchStudioClient.tsx`, `FanzaSearch.tsx`, `XhamsterSearch.tsx`, `compare-workspace.tsx`?**
  _High betweenness centrality (0.030) - this node is a cross-community bridge._
- **Should `ref_node_assert` be split into smaller, more focused modules?**
  _Cohesion score 0.05417236662106703 - nodes in this community are weakly interconnected._
- **Why does `signal()` connect `store.js` to `src_generated_prisma_client`?**
  _High betweenness centrality (0.024) - this node is a cross-community bridge._
- **Should `diff_pair` be split into smaller, more focused modules?**
  _Cohesion score 0.14130434782608695 - nodes in this community are weakly interconnected._