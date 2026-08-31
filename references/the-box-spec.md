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

- Task / queue API (jobs, retries, dead letters)
- Docker Compose (local + prod-like)
- Kubernetes manifests (deploy tile, not a default)
- Whatever else we add the same way: a tile, a recipe line, a deterministic folder

“Possibly enterprise ready” = the box can accept those tiles without a second product. Not “we pretend k8s exists today.”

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
