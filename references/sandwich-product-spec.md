# Sandwich Forge — Product Spec
*Last updated: 2026-08-30*

---

## What Sandwich Is

An agentic boilerplate forge. A wizard captures your stack and feature choices → a 6-agent crew (Architect, Security preflight, Backend, Frontend, QA, Security gate) runs real LLM calls to scaffold a production-ready repo → HITL gate for your approval → GitHub push or ZIP download.

---

## Current Status (Phase 1 — Live on PVE)

Running at `http://100.77.81.118:3000`. Auth: JWT. DB: MariaDB. LLM: Anthropic claude-sonnet-4-6.

**What works:**
- ✅ Wizard (Mode → Stack → Features → Packages → Crew → Review → Build → Done)
- ✅ Existing App mode (scan a repo, fill the gaps)
- ✅ 6-agent crew running real LLM calls
- ✅ HITL gate with Telegram approve/reject links
- ✅ Recovery system (retry, quarantine, continue)
- ✅ Build console streaming live
- ✅ ZIP download on Done screen
- ✅ GitHub repo creation from Done screen
- ✅ Wizard state persists across mobile app-switching (localStorage)
- ✅ Biambient (Human | Both | AI toggle, same surface)

**Known gaps (active bugs):**
- ⚠️ Backend agent returns empty object — JSON schema mismatch with LLM output
- ⚠️ Finalizing stage quarantines when backend output is empty — cascades from above
- ⚠️ "undefined is ready" — projectName not threaded to final success message
- ⚠️ Build output screen needs copy-to-clipboard button on logs

---

## Three LLM Concepts (Clarified)

### 1. Build LLM (Sandwich's crew)
The model Sandwich uses to run the 6-agent crew during the build.
- Configured in: **Sandwich Settings cog** (top right)
- Options: Anthropic Claude, OpenAI GPT-4o/o3, Google Gemini, Ollama (local)
- Already working. Not visible in the wizard.

### 2. App LLM (the built app's runtime AI)
The model the *generated app* uses at runtime for its own AI features.
- Configured in: **Wizard Step — Stack → Model Gateway layer** (currently in wizard but needs to be clearly separate from Build LLM)
- Wired into the generated repo's `.env.example` as `LLM_PROVIDER`, `ANTHROPIC_API_KEY`, etc.
- Supports BYOK (user pastes their own key into the generated app's admin panel)
- **Status: Parked** — needs Van to design admin panel / BYOK templates first

### 3. BYOK Admin Panel in generated apps
Optional module Van selects during wizard. Templates for:
- Admin portal
- LLM BYOK connector (user pastes key, gets health check)
- Email connector (Resend, SendGrid)
- Social connectors (OAuth — GitHub, Google)
- API key manager
- "House door handles" — things users notice are missing, not there

*Van is designing mockups first. We'll add these as Sandwich recipe components later.*

---

## Phase 1 Remaining (to complete before Phase 2)

### UX Issues — found during Test Build #1 (2026-08-30)

1. **No "View current build" button** — no way to jump to an active build from the gallery/home screen
1a. **No way back to a build if you lose the screen** — if mobile app-switches or page reloads mid-build, the build continues server-side but there's no recovery path to reconnect to the console view
2. **No History button in the nav** — `/history` route exists but there's no button to reach it; only accessible by typing the URL directly
3. **History tiles don't click through** — tapping a build card in History does nothing; no detail view, no logs, no download
4. **No export / share / preview functions** — Done screen has Download ZIP but no share link, no hosted preview, no "open in browser" for the generated app
5. **No copy log text / save log text** — build console output can't be copied or saved; scrolls away and is lost
6. **No pause and save progress** — mid-recipe: can't save a half-filled wizard and come back; mid-build: can't pause a running build and resume later

### P1a — Fix backend agent (BLOCKER)
The backend LLM call returns empty `{}` because the JSON schema validation is failing.
The prompt is asking for too much in one call — needs to be split or the schema relaxed.

**Fix:** Read `getBackendPrompt()` in `forge.ts`, check what the schema requires vs what Claude is returning. Either relax `additionalProperties: false` or split into smaller calls.

### P1b — Fix finalizing stage (depends on P1a)
Finalizing quarantines because it receives empty backend output. Once P1a is fixed this should self-resolve.

### P1c — Fix "undefined is ready"
The success message on the Done screen uses `config.projectName` which isn't threaded through correctly.

### P1d — Copy button on build log
Quick UI fix — copy-to-clipboard on the build console output.

### P1e — Setup checklist on Done screen
After a build, show a card per service the user picked with:
- What to create (Neon account, Clerk account, etc.)
- Direct link to signup page
- Which env var to fill in
- Pre-filled `.env.example` already in the ZIP

---

## Phase 2 (after first full successful build)

Full spec: `/workspace/sandwich-forge/references/phase-2-roadmap.md`

**Summary:**
- Target Platform layer (Web / Desktop / Mobile / API)
- Multi-platform with "primary + saved recipes" pattern
- Desktop: Electron+React, Tauri+Svelte
- Mobile: Flutter, Expo, SwiftUI
- Go in API row (Gin, Chi, Fiber)
- Session persistence improvements
- Better build error notifications
- User profile admin panel
- LLM model list kept current

---

## Phase 3 (Connect step — before-build service connector)

Between Review (Step 5) and Build (Step 6), add **Step 5.5 — Connect**.

For each service the user picked in their recipe, show a connection card:

| Service | What's needed | Source |
|---|---|---|
| Build LLM | API key | Already in Sandwich Settings — auto-pulled |
| App LLM (BYOK) | API key for the built app's runtime | User pastes — goes into generated `.env.example` |
| Sandwich GitHub (internal) | PAT with `repo` scope | Already in Sandwich `.env` — auto-pulled |
| User's GitHub | Optional PAT | User pastes — repo created in their account |
| Auth provider | API key / redirect URI | User pastes |
| Database | Connection string / OAuth | User pastes or OAuth login |
| Payments | Secret key | User pastes |
| Email | API key | User pastes |

**GitHub destination — two options:**
1. **Sandwich's account** (whitequeen-nz) — default, repo created there, URL handed to user
2. **User's account** — user pastes a PAT with `repo` scope, repo created in their account

**Status:** Parked until Phase 1 bugs fixed and first full build completes.

---

## Architecture Notes

### How the crew works
```
Wizard → forge.start() →
  Architect (plan 89 files, version matrix, CLAUDE.md, AGENTS.md, .mcp.json)
  Security preflight (OWASP audit, CVE check, licence scan)
  [QA peer review of Architect]
  Backend (generate server files, migrations, env vars)
  [QA peer review of Backend — HITL escalation if empty output]
  Frontend (generate client files, components, pages)
  [QA peer review of Frontend]
  DevOps (Dockerfile, CI/CD, deploy config)
  QA final (test plan, validation contract)
  [HITL gate — Telegram notification with approve/reject links]
  Security final gate
  GitHub repo creation / ZIP download
```

### Recovery system
Every agent stage has:
- `withRetry` — 3 attempts with exponential backoff (9s, 12s, 23s)
- `quarantineStage` — if all retries fail, quarantine and continue with fallback output
- `escalateToHITL` — human approval required before continuing
- `_recovery_report` — full audit of what failed and how it was handled

### File assembly
Generated files come from two sources:
1. `outputGeneratedFiles` on the build record (CLAUDE.md, AGENTS.md, .mcp.json)
2. Agent success log `metadata.output.files[]` (all agent-generated source files)

The ZIP download (`GET /api/download/:buildId`) merges both sources.

---

## Key Files

| File | Purpose |
|---|---|
| `server/routers/forge.ts` | The entire build orchestration — 2000+ lines |
| `server/_core/notification.ts` | Telegram HITL notifications |
| `server/_core/hitl.ts` | GET /api/hitl/approve — tap from Telegram |
| `server/_core/download.ts` | GET /api/download/:buildId — ZIP stream |
| `server/_core/context.ts` | tRPC context — auth adapter |
| `server/_core/cookies.ts` | Session cookie options |
| `client/src/lib/wizardData.ts` | All wizard options (stack tiles) |
| `client/src/contexts/WizardContext.tsx` | Wizard state + localStorage persistence |
| `client/src/pages/wizard/Step7Done.tsx` | Done screen — download, repo creation |
| `references/self-hosting-gotchas.md` | Lessons from Test Build #1 |
| `references/phase-2-roadmap.md` | Phase 2 feature list |
| `references/auth-roadmap.md` | OAuth upgrade path |

---

## Self-Hosting Quick Start

```bash
# MariaDB
docker run -d --name sandwich-mariadb --restart unless-stopped \
  --security-opt apparmor=unconfined \
  -e MYSQL_ROOT_PASSWORD=... -e MYSQL_DATABASE=sandwich \
  -e MYSQL_USER=sandwich -e MYSQL_PASSWORD=... \
  -p 3306:3306 mariadb:11

# Clone + setup
gh repo clone whitequeen-nz/sandwich-forge /workspace/sandwich-forge
cd /workspace/sandwich-forge
pnpm install
cp .env.example .env
# Fill in .env with sed (write_file redacts secrets)
node_modules/.bin/drizzle-kit push
pnpm dev
# → http://localhost:3000
```

See `references/self-hosting-gotchas.md` for the full pitfall list.
