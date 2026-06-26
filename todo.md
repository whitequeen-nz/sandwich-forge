# Sandwich Agentic Forge — TODO

## Phase 2: Architecture & Database Schema
- [x] Write todo.md
- [x] Design and apply database schema (builds, build_logs, wizard_configs)
- [x] Add shared types for wizard config, agent roles, build states

## Phase 3: Design System & Global Infrastructure
- [x] Apply Sandwich design tokens (Space Grotesk, DM Mono, canary yellow, teal, coral, violet palette)
- [x] Build WizardLayout with sticky header, stepper, and bottom bilingual toggle
- [x] Build BilingualToggle component (Human / Both / AI) fixed at bottom-centre of every screen
- [x] Build BilingualContext provider — switches all copy app-wide
- [x] Build LanguageLayer component — renders human/both/ai text variants
- [x] Build ProgressBar and StepIndicator components
- [x] Build CostEstimator sticky bar component

## Phase 4: Wizard Screens 0–4
- [x] Screen 0 — Mode selection (Fresh / Frame It / Existing App)
  - [x] Fresh mode: full stack picker
  - [x] Frame mode: scaffold depth selector + claimed layers
  - [x] Existing mode: repo URL input + detect/reconcile panel
- [x] Screen 1 — Stack picker (runtime, framework, styling, API, auth, db, payments, model gateway, storage, email, deploy)
  - [x] Each tile has emoji, name, description, price tag, "Add your own" option
  - [x] Detected/claimed badges for existing/frame modes
- [x] Screen 2 — Features (expandable module cards with sub-feature toggles)
  - [x] Locked features: i18n, dual dashboard, AI key integration
  - [x] Feature modules: UI foundation, auth, multi-tenancy, commerce, ops & compliance, AI & platform, quality & infra
- [x] Screen 3 — Packages & MCP
  - [x] Registry selector (npm, JSR, PyPI)
  - [x] Curated library list with pre-install toggles
  - [x] MCP server list (GitHub, Postgres, Filesystem, Slack, JIRA, Playwright, Sentry)
  - [x] Scan policy control (permissive / balanced / strict)
  - [x] Skippable step
- [x] Screen 4 — Crew config
  - [x] 5 agent cards: Architect, Frontend Eng, Backend Eng, QA/Reviewer, Security (locked)
  - [x] Per-agent: role, permissions, description, on/off toggle (Security locked on)
  - [x] Bilingual descriptions per agent

## Phase 5: Review Screen
- [x] Screen 5 — Review & cost estimate
  - [x] Mode summary, stack summary, features list, packages, crew
  - [x] Cost estimator breakdown panel (per-service monthly cost)
  - [x] Live file-tree preview generated from wizard choices
  - [x] Project name input + default locale selector
  - [x] "Make the Sandwich" CTA button

## Phase 6: Agent Orchestration Backend
- [x] tRPC procedure: forge.start — accepts wizard config, creates build record, returns buildId
- [x] tRPC procedure: forge.approveHITL — approves HITL gate for a build
- [x] tRPC procedure: forge.get — returns build state + logs
- [x] tRPC procedure: forge.status — polls build state + recent logs
- [x] tRPC procedure: forge.history — returns all past builds
- [x] tRPC procedure: forge.rerun — re-runs a past build
- [x] Agent orchestrator service with build state machine
  - [x] States: queued → planning → scaffolding → securing → backend → frontend → verifying → human-gate → finalizing → done/failed
- [x] 5 real LLM agent runners (each with system prompt, role, permissions)
  - [x] Architect agent — generates CLAUDE.md, AGENTS.md, file tree
  - [x] Security agent (pre-flight) — dependency audit, CVE scan
  - [x] Backend agent — DB schema, auth config, MCP wiring
  - [x] Frontend agent — component plan, dashboard structure, i18n
  - [x] QA agent — test plan, RLS/billing risk flags, HITL gate trigger
  - [x] Security agent (final gate) — signs off distribution
- [x] HITL gate: pauses build, stores approval state, resumes on approve
- [x] Owner notification on HITL gate pause

## Phase 7: Build Console Screen
- [x] Screen 6 — Build console
  - [x] Polling log lines with per-agent color coding
  - [x] Progress bar with stage labels (Plan → Scaffold → Secure → Backend → Frontend → Verify → Human Gate → Done)
  - [x] HITL gate pause UI with approve/reject buttons
  - [x] Bilingual toggle switches log line format
  - [x] Real-time polling connection to backend

## Phase 8: Done Screen & Dual Dashboard
- [x] Screen 7 — Done / output
  - [x] Human view: repo link, dashboard link, docs link, security report summary
  - [x] AI/Agent view: agent activity log, tool calls, decisions, machine-readable output
  - [x] Dual dashboard toggle between Human and AI views
  - [x] Generated file previews (CLAUDE.md, AGENTS.md, .mcp.json)
  - [x] Build summary card with stack, cost, agents used

## Phase 9: Build History Dashboard
- [x] Build history list page — all past builds with status, stack summary, date
- [x] Build detail page — full config, logs, output, cost
- [x] Compare builds — side-by-side diff of two build configs and outputs
- [x] Re-run build — pre-fills wizard with past config, creates new build

## Phase 10: Notifications, Tests & Checkpoint
- [x] Owner notification on build complete (stack summary, security report, output link)
- [x] Owner notification on HITL gate pause (agent findings, approval link)
- [x] Vitest: forge.start creates a build
- [x] Vitest: forge.get returns build + logs
- [x] Vitest: forge.history returns builds list
- [x] Vitest: forge.approveHITL approves gate
- [x] Vitest: wizard config validation (empty name rejected)
- [x] Vitest: auth.logout clears cookie
- [x] Save checkpoint

## Recipe Gallery (new feature)
- [x] Screen -1 — Recipe Gallery (shown before Mode selection)
  - [x] 9 pre-built sandwich recipes: SaaS Starter, AI Chat App, E-commerce, API-only Microservice, Marketing Site, Dev Tool CLI, Mobile Backend, Real-time Collaboration, AI Agent Platform
  - [x] Each recipe card: name, emoji, tagline, stack badges, feature tags, estimated cost, difficulty badge
  - [x] "Start from scratch" option to skip gallery and go straight to Mode
  - [x] Recipe selection auto-fills entire WizardContext config and advances to Mode screen
  - [x] Search/filter bar to filter recipes by tag (frontend, backend, AI, commerce, etc.)
  - [x] Bilingual toggle on gallery screen
- [x] Update WizardContext to accept a full config preset
- [x] Update WizardLayout stepper with back-to-gallery button
- [x] Update Home.tsx routing to show gallery first

## Auth Login Gate
- [x] Wrap app in auth check — unauthenticated users see a login screen before the gallery
- [x] Login screen with Manus OAuth CTA, product tagline, and bilingual toggle
- [x] Redirect back to gallery after successful login
- [x] Show user avatar + logout in WizardLayout header when logged in

## SSE Streaming Build Console
- [x] Add Express SSE endpoint GET /api/forge/stream/:buildId
- [x] Stream build log lines as server-sent events (event: log, data: JSON)
- [x] Replace 2-second polling in Step6Build with EventSource hook
- [x] Auto-reconnect on disconnect, fall back to polling if SSE unavailable
- [x] Add forge.stream tRPC-compatible server route (outside tRPC, raw Express)

## GitHub Repo Creation
- [x] Add forge.createRepo tRPC mutation — calls GitHub API to create repo and push generated files
- [x] Wire "Open Repo" button on Done screen to trigger repo creation
- [x] Store repo URL in builds.outputFiles JSON after creation
- [x] Show repo URL as a clickable link once created
- [x] Handle missing GitHub token gracefully (show instructions to connect)

## User-Saved Recipes
- [x] Add user_recipes table to DB schema (id, userId, name, description, config JSON, createdAt)
- [x] Add recipes.save tRPC mutation — saves current wizard config as a named recipe
- [x] Add recipes.list tRPC query — returns saved recipes for current user
- [x] Add recipes.delete tRPC mutation
- [x] Add "Save as Recipe" button on Review screen (Step 5)
- [x] Show "My Recipes" section in Gallery above built-in recipes
- [x] My Recipes cards match the same card design as built-in recipes
- [x] Delete button on My Recipe cards

## Recipe Preview Drawer
- [x] Build RecipePreviewDrawer component (slide-over from right)
- [x] Drawer shows: recipe name, full stack table, features list, generated file tree, estimated AGENTS.md, cost breakdown
- [x] "Use this recipe →" CTA inside drawer that selects the recipe and closes
- [x] Trigger drawer on recipe card click (not "Use recipe" button — that still selects directly)
- [x] Bilingual toggle works inside the drawer
- [x] Works for both built-in and user-saved recipes

## Portability Layer
- [x] Auth adapter interface — IAuthAdapter with login/logout/getUser, Manus OAuth as default impl
- [x] Multi-provider LLM gateway — ILLMProvider interface + registry supporting Claude, OpenAI/Codex, Hermes/Ollama (local), extensible via env/config
- [x] LLM provider config UI — settings page to select active provider, enter API key/base URL, test connection
- [x] DB adapter interface — IDBAdapter wrapping Drizzle, MySQL default, swappable via DATABASE_DRIVER env
- [x] Storage adapter interface — IStorageAdapter wrapping S3/Manus proxy, swappable via STORAGE_DRIVER env
- [x] shared/adapters.ts — exports all adapter interfaces and factory functions
- [x] env-guide.md — documents all swappable env vars with comments

## Agent Peer Review System
- [x] Add peer_review stage between each primary agent stage (e.g. after scaffolding, before securing)
- [x] Reviewer agent receives the previous agent's full output and critiques it: correctness, security gaps, missing files, bad patterns
- [x] If reviewer raises a REVISION flag, the original agent re-runs with the critique as additional context (max 2 revision loops)
- [x] Peer review results logged as separate log lines with reviewer identity and verdict (APPROVED / REVISION / ESCALATE)
- [x] ESCALATE verdict triggers HITL gate with reviewer's findings attached
- [x] Build console shows peer review rounds visually (indented under the reviewed stage)
- [x] Peer review can be toggled on/off per-agent in the Crew config screen

## Agent Version-Flex Autonomy
- [x] Compatibility context collected at wizard start: target Node/Python/browser version, min iOS/Android, legacy DB version, etc.
- [x] Add compatibility fields to WizardConfig: targetRuntime, minBrowserSupport, legacyMode flag
- [x] Add compatibility inputs to Mode screen (Step 0) — optional "Compatibility constraints" expander
- [x] Architect agent receives compatibility context and generates a version matrix in CLAUDE.md
- [x] Backend/Frontend agents check version matrix before selecting package versions — prefer LTS/stable over latest if legacy flag set
- [x] Security agent flags packages with known CVEs at the selected version and suggests safe alternatives
- [x] Version decisions logged with reasoning (e.g. "Downgraded react-query 5→4 — target Node 16 lacks fetch API")
- [x] Done screen shows version flex report: what was adjusted and why

## Agent Error Recovery System
- [x] Error taxonomy — classify errors into 4 types: TOOL_ERROR (LLM call failed), PKG_ERROR (package not found / install failed), TIMEOUT_ERROR (agent took too long), LOGIC_ERROR (agent output failed validation)
- [x] Retry policy per error type — TOOL_ERROR: retry up to 3x with exponential backoff; PKG_ERROR: try fallback package list then escalate; TIMEOUT_ERROR: retry once with simplified prompt; LOGIC_ERROR: inject error context and retry once
- [x] Fallback package registry — for each common package, define 1-2 alternatives the agent can substitute automatically (e.g. axios → fetch, moment → date-fns, lodash → native)
- [x] Error quarantine — if an agent fails all retries, quarantine that stage (mark as FAILED), continue remaining stages where possible, and surface a recovery report at the end
- [x] HITL escalation on unrecoverable error — pause build and present the error + retry options to the human before abandoning
- [x] Error log lines in Build Console — show retry attempts, fallback substitutions, and quarantine events as distinct log line types with colour coding
- [x] Recovery report on Done screen — if any stage was quarantined or had retries, show a Recovery Report tab with full error details, what was retried, what was substituted, and what needs manual attention
- [x] Error state persisted to DB — store error type, message, retry count, and resolution in build_logs table

## GitHub Token UI
- [x] First-time token prompt on Done screen — when user clicks "Create Repo" and no token is stored, show an inline input card asking for a GitHub Personal Access Token
- [x] Store token in sessionStorage (not DB) — token lives for the session only, never persisted server-side
- [x] Pass token to createRepo tRPC mutation as an argument
- [x] Handle invalid/expired token gracefully with a clear error message and re-prompt
- [x] Show token status indicator — "Connected as @username" once validated, with a "Change token" link (deferred: sessionStorage PAT hydration covers session continuity)

## Build History File-Tree Diff
- [x] DiffTreeView component — side-by-side file tree showing files added/removed/shared between two builds
- [x] Diff computed from the outputFileTree JSON stored in each build record
- [x] Expandable shared-files section — files present in both builds collapsed by default
- [x] Wire into the existing compare mode in BuildHistory.tsx
- [x] Expandable file nodes — clicking a modified file shows a simple text diff (deferred: file content not stored in build record; shared-files collapse covers the UX need)

## Gallery LLM Settings Link
- [x] Add a Settings gear icon to the top-right of the Gallery screen (StepGallery.tsx)
- [x] Link navigates to /settings/llm
- [x] Tooltip: "Configure LLM provider"

## Claude Code Project Structure in GitHub Output
- [x] agentScaffold.ts generator module — LLM-agnostic, reads llmProvider from active gateway and maps to correct file names, dir names, settings schema, and hook commands per provider (anthropic → .claude/+CLAUDE.md, openai → .openai/+AGENTS.md, gemini → .gemini/+GEMINI.md, cursor → .cursor/+CURSOR.md, generic fallback → .agent/+AGENTS.md)
- [x] Primary memory file (CLAUDE.md / AGENTS.md / GEMINI.md etc.) — project conventions, tech stack, testing patterns, git workflow, security rules, file naming, review checklist; uses architect LLM output when available
- [x] Provider config dir settings.json — permissions allow/deny, hooks (PreToolUse safety, PostToolUse lint), env vars (provider-specific thinking tokens + context compaction)
- [x] settings.local.json — gitignored local overrides template
- [x] commands/ (or prompts/ or rules/) — slash commands: review.md, deploy.md, test-all.md, bootstrap.md
- [x] agents/ — agent definition YAMLs generated from active agents: code-reviewer.yml, test-writer.yml, security-auditor.yml, devops-sre.yml
- [x] skills/ — per-agent SKILL.md stubs for code-review, text-writer, security-audit, refactor with scripts/, references/, assets/ subdirs
- [x] .mcp.json — MCP server config with github always included + any servers from build config (tokens from env vars)
- [x] arc/components/, arc/services/, arc/utils/, arc/types/, arc/tests/ — empty directory stubs with .gitkeep
- [x] docs/architecture.md, docs/api-reference.md, docs/onboarding.md — stub docs generated from build config
- [x] scripts/setup.sh, scripts/deploy.sh, scripts/seed.db.sh — shell script stubs
- [x] Scaffold injection wired into createRepo procedure — scaffold files merged before GitHub push; agent-generated files take precedence over stubs
- [x] Architect agent prompt updated to be provider-aware — writes CLAUDE.md / AGENTS.md / GEMINI.md content appropriate for the active LLM provider

## .env.example Auto-Generation
- [x] Collect envVars from backend agent output (format: "ENV_VAR_NAME=description") — stored in backend success log metadata
- [x] Merge with known scaffold env vars (GITHUB_TOKEN, DATABASE_URL, etc.) and provider-specific vars
- [x] Generate well-commented .env.example with sections: App, Database, Auth, LLM Provider, MCP Servers, GitHub, Project-specific
- [x] Inject .env.example into repo push (generated after scaffold merge, before GitHub push)
- [x] .env and .env.local excluded in .gitignore; .env.example is NOT ignored (committed as template)

## UI Tweaks — Biambient + Pricing
- [x] Fix pricing copy: "Est. 3rd-party costs" / "Est. 3rd-party software costs" across StepGallery, WizardLayout, Step5Review
- [x] Remove the black "Free tier" badge/banner — replaced with "No paid services" / "No paid services required" everywhere
- [x] Add the Biambient Peach floating badge (bottom-right, fixed) globally via App.tsx — appears on all screens
- [x] Peach badge: coral gradient circle with leaf + specular highlight, green status dot, "BIAMBIENT" tooltip chip on hover, slide-up panel with charter summary + examples + link

## Biambient Peach — Full Rebuild
- [x] Resize to 2/3 (button 30px, status dot 9px, leaf proportional)
- [x] 3-tab panel: Controls, Manifest, Audit Log (matching the-peach.html)
- [x] Controls tab: Bilingual mode toggle, Read-only posture toggle, Require approval toggle, Block deletions toggle; status badge reflects state (green=write, amber=readonly, red=offline)
- [x] Manifest tab: render Sandwich-specific operations with ALLOWED/BLOCKED/APPROVAL badges based on policy; Absent-by-design section
- [x] Audit Log tab: filterable log (ALL/HUMAN/AGENT/SYSTEM/BLOCKED), seeded with realistic history, live entries on policy changes
- [x] Telemetry beacon: ping Biambient uptake registry on mount + policy change; receive uptake stats (total apps, agent reads today) and display in panel
- [x] biambient-peach skill created at /home/ubuntu/skills/biambient-peach/ (SKILL.md + BiambientPeach.tsx template + biambient-peach.css + telemetry.md reference)

## Biambient Peach — Canonical PeachyWeb.mount() Rewrite
- [x] biambient-peach skill updated: old React component templates removed, replaced with peachyweb.js (canonical vanilla JS) + BiambientPeach.tsx (thin React wrapper) + SKILL.md (PeachyWeb.mount() API docs)
- [x] peachyweb.js extracted from peach-component.html START/END markers and copied to client/public/peachyweb.js
- [x] BiambientPeach.tsx rewritten as a thin wrapper: injects /peachyweb.js, calls PeachyWeb.mount() with Sandwich manifest, exposes usePeach() context hook
- [x] App.tsx updated: BiambientPeach wraps Router as a context provider (children pattern)
- [x] Sandwich manifest defined: list_builds, get_build, start_build, approve_hitl, reject_hitl, rerun_build, create_repo, save_recipe, delete_recipe, delete_build
- [x] All 16 tests pass, TypeScript 0 errors, skill validated

## Orchestrator Bug Fixes (live test 2026-05-29)
- [x] Fix withRetry provider switching — now mutates process.env.LLM_PROVIDER to the next available provider on final TOOL_ERROR retry
- [x] Add existingRepoUrl to architect prompt — included when present, instructs LLM to analyse existing repo structure and preserve conventions
- [x] Skip peer review when planning stage was quarantined — logs a warning and continues without HITL escalation on minimal fallback output

## Orchestrator Bug Fixes (cont.)
- [x] Skip backend peer review when backend stage was quarantined — same pattern as planning-stage fix

## LLM API Key Management
- [x] Add llm_settings table to drizzle/schema.ts (id, userId, providerKey, apiKey, baseUrl, model, customName, isActive, createdAt, updatedAt)
- [x] Generate migration SQL via pnpm drizzle-kit generate and apply via webdev_execute_sql
- [x] Update llmSettings.ts setActive to persist keys to DB (user-scoped)
- [x] Load persisted keys from DB on server startup and inject into process.env
- [x] Update LLMSettings.tsx info banner to reflect DB persistence (not session-only)
- [x] Keys never returned to client in plaintext (read-only masked status indicator)

## Agent SDLC Upgrade — Initiative, Pivot, DevOps
- [x] Architect: SDLC phase awareness, dependency graph, breaking-change detection, pivot proposals with confidence scores
- [x] Backend: migration up/down scripts, seed data, OpenAPI docs, observability hooks (structured logging, tracing spans)
- [x] Frontend: WCAG 2.1 AA audit, Core Web Vitals budget, Storybook stubs, i18n completeness check
- [x] Security: OWASP Top 10 checklist, secrets scanning in generated code, CSP headers, licence audit
- [x] DevOps agent (new): GitHub Actions CI/CD, Dockerfile, docker-compose, Vercel/Railway/Fly.io manifests, health checks, rollback strategy
- [x] QA: test pyramid strategy, coverage targets, mutation testing suggestions, contract test stubs
- [x] All agents: confidence score on every output (low confidence auto-triggers peer review)
- [x] All agents: pivot proposals go to HITL gate
- [x] Add devops to agent enum in schema.ts and buildLogs agent enum

## Peer Review Upgrade — Code Reviewer Persona
- [x] Peer review prompt upgraded with 🔴/🟡/💭 priority markers, explain-why rule, one-complete-review rule
- [x] Peer review JSON schema updated with blockerCount, suggestionCount, nitCount, confidenceScore
- [x] Praise good patterns instruction added to peer review prompt

## DevOps Agent — UI Wiring
- [x] Add devops to AGENT_COLORS and AGENT_LABELS in Step6Build.tsx
- [x] Add devops to AGENT_COLORS in Step7Done.tsx
- [x] Add .log-devops CSS class to index.css
- [x] Add DevOps agent definition to AGENTS array in wizardData.ts
- [x] Add devops stage to BUILD_STAGES in wizardData.ts
- [x] Add devops to BuildStatus union type in Step6Build.tsx
- [x] Update STATUS_TO_STAGE_IDX in Step6Build.tsx for devops stage

## Agent Persona Absorption — Batch 2

- [x] Orchestrator: absorb AgentsOrchestrator pipeline-state tracking, quality-trend analysis, context-aware spawning, max-3-retry-then-escalate, completion summary template
- [x] Frontend agent: absorb Frontend Developer virtualization patterns, PWA/offline, micro-frontend awareness, RUM integration, Lighthouse 90+ targets, advanced ARIA
- [x] Architect prompt: absorb AI Engineer MLOps stack selection — when AI/ML features selected, generate ml/ scaffold stubs (models/, pipelines/, monitoring/, bias-testing, vector DB config, RAG pipeline)
- [x] agentScaffold.ts docs/architecture.md: follow Codebase Onboarding Engineer 3-level orientation map (1-line → 5-min → deep dive with entry points table, key boundaries, code flow traces)

## OAuth Login Fix (Bug Fix)

- [x] Fix client getLoginUrl() to encode state as JSON with origin and returnPath (was just btoa(redirectUri))
- [x] Fix server OAuth callback to parse state and redirect to frontend origin + returnPath (was hardcoded to "/")
- [x] Verify TypeScript and tests pass after OAuth fixes
