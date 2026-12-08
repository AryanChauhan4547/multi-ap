# Graph Report - multi ap  (2026-11-10)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 2786 nodes · 6747 edges · 181 communities (140 shown, 41 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 95 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `096bea82`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- consumeRateLimit
- ref_node_assert
- prefix_diff.py
- evaluation.py
- BaseSchemaValidator
- BaseSchemaValidator
- BaseSchemaValidator
- api/chat/route.ts
- ref_node_crypto
- json
- tempfile
- src_generated_prisma_client
- getPrisma
- package.json
- drop_block_probe.py
- easing.py
- isOwnerAccount
- react
- admin/page.tsx
- anthropics-skills-docx/scripts/office/validate.py
- test-pause-stream-integration.mjs
- sys
- environment
- guest/compare/route.ts
- server-only
- test-local-guest-http.mjs
- generate_review.py
- test-guest-conversion-integration.mjs
- flagship-models.ts
- server.cjs
- list-models.ts
- os
- runner-scaffold.mjs
- next
- merge_runs.py
- chat-workspace.tsx
- build-report-lite.mjs
- devDependencies
- subscription/route.ts
- auth-options.ts
- usage-quota.ts
- [...nextauth]/route.ts
- chat-attachments.ts
- email.ts
- generator_template.js
- add_slide.py
- template.sh
- verify-model.ts
- compilerOptions
- clean.py
- GIFBuilder
- comment.py
- typing
- consumeProviderEventStream
- thumbnail.py
- test-chat-markdown.mjs
- test-local-chat-http.mjs
- plans/route.ts
- assistant-message.tsx
- ChatWorkspace
- RedliningValidator
- posixpath
- RedliningValidator
- aggregate_benchmark.py
- RedliningValidator
- test-guest-issuance-concurrency.mjs
- webhook/route.ts
- CompareWorkspace
- package_skill.py
- anthropics-skills-docx/scripts/office/helpers/pptx_theme.py
- anthropics-skills-xlsx/scripts/office/helpers/pptx_theme.py
- scripts
- auto-router.ts
- handleRequest
- startServer
- web
- index.ts
- anthropics-skills-docx/scripts/office/helpers/pptx_chart.py
- anthropics-skills-pptx/scripts/office/helpers/pptx_chart.py
- layout.tsx
- landing-page.tsx
- anthropics-skills-xlsx/scripts/office/helpers/pptx_chart.py
- helper.js
- maybeOpenBrowser
- migrate
- credential/route.ts
- render-graphs.js
- db
- test-database-integration.mjs
- subscription-policy.test.mjs
- validators.py
- stop-server.sh
- healthcheck
- environment
- extract-document.mjs
- reset-password/page.tsx
- signin/page.tsx
- interface
- interface
- interface
- interface
- interface
- interface
- interface
- interface
- interface
- interface
- interface
- interface
- interface
- interface
- interface
- interface
- interface
- interface
- interface
- interface
- interface
- interface
- interface
- test-local-registration-http.mjs
- forgot-password/page.tsx
- OpenAIResponsesAdapter
- renderBranding
- tailwindcss
- use-theme.ts
- AlibabaResponsesAdapter
- CohereChatAdapter
- DeepSeekResponsesAdapter
- MistralChatCompletionsAdapter
- OpenRouterChatCompletionsAdapter
- PerplexityAgentAdapter
- XAIResponsesAdapter
- interface
- interface
- interface
- hitl-loop.template.sh
- interface
- interface
- interface
- interface
- interface
- interface
- interface
- interface
- interface
- interface
- interface
- interface
- prisma
- model-pricing-policy.ts
- FreeLLMAPIAdapter
- GeminiGenerateContentAdapter
- GroqChatCompletionsAdapter
- MoonshotChatCompletionsAdapter
- start-server.sh
- next.config.js
- plan-input.test.mjs
- bundle-artifact.sh
- init-artifact.sh
- block-dangerous-git.sh
- find-polluter.sh
- design-tokens.ts

## God Nodes (most connected - your core abstractions)
1. `getPrisma()` - 92 edges
2. `getCurrentUser()` - 70 edges
3. `consumeRateLimit()` - 69 edges
4. `next` - 67 edges
5. `isOwnerAccount()` - 65 edges
6. `readBoundedJsonRequest()` - 63 edges
7. `isTrustedSameOrigin()` - 61 edges
8. `consumeProviderEventStream()` - 55 edges
9. `server-only` - 49 edges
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
- `api()` --indirect_call--> `readBoundedJsonRequest()`  [INFERRED]
  tests/guest-compare-api.test.mjs → src/lib/bounded-json-request.ts

## Import Cycles
- None detected.

## Communities (181 total, 41 thin omitted)

### Community 0 - "consumeRateLimit"
Cohesion: 0.06
Nodes (69): zod, dynamic, PATCH(), runtime, dynamic, GET(), runtime, dynamic (+61 more)

### Community 1 - "ref_node_assert"
Cohesion: 0.05
Nodes (23): typescript, root, standalone, guestGenerationInputSchema, repositoryRoot, repositoryRoot, verified, repositoryRoot (+15 more)

### Community 2 - "prefix_diff.py"
Cohesion: 0.05
Nodes (46): digests(), validate(), attribute(), _block_diffs(), block_type(), canon_blocks(), canon_messages(), canon_system() (+38 more)

### Community 3 - "evaluation.py"
Cohesion: 0.05
Nodes (13): create_connection(), MCPConnection, MCPConnectionHTTP, MCPConnectionSSE, MCPConnectionStdio, agent_loop(), evaluate_single_task(), extract_xml_content() (+5 more)

### Community 4 - "BaseSchemaValidator"
Cohesion: 0.07
Nodes (7): find_chart_problems(), fatal_slide_errors(), is_schema_verdict(), BaseSchemaValidator, _load_schema(), DOCXSchemaValidator, PPTXSchemaValidator

### Community 5 - "BaseSchemaValidator"
Cohesion: 0.07
Nodes (6): fatal_slide_errors(), is_schema_verdict(), BaseSchemaValidator, _load_schema(), DOCXSchemaValidator, PPTXSchemaValidator

### Community 6 - "BaseSchemaValidator"
Cohesion: 0.07
Nodes (6): fatal_slide_errors(), is_schema_verdict(), BaseSchemaValidator, _load_schema(), DOCXSchemaValidator, PPTXSchemaValidator

### Community 7 - "api/chat/route.ts"
Cohesion: 0.09
Nodes (39): dynamic, encoder, jsonError(), POST(), runtime, settleUsage(), zodInput, dynamic (+31 more)

### Community 8 - "ref_node_crypto"
Cohesion: 0.05
Nodes (34): pg, ownerEmail, pool, pool, cache, connection, { consumeProviderEventStream }, db (+26 more)

### Community 9 - "json"
Cohesion: 0.08
Nodes (15): generate_html(), main(), _call_claude(), improve_description(), main(), find_project_root(), main(), run_eval() (+7 more)

### Community 10 - "tempfile"
Cohesion: 0.10
Nodes (21): accept_changes(), _setup_libreoffice_macro(), _ensure_shim(), get_soffice_env(), _needs_shim(), run_soffice(), _ensure_shim(), get_soffice_env() (+13 more)

### Community 11 - "src_generated_prisma_client"
Cohesion: 0.07
Nodes (29): @prisma/adapter-pg, db, db, db, tick(), timer, db, email (+21 more)

### Community 12 - "getPrisma"
Cohesion: 0.09
Nodes (35): dynamic, GET(), json(), PUT(), runtime, dynamic, error(), POST() (+27 more)

### Community 13 - "package.json"
Cohesion: 0.06
Nodes (43): dependencies, @aws-sdk/client-bedrock@^3.1163.0, @aws-sdk/client-bedrock-runtime@^3.1163.0, class-variance-authority@^0.7.1, clsx@^2.1.0, framer-motion@^14.10.1, @headlessui/react@^2.2.10, @heroicons/react@^2.0.18 (+35 more)

### Community 14 - "drop_block_probe.py"
Cohesion: 0.08
Nodes (23): block_key(), count_thinking(), estimate_input_tokens(), is_conversation_check_400(), iter_lines(), load_capture(), main(), flush() (+15 more)

### Community 15 - "easing.py"
Cohesion: 0.06
Nodes (19): apply_squash_stretch(), calculate_arc_motion(), ease_back_in(), ease_back_in_out(), ease_back_out(), ease_in_bounce(), ease_in_cubic(), ease_in_elastic() (+11 more)

### Community 16 - "isOwnerAccount"
Cohesion: 0.11
Nodes (32): dynamic, POST(), runtime, budgetSchema, dynamic, POST(), runtime, schema (+24 more)

### Community 18 - "react"
Cohesion: 0.10
Nodes (28): clsx, @heroicons/react, react, tailwind-merge, AppSidebar(), navigation, SidebarProps, ChatHeader() (+20 more)

### Community 19 - "admin/page.tsx"
Cohesion: 0.08
Nodes (27): AdminPage(), dynamic, providers, stringArray(), AdminGuestPolicy(), AdminPlanManager(), ModelOption, newPlan() (+19 more)

### Community 20 - "anthropics-skills-docx/scripts/office/validate.py"
Cohesion: 0.08
Nodes (9): _fail(), _has_tracked_changes(), main(), _fail(), _has_tracked_changes(), main(), _fail(), _has_tracked_changes() (+1 more)

### Community 21 - "test-pause-stream-integration.mjs"
Cohesion: 0.06
Nodes (24): cache, { createGuestSession }, db, { expireGuestHistory, recoverStalledGuestRequests }, nativeRequire, { readGuestHistory }, rollback, root (+16 more)

### Community 22 - "sys"
Cohesion: 0.09
Nodes (14): get_bounding_box_messages(), RectAndField, get_field_info(), get_full_annotation_field_id(), make_field_dict(), write_field_info(), extract_form_structure(), main() (+6 more)

### Community 23 - "environment"
Cohesion: 0.06
Nodes (32): ANTHROPIC_API_KEY, AUTH_SECRET, AUTH_TRUST_HOST, AWS_ACCESS_KEY_ID, AWS_DEFAULT_REGION, AWS_REGION, AWS_SECRET_ACCESS_KEY, AWS_SESSION_TOKEN (+24 more)

### Community 24 - "guest/compare/route.ts"
Cohesion: 0.14
Nodes (23): calculateProviderCost(), dynamic, json(), POST(), ReservedModel, runtime, guestComparisonInputSchema, prepareGuestComparison() (+15 more)

### Community 25 - "server-only"
Cohesion: 0.25
Nodes (8): server-only, AnthropicMessagesAdapter, readProviderJson(), getProviderErrorCode(), isRecord(), FREELLMAPI_BASE_URL, ChatInputMessage, TextProviderAdapter

### Community 26 - "test-local-guest-http.mjs"
Cohesion: 0.10
Nodes (20): clean(), hopHeaders, server, children, launch(), root, stop(), accounts (+12 more)

### Community 27 - "generate_review.py"
Cohesion: 0.12
Nodes (10): build_run(), embed_file(), find_runs(), _find_runs_recursive(), generate_html(), get_mime_type(), _kill_port(), load_previous_iteration() (+2 more)

### Community 28 - "test-guest-conversion-integration.mjs"
Cohesion: 0.15
Nodes (20): cache, { convertGuestHistory }, db, fixturePrefix, nativeRequire, newSession(), root, sessionIds (+12 more)

### Community 29 - "flagship-models.ts"
Cohesion: 0.16
Nodes (15): ProviderVerificationForm(), loadModels(), submit(), FLAGSHIP_MODELS, GATEWAY_MODELS, isAllowedChatModel(), isFlagshipModel(), MODEL_LINEUP (+7 more)

### Community 30 - "server.cjs"
Cohesion: 0.08
Nodes (24): clients, CONTENT_DIR, crypto, debounceTimers, frameTemplate, fs, helperScript, http (+16 more)

### Community 31 - "list-models.ts"
Cohesion: 0.13
Nodes (18): getDashScopeBaseUrl(), BedrockConverseAdapter, encoder, getBedrockRegion(), listBedrockModels(), mapBedrockModels(), asRecord(), catalogueText() (+10 more)

### Community 32 - "os"
Cohesion: 0.13
Nodes (12): main(), _merge_or_die(), opc_target(), rels_source_part(), rendered_text(), rezip(), safe_extract(), rezip() (+4 more)

### Community 33 - "runner-scaffold.mjs"
Cohesion: 0.19
Nodes (25): appendFileNoFollow(), assertInFlow(), checkHarness(), eprint(), gradeCase(), isSymlink(), lexists(), loadCases() (+17 more)

### Community 34 - "next"
Cohesion: 0.15
Nodes (19): next, dynamic, jsonError(), POST(), runtime, schema, dynamic, POST() (+11 more)

### Community 35 - "merge_runs.py"
Cohesion: 0.17
Nodes (23): _can_merge(), _consolidate_text(), _consolidate_text_elements(), _element_text(), _find_elements(), traverse(), _find_runs(), _first_child_run() (+15 more)

### Community 36 - "chat-workspace.tsx"
Cohesion: 0.15
Nodes (18): AttachmentButtons(), AttachmentCards(), DisplayAttachment, ChatComposer(), ChatComposerProps, ChatGenerationControls(), Message, Model (+10 more)

### Community 37 - "build-report-lite.mjs"
Cohesion: 0.19
Nodes (23): assertContained(), build(), coerceScores(), countErrors(), CSS, discoverVariants(), eprint(), esc() (+15 more)

### Community 38 - "devDependencies"
Cohesion: 0.09
Nodes (23): autoprefixer@10.4.14, postcss@8.4.24, devDependencies, autoprefixer@^10.4.14, eslint@^9.39.5, eslint-config-next@^16.4.5, pdf-lib@1.17.1, postcss@^8.4.24 (+15 more)

### Community 39 - "subscription/route.ts"
Cohesion: 0.13
Nodes (19): dynamic, GET(), jsonError(), requireOwner(), runtime, dynamic, jsonError(), PATCH() (+11 more)

### Community 40 - "auth-options.ts"
Cohesion: 0.12
Nodes (15): @auth/prisma-adapter@^2.11.3, @auth/prisma-adapter, authenticationAdapter, credentialsSchema, prismaAdapter, profile(), providers, PersistedSessionUser (+7 more)

### Community 41 - "usage-quota.ts"
Cohesion: 0.19
Nodes (19): AccessPrincipal, attachmentImages(), attachmentPrompt(), imageTokenReserve(), supportsChatImages(), estimateMessageTokens(), fitChatContext(), FittedChatContext (+11 more)

### Community 42 - "[...nextauth]/route.ts"
Cohesion: 0.10
Nodes (15): next-auth@^5.0.0-beta.32, next-auth, dynamic, GET, POST(), runtime, AccountDeletionForm(), handlers (+7 more)

### Community 43 - "chat-attachments.ts"
Cohesion: 0.21
Nodes (16): sharp, DOCUMENT_EXTENSIONS, IMAGE_MIME_TYPES, IMAGE_TOKEN_RESERVE, MAX_ATTACHMENT_BYTES, MAX_ATTACHMENTS, MAX_CHAT_REQUEST_BYTES, MAX_DOCUMENT_BYTES (+8 more)

### Community 44 - "email.ts"
Cohesion: 0.20
Nodes (15): dynamic, LocalInboxPage(), metadata, dynamic, RegisterPage(), RegisterForm(), requiredBaseUrl(), sendAccountDeletionEmail() (+7 more)

### Community 45 - "generator_template.js"
Cohesion: 0.11
Nodes (5): Entity, initializeSeed(), params, regenerate(), setup()

### Community 46 - "add_slide.py"
Cohesion: 0.30
Nodes (16): add_slide(), add_slide_to_package(), _add_to_content_types(), _add_to_presentation_rels(), create_slide_from_layout(), _die(), duplicate_slide(), _find_slide_relationship() (+8 more)

### Community 47 - "template.sh"
Cohesion: 0.22
Nodes (18): ask(), ask_secret(), banner(), _clear(), _existing(), finish(), note(), open_url() (+10 more)

### Community 48 - "verify-model.ts"
Cohesion: 0.17
Nodes (15): dynamic, POST(), runtime, dynamic, POST(), runtime, TEXT_PROVIDER_KEYS, canActivateVerifiedModel() (+7 more)

### Community 49 - "compilerOptions"
Cohesion: 0.10
Nodes (19): compilerOptions, allowImportingTsExtensions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib (+11 more)

### Community 50 - "clean.py"
Cohesion: 0.25
Nodes (13): clean_unused_files(), get_referenced_files(), get_slides_in_sldidlst(), _referenced_by(), RefusedToClean, remove_orphaned_files(), remove_orphaned_rels_files(), remove_orphaned_slides() (+5 more)

### Community 52 - "comment.py"
Cohesion: 0.23
Nodes (12): add_comment(), _append_xml(), _encode_smart_quotes(), _ensure_comment_content_types(), _ensure_comment_relationships(), _find_para_id(), _generate_hex_id(), _get_next_rid() (+4 more)

### Community 53 - "typing"
Cohesion: 0.14
Nodes (5): create_blank_frame(), create_gradient_background(), draw_circle(), draw_star(), draw_text()

### Community 54 - "consumeProviderEventStream"
Cohesion: 0.42
Nodes (17): appendProviderOutput(), consumeAnthropicEventStream(), consumeChatCompletionEventStream(), consumeCohereEventStream(), consumeGeminiEventStream(), consumeOpenAIEventStream(), consumePerplexityAgentEventStream(), consumeProviderEventStream() (+9 more)

### Community 55 - "thumbnail.py"
Cohesion: 0.21
Nodes (9): create_validation_image(), build_slide_list(), convert_to_images(), create_grid(), create_grids(), create_hidden_placeholder(), get_slide_info(), _is_hidden() (+1 more)

### Community 56 - "test-chat-markdown.mjs"
Cohesion: 0.12
Nodes (13): react-dom@^19.3.1, react-markdown@10.1.0, remark-gfm@4.0.1, react-dom, react-markdown, remark-gfm, active, controls (+5 more)

### Community 57 - "test-local-chat-http.mjs"
Cohesion: 0.17
Nodes (12): bcryptjs@^3.0.3, officeparser@8.6.0, bcryptjs, officeparser, pdf-lib, id, jar, password (+4 more)

### Community 58 - "plans/route.ts"
Cohesion: 0.23
Nodes (13): dynamic, jsonError(), PATCH(), runtime, dynamic, jsonError(), planData(), POST() (+5 more)

### Community 59 - "assistant-message.tsx"
Cohesion: 0.17
Nodes (9): dynamic, GuestPage(), AssistantMessage(), AssistantMessageProps, ChatMarkdown(), GuestWorkspace(), History, Model (+1 more)

### Community 60 - "ChatWorkspace"
Cohesion: 0.17
Nodes (10): readAttachmentFiles(), ChatWorkspace(), addFiles(), handleKeyDown(), handlePaste(), handleResume(), requestRecommendation(), send() (+2 more)

### Community 61 - "RedliningValidator"
Cohesion: 0.25
Nodes (3): RedliningValidator, group(), text_of()

### Community 62 - "posixpath"
Cohesion: 0.26
Nodes (12): part_text(), find_shared_master_themes(), _is_inert(), live_shared_master_themes(), _masters(), _notes_master_share_is_inert(), _rels_path(), _resolve() (+4 more)

### Community 63 - "RedliningValidator"
Cohesion: 0.25
Nodes (3): RedliningValidator, group(), text_of()

### Community 64 - "aggregate_benchmark.py"
Cohesion: 0.19
Nodes (6): aggregate_results(), calculate_stats(), generate_benchmark(), generate_markdown(), load_run_results(), main()

### Community 65 - "RedliningValidator"
Cohesion: 0.25
Nodes (3): RedliningValidator, group(), text_of()

### Community 66 - "test-guest-issuance-concurrency.mjs"
Cohesion: 0.17
Nodes (10): db, exports, fixtureDb, ipHash, secret, settings, limits, DEFAULT_GUEST_POLICY (+2 more)

### Community 67 - "webhook/route.ts"
Cohesion: 0.24
Nodes (12): customerId(), dateFromEpoch(), dynamic, fetchSubscription(), json(), POST(), RetryWebhook, runtime (+4 more)

### Community 68 - "CompareWorkspace"
Cohesion: 0.14
Nodes (5): dynamic, metadata, VerifyEmailPage(), CompareWorkspace(), VerifyEmailForm()

### Community 69 - "package_skill.py"
Cohesion: 0.21
Nodes (4): main(), package_skill(), should_exclude(), validate_skill()

### Community 70 - "anthropics-skills-docx/scripts/office/helpers/pptx_theme.py"
Cohesion: 0.29
Nodes (11): part_text(), find_shared_master_themes(), _is_inert(), live_shared_master_themes(), _masters(), _notes_master_share_is_inert(), _rels_path(), _resolve() (+3 more)

### Community 71 - "anthropics-skills-xlsx/scripts/office/helpers/pptx_theme.py"
Cohesion: 0.29
Nodes (11): part_text(), find_shared_master_themes(), _is_inert(), live_shared_master_themes(), _masters(), _notes_master_share_is_inert(), _rels_path(), _resolve() (+3 more)

### Community 72 - "scripts"
Cohesion: 0.15
Nodes (13): scripts, build, db:deploy, db:generate, db:migrate, db:seed-trial, db:validate, dev (+5 more)

### Community 73 - "auto-router.ts"
Cohesion: 0.23
Nodes (10): AutoBudget, AutoCandidate, AutoHistoryMessage, AutoProfile, AutoTask, classifyAutoTask(), hasRecordFlag(), modelSignals() (+2 more)

### Community 74 - "handleRequest"
Cohesion: 0.22
Nodes (11): bootstrapPage(), getNewestScreen(), handleRequest(), isAuthorized(), isFullDocument(), isRegularFileInsideContentDir(), parseCookies(), pathnameOf() (+3 more)

### Community 75 - "startServer"
Cohesion: 0.22
Nodes (9): broadcast(), computeAcceptKey(), decodeFrame(), encodeFrame(), handleMessage(), handleUpgrade(), isAllowedWebSocketOrigin(), startServer() (+1 more)

### Community 76 - "web"
Cohesion: 0.20
Nodes (11): context, target, migrate, build, condition, web, build, depends_on (+3 more)

### Community 77 - "index.ts"
Cohesion: 0.36
Nodes (5): getProviderApiKey(), hasProviderApiKey(), OllamaChatAdapter, PROVIDER_CREDENTIAL_ENVIRONMENT_KEYS, TextProviderKey

### Community 78 - "anthropics-skills-docx/scripts/office/helpers/pptx_chart.py"
Cohesion: 0.31
Nodes (8): _canonical_ids(), _check_chart_axis_references(), _check_stacked_label_positions(), _declared_axes(), _ext_lst_spans(), find_chart_problems(), _strip_ext_lst(), _undeclared_axes()

### Community 79 - "anthropics-skills-pptx/scripts/office/helpers/pptx_chart.py"
Cohesion: 0.31
Nodes (8): _canonical_ids(), _check_chart_axis_references(), _check_stacked_label_positions(), _declared_axes(), _ext_lst_spans(), find_chart_problems(), _strip_ext_lst(), _undeclared_axes()

### Community 80 - "layout.tsx"
Cohesion: 0.27
Nodes (7): inter, metadata, RootLayout(), getInitialTheme(), Theme, ThemeContext, ThemeProvider()

### Community 81 - "landing-page.tsx"
Cohesion: 0.27
Nodes (7): HomePage(), featureCards, LandingPage(), LogoMark(), navItems, plans, workflowSteps

### Community 82 - "anthropics-skills-xlsx/scripts/office/helpers/pptx_chart.py"
Cohesion: 0.36
Nodes (7): _canonical_ids(), _check_chart_axis_references(), _check_stacked_label_positions(), _declared_axes(), _ext_lst_spans(), _strip_ext_lst(), _undeclared_axes()

### Community 83 - "helper.js"
Cohesion: 0.42
Nodes (7): connect(), nextReconnectDelay(), reloadAfterRecovery(), sessionKey(), setStatus(), showTombstone(), websocketUrl()

### Community 84 - "maybeOpenBrowser"
Cohesion: 0.22
Nodes (8): browserLauncherForPlatform(), chmodOwnerOnly(), companionUrl(), generateToken(), initialToken(), maybeOpenBrowser(), onListen(), urlHostForHttp()

### Community 85 - "migrate"
Cohesion: 0.22
Nodes (8): condition, db, depends_on, restart, services, migrate, volumes, postgres_data

### Community 86 - "credential/route.ts"
Cohesion: 0.36
Nodes (8): authorize(), bodySchema, DELETE(), dynamic, jsonError(), providerNames, PUT(), runtime

### Community 87 - "render-graphs.js"
Cohesion: 0.39
Nodes (5): combineGraphs(), extractDotBlocks(), extractGraphBody(), main(), renderToSvg()

### Community 88 - "db"
Cohesion: 0.25
Nodes (8): environment, image, restart, volumes, POSTGRES_DB, POSTGRES_PASSWORD, POSTGRES_USER, db

### Community 89 - "test-database-integration.mjs"
Cohesion: 0.25
Nodes (3): parsed, pool, root

### Community 90 - "subscription-policy.test.mjs"
Cohesion: 0.25
Nodes (6): AssignablePlan, ManualSubscriptionInput, SubscriptionTarget, starterPlan, trialPlan, verifiedTarget

### Community 92 - "stop-server.sh"
Cohesion: 0.52
Nodes (6): command_has_server_id(), command_line_for_pid(), is_brainstorm_server(), mark_stopped(), read_expected_server_id(), stop-server.sh script

### Community 93 - "healthcheck"
Cohesion: 0.48
Nodes (7): healthcheck, interval, retries, start_period, test, timeout, healthcheck

### Community 94 - "environment"
Cohesion: 0.29
Nodes (7): DATABASE_URL, DIRECT_URL, OWNER_EMAIL, TRIAL_DURATION_DAYS, TRIAL_MODEL_IDS, TRIAL_TOKEN_ALLOWANCE, environment

### Community 95 - "extract-document.mjs"
Cohesion: 0.29
Nodes (4): yauzl@3.4.0, yauzl, formats, inspectArchive()

### Community 96 - "reset-password/page.tsx"
Cohesion: 0.38
Nodes (4): dynamic, metadata, ResetPasswordPage(), ResetPasswordForm()

### Community 97 - "signin/page.tsx"
Cohesion: 0.38
Nodes (3): dynamic, SignInPage(), SignInForm()

### Community 98 - "interface"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 99 - "interface"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 100 - "interface"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 101 - "interface"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 102 - "interface"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 103 - "interface"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 104 - "interface"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 105 - "interface"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 106 - "interface"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 107 - "interface"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 108 - "interface"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 109 - "interface"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 110 - "interface"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 111 - "interface"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 112 - "interface"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 113 - "interface"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 114 - "interface"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 115 - "interface"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 116 - "interface"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 117 - "interface"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 118 - "interface"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 119 - "interface"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 120 - "interface"
Cohesion: 0.33
Nodes (5): interface, display_name, short_description, policy, allow_implicit_invocation

### Community 121 - "test-local-registration-http.mjs"
Cohesion: 0.40
Nodes (5): jar, password, pool, post(), request()

### Community 122 - "forgot-password/page.tsx"
Cohesion: 0.47
Nodes (3): dynamic, ForgotPasswordPage(), RequestPasswordResetForm()

### Community 125 - "renderBranding"
Cohesion: 0.40
Nodes (5): brandMarkup(), escapeHtmlText(), renderBranding(), waitingPage(), wrapInFrame()

### Community 127 - "tailwindcss"
Cohesion: 0.40
Nodes (4): tailwindcss@3.3.2, tailwindcss@^3.3.2, tailwindcss, config

### Community 128 - "use-theme.ts"
Cohesion: 0.50
Nodes (4): Theme, useTheme(), setThemeValue(), toggleTheme()

### Community 136 - "interface"
Cohesion: 0.50
Nodes (3): interface, display_name, short_description

### Community 137 - "interface"
Cohesion: 0.50
Nodes (3): interface, display_name, short_description

### Community 138 - "interface"
Cohesion: 0.50
Nodes (3): interface, display_name, short_description

### Community 139 - "hitl-loop.template.sh"
Cohesion: 0.83
Nodes (3): capture(), hitl-loop.template.sh script, step()

### Community 140 - "interface"
Cohesion: 0.50
Nodes (3): interface, display_name, short_description

### Community 141 - "interface"
Cohesion: 0.50
Nodes (3): interface, display_name, short_description

### Community 142 - "interface"
Cohesion: 0.50
Nodes (3): interface, display_name, short_description

### Community 143 - "interface"
Cohesion: 0.50
Nodes (3): interface, display_name, short_description

### Community 144 - "interface"
Cohesion: 0.50
Nodes (3): interface, display_name, short_description

### Community 145 - "interface"
Cohesion: 0.50
Nodes (3): interface, display_name, short_description

### Community 146 - "interface"
Cohesion: 0.50
Nodes (3): interface, display_name, short_description

### Community 147 - "interface"
Cohesion: 0.50
Nodes (3): interface, display_name, short_description

### Community 148 - "interface"
Cohesion: 0.50
Nodes (3): interface, display_name, short_description

### Community 149 - "interface"
Cohesion: 0.50
Nodes (3): interface, display_name, short_description

### Community 150 - "interface"
Cohesion: 0.50
Nodes (3): interface, display_name, short_description

### Community 151 - "interface"
Cohesion: 0.50
Nodes (3): interface, display_name, short_description

### Community 153 - "prisma"
Cohesion: 0.50
Nodes (3): prisma@^7.10.1, commandArgs, prisma

## Knowledge Gaps
- **1 isolated node(s):** `RFC-6455`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1016 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **41 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `next` to `consumeRateLimit`, `api/chat/route.ts`, `getPrisma`, `package.json`, `isOwnerAccount`, `react`, `admin/page.tsx`, `test-pause-stream-integration.mjs`, `guest/compare/route.ts`, `chat-workspace.tsx`, `subscription/route.ts`, `[...nextauth]/route.ts`, `email.ts`, `verify-model.ts`, `plans/route.ts`, `assistant-message.tsx`, `webhook/route.ts`, `CompareWorkspace`, `layout.tsx`, `landing-page.tsx`, `credential/route.ts`, `reset-password/page.tsx`, `signin/page.tsx`, `forgot-password/page.tsx`?**
  _High betweenness centrality (0.038) - this node is a cross-community bridge._
- **What connects `RFC-6455` to the rest of the system?**
  _1 weakly-connected nodes found - possible missing edges._
- **Should `consumeRateLimit` be split into smaller, more focused modules?**
  _Cohesion score 0.05703599812996728 - nodes in this community are weakly interconnected._
- **Why does `react` connect `react` to `use-theme.ts`, `getPrisma`, `package.json`, `admin/page.tsx`, `test-pause-stream-integration.mjs`, `flagship-models.ts`, `next`, `chat-workspace.tsx`, `[...nextauth]/route.ts`, `chat-attachments.ts`, `email.ts`, `test-chat-markdown.mjs`, `assistant-message.tsx`, `test-guest-issuance-concurrency.mjs`, `CompareWorkspace`, `layout.tsx`, `landing-page.tsx`, `reset-password/page.tsx`, `signin/page.tsx`, `forgot-password/page.tsx`?**
  _High betweenness centrality (0.014) - this node is a cross-community bridge._
- **Should `ref_node_assert` be split into smaller, more focused modules?**
  _Cohesion score 0.05388151174668029 - nodes in this community are weakly interconnected._
- **Why does `CompareWorkspace()` connect `CompareWorkspace` to `isOwnerAccount`, `react`, `flagship-models.ts`?**
  _High betweenness centrality (0.011) - this node is a cross-community bridge._
- **Should `prefix_diff.py` be split into smaller, more focused modules?**
  _Cohesion score 0.05228105228105228 - nodes in this community are weakly interconnected._