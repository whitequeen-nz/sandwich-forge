# Sandwich Forge — Phase 2 Roadmap

Parked after Test Build #1 (2026-08-30). Build Phase 1 first, surface this once satisfied.

**Not the 12-month product plan.** That list: `references/12-month-app-roadmap.md`.

---

## Phase 2 — Platform Expansion

### Target Platform layer (new wizard step)

Add a "Target Platform" step between Mode and Stack:

| Tile | Runtime (implicit) | Filters Framework row to… |
|---|---|---|
| 🌐 Web | Node/Bun/Deno | Next.js, Nuxt, Remix, SvelteKit, Hono+Vite, React+Vite, Vue+Vite |
| 🖥️ Desktop | Node (Electron) / Rust (Tauri) | Electron+React, Electron+Vue, Tauri+React, Tauri+Svelte |
| 📱 Mobile | Dart (Flutter) / JS (Expo) / Swift | Flutter, Expo+React Native, SwiftUI |
| ⚙️ API/Service | Node/Bun/Go/Python | Hono, Express, Fastify, Gin, FastAPI, Chi |

**Multi-platform design decision (Option C — agreed):**
- User can select multiple platforms
- Sandwich asks: *"Which is primary? We'll build that now and save a ready-to-go recipe for the others."*
- Secondary platform recipes saved as `sandwich-recipes/<platform>.json` in the repo
- Warning copy: *"Sandwich forges one platform at a time. Pick your primary — we'll save a ready-to-go recipe for the others."*

### Go in API row
- Add tiles: Gin, Chi, Fiber, stdlib — tagged "Go runtime"
- No restructuring needed, just more tiles in existing API row

### LLM model list refresh
- Claude: update to latest models (currently stops at 4.5)
- Add standalone Gemini option
- Custom/Other LLM field (base URL + API key)

### Session persistence
- Mobile refresh shouldn't lose wizard state
- Save wizard progress to localStorage, restore on reload

### User profile admin panel
- Settings page: manage providers, tokens, display name, avatar

### Better build error notification
- Clear error UI when Sandwich can't build
- Show which agent failed, why, and what to try

---

## Phase 2 — Auth row additions

### 🍑 PIN-gate tile
- Client-side AES-256-GCM + PBKDF2 310k iterations
- User picks their PIN in a field during wizard setup
- Zero backend — pure HTML wrapper applied at end of build
- Our existing PIN design
- Tile sits alongside Clerk, Supabase Auth, Better Auth etc.

---

## Phase 2 — DB row additions

More tiles in existing Database row:
- Neon (Postgres serverless)
- Turso (SQLite edge)
- MongoDB Atlas
- Redis / Upstash
- MySQL / PlanetScale
- SQLite (local)

---

### Running cost tally (better banner)

Parked 2026-08-31. The floating cost bar on wizard steps was removed — it covered Features, duplicated the Review cost card, and showed `$0` while paid stack tiles were selected. UX was worse than no banner.

**Bring back in Phase 2 as a proper component, not the old overlay:**
- Running tally of 3rd-party costs as the builder picks tiles (stack / sauce / packages)
- Must actually sum `priceCents` from selected options — never show `$0` when paid services are in the recipe
- Must not cover other UI (no sticky bar over Features)
- Card on Recipe summary stays the detail view; tally is the glanceable companion
- Copy: estimates only; actual bill depends on usage

**Recipe summary cost card — shopping-list / till receipt (Phase 2):**
The Review card currently says “Coming soon”. When it works, it should read like a grocery till:
- One line per paid choice (e.g. Stripe, Neon, Vercel, AWS S3, Resend) with a rough `/mo`
- Free / skip tiles omitted or shown as `$0` only if truly free
- **Total** at the bottom
- Quiet footnote: estimates only — real bill depends on usage
- Never show a lone `$0 / no paid services` while paid stack tiles are selected

### Partial ZIP from live build controls

Parked 2026-09-01. Live **Save** is checkpoint + pin to History only. A download of files-so-far from the Pause/Play/Save/Stop strip is Phase 2 — not on the control row yet.

### Re-read the static kit hunt (`template` star list)

Parked 2026-08-31. Van hunted static starters/boilers before Sandwich; she wants to **go through them again and actually read them** in Phase 2 (cherry-pick complementary files into the stack — not install whole repos, no aggregators).

- List: [github.com/stars/melbazpeach-source/lists/template](https://github.com/stars/melbazpeach-source/lists/template/) — slug `template`, **45** items, almost all forks on `melbazpeach-source`
- Fetch: GraphQL `user.lists` while `gh` is switched to peach. REST `/users/.../lists` 404s.
- Do **not** inventory or clone the set until Van says start this item. Session together.

---

## Trigger condition

Surface this doc when:
- Phase 1 Test Build #1 passes (Peachy Animator built successfully through Sandwich)
- Wizard Phase 1 UX fixes complete
- Van says "ready for Phase 2"

File: `/workspace/sandwich-forge/references/phase-2-roadmap.md`
