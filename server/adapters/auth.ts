/**
 * Auth Adapter — portability layer
 *
 * Current drivers:
 *   manus  — Manus OAuth (original, see references/auth-manus-original.ts)
 *   jwt    — Simple JWT / single-user self-hosted (no OAuth, no external deps)
 *
 * To add a full OAuth provider later:
 *   1. Implement IAuthAdapter (BetterAuth, Lucia, WorkOS, etc.)
 *   2. Set AUTH_DRIVER=<driver> in .env
 *   3. Register in the factory below
 */

import type { Request, Response } from "express";
import type { User } from "../../drizzle/schema";
import { COOKIE_NAME } from "../../shared/const";
import { getSessionCookieOptions } from "../_core/cookies";

// ── Public interface ──────────────────────────────────────────────────────────

export type AuthUser = User;

export interface IAuthAdapter {
  getUserFromRequest(req: Request): Promise<AuthUser | null>;
  logout(req: Request, res: Response): void;
}

// ── JWT adapter (self-hosted, single-user) ────────────────────────────────────
//
// No OAuth flow. Login is a POST to /api/auth/login with { password }.
// Password is compared against ADMIN_PASSWORD env var.
// On success: signs a JWT with jose, sets it as a session cookie.
// On subsequent requests: verifies the JWT and returns a synthetic user.

import { SignJWT, jwtVerify } from "jose";

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("JWT_SECRET must be set and at least 32 characters");
  }
  return new TextEncoder().encode(secret);
}

const JWT_SYNTHETIC_USER: AuthUser = {
  id: 1,
  openId: "local-admin",
  name: process.env.OWNER_NAME ?? "Vanessa",
  avatarUrl: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

class JWTAdapter implements IAuthAdapter {
  async getUserFromRequest(req: Request): Promise<AuthUser | null> {
    const cookie = req.cookies?.[COOKIE_NAME];
    if (!cookie) return null;
    try {
      const secret = getJwtSecret();
      await jwtVerify(cookie, secret, { algorithms: ["HS256"] });
      return JWT_SYNTHETIC_USER;
    } catch {
      return null;
    }
  }

  logout(req: Request, res: Response): void {
    const opts = getSessionCookieOptions(req);
    res.clearCookie(COOKIE_NAME, { ...opts, maxAge: -1 });
  }
}

// ── Login route helper (called from systemRouter or index.ts) ─────────────────
// Returns a signed JWT string, or null if password is wrong.

export async function jwtLogin(password: string): Promise<string | null> {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected || password !== expected) return null;
  const secret = getJwtSecret();
  const token = await new SignJWT({ sub: "local-admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(secret);
  return token;
}

// ── Manus OAuth adapter (kept for reference / future restore) ─────────────────
// Full implementation: references/auth-manus-original.ts

import { sdk } from "../_core/sdk";

class ManusOAuthAdapter implements IAuthAdapter {
  async getUserFromRequest(req: Request): Promise<AuthUser | null> {
    try {
      return await sdk.authenticateRequest(req);
    } catch {
      return null;
    }
  }

  logout(req: Request, res: Response): void {
    const opts = getSessionCookieOptions(req);
    res.clearCookie(COOKIE_NAME, { ...opts, maxAge: -1 });
  }
}

// ── Factory ───────────────────────────────────────────────────────────────────

function createAuthAdapter(): IAuthAdapter {
  const driver = process.env.AUTH_DRIVER ?? "manus";
  switch (driver) {
    case "jwt":
      return new JWTAdapter();
    case "manus":
      return new ManusOAuthAdapter();
    // Future: case "workos": return new WorkOSAdapter();
    // Future: case "better-auth": return new BetterAuthAdapter();
    default:
      console.warn(`[Auth] Unknown AUTH_DRIVER="${driver}", falling back to jwt`);
      return new JWTAdapter();
  }
}

export const authAdapter = createAuthAdapter();
