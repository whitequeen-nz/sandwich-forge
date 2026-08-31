# The Box — Fresh-mode output spec

*Drafted 2026-08-31 (NZT). Vanessa + Ferris. Spec only — no UI work in this file.*

Sandwich from-scratch does **not** invent a product. It forges **the box**: a full-stack, fully wired, best-practice repo a builder can point a designer, an LLM, or their own hands at to finish *their* app.

---

## One-line promise

> In about an hour of autonomous crew time, you get a clean, deterministic, nothing-missing full-stack box — enterprise-ready as we add higher-grade stack tiles — and you know what’s in it because the recipe said so.

---

## What the box is

The output of **Fresh / start from scratch** after Review → Build.

A runnable repository that already contains everything a serious app needs *except* the unique look and the unique verbs of this idea:

- Chosen **stack** (runtime, framework, auth, db, payments, storage, email, deploy)
- Chosen **features** (auth flows, dual dashboard, vault, etc.)
- **The Sauce** door handles (admin, login, profile, legal, sessions, BYOK tab, errors…)
- Typed routes, env stubs, CI-shaped files, `CLAUDE.md` / `AGENTS.md`, 4-branch layout
- Security preflight + HITL already run
- ZIP and/or GitHub repo on Done

The rooms are labelled. The plumbing works. The door handles are on the doors.

It is **not** a unique product UI. It is **not** “Sandwich guessed your app.”

---

## What the box is not

- Not a seventh agent that “just designs something”
- Not a rebuild of someone else’s screens (that’s Existing / Frame It)
- Not Sandwich-yellow forever — Design System in The Sauce is how the box sheds our brand; skip it and they get our defaults, which we treat as a failure of the empty-state, not a style
- Not a substitute for the builder’s idea. The idea arrives in pass two

---

## Why this is the product

Builders waste weeks on the unglamorous half: auth, admin, env, deploy, legal, sessions, “where does the API key go.” Sandwich does that half **the same way every time**, so nothing is quietly missing.

They then spend their taste on the half that actually is the app.

That’s the fence. Deterministic recipe in → same grade of box out. An hour, autonomous, HITL only where money / secrets / public words / network placement would otherwise be implied.

---

## The hour

Wizard (recipe) is human time — minutes, not the hour.

The hour is **crew time**: Architect → scaffold → security → backend → frontend → devops → verify → HITL → finalise. Pause / Play / Save / Stop exist so they can walk away. View current build + Home so they can come back.

“Autonomous” means the crew runs without the builder babysitting every token. It does **not** mean Sandwich invents screens they didn’t ask for.

---

## Two planes (do not collapse)

1. **Build LLM** — who Sandwich’s crew is (Settings). Claude today. Not in the wizard.
2. **App LLM** — who the *box* talks to at runtime (stack Model Gateway + Sauce BYOK tab). May be Gemini, local, whatever.

A Fresh box must ship both clearly (`.env.example`, admin BYOK stub). Pass two (Existing scan) must *read* the app LLM, not stamp the build LLM onto it.

---

## What happens next (the intended loop)

1. Builder has an idea. Runs Fresh. Gets the box.
2. They point **their designer, their LLM, Vdesk, Claude Code, a CIH, a half-repo** at that box.
3. Unique screens and functions land **in the box**, not in a fork that throws the plumbing away.
4. Optional second Sandwich pass: **Frame It** or **Existing App** with a **real deep scan** (Manus overnight work — pull when Van says done). Preservation-first: gaps only, diff not replace. Hard no: rebuild from scratch.

Empty-state copy for Fresh Done (when we write UI):

> You have the box. Bring a screen, a repo, or a design.md — then we wire *your* app without overwriting it.

---

## Completeness bar (“nothing missing”)

A Fresh box is complete when a stranger could open it and find:

- Auth (or an explicit skip)
- App shell + error/empty states
- Admin / profile / sessions if Sauce said so
- API/env/contract stubs matching the stack tiles
- Deploy target files matching the Deploy tile
- Secrets only as names, never values
- `dev` / `staging` / `production` / `backup` branches in the generated repo (Suez Canal — engine writes `dev`)
- A file tree the builder can hand to another LLM as context

If a tile was selected, it has a home in the repo. If it was skipped, the skip is visible (no fake `$0` paid services, no silent omit).

---

## Enterprise-ready (later tiles, same box)

The box shape does not change. The stack row grows.

Parked higher-grade options (Phase 2+, not this draft’s build):

- **FastAPI** as a first-class framework tile when Runtime = Python (today Python is a runtime desc only)
- Docker Compose (local + prod-like)
- Kubernetes manifests (deploy tile, not a default)
- Whatever else we add the same way: a tile, a recipe line, a deterministic folder

“Possibly enterprise ready” = the box can accept those tiles without a second product. Not “we pretend k8s exists today.”

---

## Pass two (confirmed)

Builder drops their **HTML / TSX / JSX / CIH** (or any prototype) **into the box repo**, then runs **Existing App**. Real scan (Manus, when Van says done) reads what they added. Crew fills gaps only. Preservation-first. That is how the unique app gets completed — not by Sandwich inventing screens in Fresh.

---

## Inventory — professional deployed build

Split every part into one of three buckets:

- **BOX** — Sandwich always writes this (or writes it when the matching tile is on). Deterministic. Same every time.
- **TILE** — optional recipe line. If they pick it, it belongs in the box. If they skip it, the skip is visible.
- **POST** — *post app-build task*. Happens after the box exists. Human / account / money / their unique product. Sandwich does not pretend to finish it.

### Already on your list

| Part | Bucket | Notes |
|---|---|---|
| README | **BOX** | How to run *this box* (install, env names, scripts). Product story / marketing README = **POST** or filled on pass two. |
| .gitignore | **BOX** | Always. Runtime-aware (node_modules vs venv vs dist). |
| Howto | **BOX** | `docs/howto-dev.md` (local run, migrate, lint). Product how-tos = **POST**. |
| Docs / code wiki | **TILE** | Starlight / Vitepress / Docusaurus *shell* if they want a docs site. Pages about *their* product = **POST**. |
| Domain name | **POST** | Buy, DNS, point at deploy. **HITL: money + public words + network placement.** Box ships `APP_URL` env name only. |
| Observability | **TILE** | Sentry / OpenTelemetry / log drain stubs + env names. Actual DSN / vendor account = **POST** (secrets). |
| Rate limiting | **BOX** | Middleware stub + env (`RATE_LIMIT_*`). Vendor (Upstash, CF) = **TILE** if paid. |
| Cloudflare | **TILE + POST** | We already have **Cloudflare Pages** as a Deploy tile (WAF/CDN/SSL *on their platform*). Custom domain, CF account, extra WAF rules = **POST**. |
| CORS | **BOX** | Always, when there is an API. `ALLOWED_ORIGINS` in env. No account needed. |
| SSL | **BOX-via-deploy** | Vercel / CF / Fly / Railway terminate TLS for their hostname. Custom domain cert = **POST** (often automatic once DNS is POST). |
| Licence type | **TILE** | MIT / Apache / proprietary / UNLICENSED. Writes `LICENSE`. Choice is recipe; file is box. |

### What else (the rest of a grown-up repo)

**Always BOX (hygiene)**

- `.editorconfig`, `.gitattributes`
- `LICENSE` (once tile exists; until then default UNLICENSED / proprietary stub)
- `.env.example` (names only, never values)
- `package.json` / lockfile *or* `pyproject.toml` matching runtime
- Health check `/health`
- Error / empty states (Sauce 14)
- 4 branches: `dev` / `staging` / `production` / `backup`
- `CLAUDE.md` + `AGENTS.md` (agent-readable map of the box)
- `demo/` folder (canon 6.14)

**TILE (recipe, then box)**

- CI: GitHub Actions (lint, typecheck, test, build) — DevOps already aims here
- Docker + Compose
- Dependabot / renovate
- ISSUE + PR templates, `SECURITY.md`, `CODEOWNERS`
- Tests (unit + e2e harness, not their business tests)
- FastAPI (Python framework row)
- Queue / workers (later — *not* “task API”)
- k8s manifests
- Status page
- Feature flags
- Backup / restore runbook for the *chosen* DB tile

**POST (after the box)**

- Buying the domain, DNS, email on that domain
- Paying Cloudflare / Vercel / Neon / Stripe — **HITL money**
- Pasting live API keys — **HITL secrets**
- Unique screens, copy, brand, animations (the 5% that must not be guessed)
- Unique business logic and data model of *this* idea
- Store listings, analytics property IDs, Search Console
- Legal *content* (ToS text for *this* company) — Sauce ships *pages*; lawyers fill them
- Choosing production vs staging promotion (Suez Canal — only the builder)

**HITL reminder:** money, secrets, network placement, public words. Domain + DNS + custom SSL sit on three of those four.

---

## Working back — what Sandwich includes vs post

**Include in Fresh (the box)**  
Anything that is the same every time and would be “quietly missing” if we skipped it: gitignore, README-how-to-run, CORS, rate-limit stub, env example, health, licence file, CI shape, Docker if tiled, Cloudflare Pages *config* if tiled, Sauce door handles, 4 branches.

**Leave as post app-build**  
Anything that needs *their* account, *their* money, *their* domain, or *their* unique UI/verbs. Pass two (drop HTML/TSX/JSX into the repo → Existing) is how those land without Sandwich inventing them.

**Not a seventh agent.** If it isn’t a tile and isn’t hygiene, it waits for pass two.

---

## Hard rules

- **HITL** on money, secrets, network placement, public words
- **PIN-gate** only at the end of the pipeline, never as ideation
- **No aggregators** (no LiteLLM / OpenRouter-style layers) unless Van writes permission
- **Preservation-first** on any second pass
- **No seventh “invent my app” agent**
- Work on Sandwich itself stays on **`dev`**; promote only in writing

---

## Relationship to other docs

- Product overview: `references/sandwich-product-spec.md`
- Door handles: `references/the-sauce/spec.md`
- Phase 2 (tally, k8s-class tiles, partial ZIP): `references/phase-2-roadmap.md`
- Existing App fake scan → real Manus scan: skill `sandwich-forge` + overnight pull when Van says done

---

## Status

Spec draft. Not wired into Done-screen copy yet. Wait for Van to confirm language before any UI.
