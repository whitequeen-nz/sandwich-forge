# Auth Reference — Manus OAuth (Original)

## When to restore

When building full OAuth for sandwich-forge (WorkOS, BetterAuth, Lucia, or restoring Manus OAuth), use this as your reference for the original adapter pattern.

## Manus OAuth env vars needed

```
AUTH_DRIVER=manus
VITE_APP_ID=<manus oauth app id>
OAUTH_SERVER_URL=<manus oauth backend base url>
VITE_OAUTH_PORTAL_URL=<manus login portal url>
JWT_SECRET=<used for cookie signing>
```

## Original adapter files saved here

- `auth-manus-original.ts` — ManusOAuthAdapter implementation
- `sdk-manus-original.ts` — Manus SDK wrapper (authenticateRequest, exchangeCodeForToken, createSessionToken)
- `oauth-manus-original.ts` — OAuth callback route (code exchange, state parsing, redirect)

## Current self-hosted setup (JWT)

```
AUTH_DRIVER=jwt
JWT_SECRET=<32+ char random string>
ADMIN_PASSWORD=<your login password>
```

Login: POST `/api/auth/login` with `{ "password": "..." }` — sets a 30-day session cookie.

## Future OAuth roadmap

Priority order per canon:
1. **WorkOS** — enterprise-grade, NZ-friendly, handles SSO/SAML too. Aligns with V-DESK architecture doc.
2. **BetterAuth** — open source, self-hostable, batteries-included.
3. **Lucia** — lightweight, composable, full control.

Each just needs a class implementing `IAuthAdapter` in `server/adapters/auth.ts` and a case in the factory.
