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
