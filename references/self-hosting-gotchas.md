# Self-Hosting Gotchas — Sandwich Forge

Lessons learned from first self-hosted run (2026-08-30, 1h15m start to live app).

---

## 1. `write_file` redacts secrets — use `sed -i` for env values

When writing `.env` files via the Ferris `write_file` tool, secrets (API keys, passwords, tokens) get replaced with `***`. The file looks correct but the values are wrong.

**Fix:** Use `sed -i` to patch the actual values after writing the template:
```bash
sed -i 's/^ADMIN_PASSWORD=.*/ADMIN_PASSWORD=yourpassword/' .env
sed -i 's/^ANTHROPIC_API_KEY=.*/ANTHROPIC_API_KEY=sk-ant-...' .env
```

Or write the file without secrets and let the user fill in manually.

---

## 2. Audit `context.ts` — not just `adapters/`

Manus apps wire auth in two places:
- `server/adapters/auth.ts` — the adapter interface (swappable ✅)
- `server/_core/context.ts` — the tRPC context builder (**hardcoded to Manus SDK** ❌)

When swapping auth providers, **always check `context.ts`** and make sure it uses `authAdapter.getUserFromRequest()` not `sdk.authenticateRequest()` directly.

---

## 3. `sameSite: "none"` is HTTPS-only

Browsers silently drop cookies set with `sameSite: "none"` on plain HTTP. The login returns `{"ok": true}` but the cookie never sticks.

**Fix:** Use `lax` for HTTP, `none` only for HTTPS:
```ts
sameSite: isSecureRequest(req) ? "none" : "lax",
secure: isSecureRequest(req),
```

---

## 4. `cookie-parser` is not included in Express by default

Express doesn't parse cookies out of the box. `req.cookies` will be `undefined` without it, so any JWT cookie verification silently returns null.

**Fix:** Add to `server/_core/index.ts`:
```ts
import cookieParser from "cookie-parser";
// ...
app.use(cookieParser());
```

And install:
```bash
pnpm add cookie-parser @types/cookie-parser
```

---

## 5. Manus heartbeat — leave empty for self-hosted

`server/_core/heartbeat.ts` phones home to `BUILT_IN_FORGE_API_URL`. If not set it throws and crashes the heartbeat route (not the whole app, but noisy).

**Fix:** Leave these empty in `.env`:
```
BUILT_IN_FORGE_API_URL=
BUILT_IN_FORGE_API_KEY=
VITE_FRONTEND_FORGE_API_KEY=
VITE_FRONTEND_FORGE_API_URL=
```

---

## 6. SQLite migration history conflicts with MySQL snapshots

The existing `drizzle/meta/*.json` snapshots are MySQL format. Running `drizzle-kit generate` for SQLite against them causes "malformed" errors.

**Fix:** Use a separate output dir for SQLite migrations:
```ts
// drizzle.config.ts
out: driver === "sqlite" ? "./drizzle-sqlite" : "./drizzle",
```

---

## 7. Minimum `.env` for self-hosted JWT mode

```env
AUTH_DRIVER=jwt
JWT_SECRET=<32+ char random string>
ADMIN_PASSWORD=<your login password>

LLM_PROVIDER=anthropic
ANTHROPIC_API_KEY=sk-ant-...
ANTHROPIC_MODEL=claude-sonnet-4-6

DATABASE_DRIVER=sqlite
STORAGE_DRIVER=local

GITHUB_TOKEN=github_pat_...
GITHUB_ORG=<your-github-username>

OWNER_NAME=<your name>

BUILT_IN_FORGE_API_URL=
BUILT_IN_FORGE_API_KEY=
VITE_FRONTEND_FORGE_API_KEY=
VITE_FRONTEND_FORGE_API_URL=
```

---

## Boot sequence (self-hosted)

```bash
cd /workspace/sandwich-forge
pnpm install
# Fill in .env with real values (use sed -i, not write_file for secrets)
DATABASE_DRIVER=sqlite node_modules/.bin/drizzle-kit generate
DATABASE_DRIVER=sqlite node_modules/.bin/drizzle-kit migrate
DATABASE_DRIVER=sqlite pnpm dev
# → http://localhost:3000 (or http://<your-ip>:3000)
```

---

## Time to live

First run including auth debugging: **1h 15m** (cold clone → live app in browser).
Future runs (env already known): estimated **~10 minutes**.
