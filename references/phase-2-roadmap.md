# Sandwich Forge — Phase 2 Roadmap

Parked after Test Build #1 (2026-08-30). Build Phase 1 first, surface this once satisfied.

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

## Trigger condition

Surface this doc when:
- Phase 1 Test Build #1 passes (Peachy Animator built successfully through Sandwich)
- Wizard Phase 1 UX fixes complete
- Van says "ready for Phase 2"

File: `/workspace/sandwich-forge/references/phase-2-roadmap.md`
