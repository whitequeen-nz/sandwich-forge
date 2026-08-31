# SDLC list

Living checklist for a **full professional build** — from Sandwich’s box through post app-build.

Started 2026-08-31. Add here; do not invent a Gantt.

**Sandwich forges the box.** A lot of this list is **post** (outside Sandwich’s current scope). We still want it as a living check, because later it might be:

- a **sister app** that automates post-build
- an **agent-team checklist**
- a **builder-user “next steps”** list after the box lands

Not decided yet. This file is the source of truth until we pick.

First instance = Van’s portfolio. Builder-user language. No GTM. HITL still applies on money, secrets, network, public words.

Full Box spec: `references/the-box-spec.md`

---

## Buckets

**BOX** — always (or always if the tile is on). Sandwich should not skip these.

**TILE** — on the recipe, then the box includes it.

**POST** — after the box exists. Domain, live keys, unique screens, legal *content*, launch, pitch. HITL where noted.

---

## The list

1. README — box (how to run); product story = post
2. gitignore — box
3. Howto — box (`docs/howto-dev.md`)
4. Code wiki — tile for the shell; pages = post
5. Domain — post + HITL (money, public, network)
6. *(open — was “what else?”)*
7. Observability — tile stubs; DSN = post / secrets
8. Rate limit — box stub
9. Cloudflare — we **do** have **Cloudflare Pages** as Deploy. Account, custom domain, extra WAF = post
9b. CORS — box
10. SSL — comes with the deploy tile hostname; custom domain cert = post
11. Licence — tile → `LICENSE` file
12. Hygiene — box: `.env.example`, `.editorconfig`, `/health`
13. LLM files — box: `CLAUDE.md`, `AGENTS.md`; tile shell: `DESIGN.md`, `SKILL.md` / skills folder (filled = post / pass two)
14. Demo — box: `demo/` + stub HTML (canon 6.14); the real CIH = post / pass two
15. Builder-user roadmap — tile: empty 12-month shell in the repo; filled months = post
16. Brief + PRD — tile: empty `docs/brief.md` + `docs/prd.md`; filled = post
17. Pricing tiers + explainer — tile only if commerce is on; copy/numbers = post + HITL (money, public words)
18. Launch plan — tile: empty `docs/launch.md`; filled plan = post + HITL (public words)
19. Pitch deck + pitch — tile: empty `docs/pitch.md` (or `demo/` stub); real deck/script = post + HITL (public words)

Pass two (confirmed): drop HTML / TSX / JSX / CIH into the box, then Existing. FastAPI = framework tile when Runtime = Python — not “task API”.

---

## Add next

_Append new numbered items here._
