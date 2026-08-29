/**
 * Auth Adapter — portability layer
 *
 * The rest of the app imports ONLY from this module.
 * To swap auth providers when self-hosting:
 *   1. Implement IAuthAdapter for your provider (BetterAuth, Lucia, Clerk, etc.)
 *   2. Set AUTH_DRIVER=<your-driver> in .env
 *   3. Register your implementation in the factory below
 *
 * Current default: Manus OAuth (via sdk.authenticateRequest)
 */

import type { Request, Response } from "express";
import type { User } from "../../drizzle/schema";

// ── Public interface ──────────────────────────────────────────────────────────

export type AuthUser = User;

export interface IAuthAdapter {
  /**
   * Extract the authenticated user from the current request.
   * Returns null if the request is unauthenticated.
   */
  getUserFromRequest(req: Request): Promise<AuthUser | null>;

  /**
   * Clear the session cookie / token from the response.
   */
  logout(req: Request, res: Response): void;
}

// ── Manus OAuth adapter (default) ────────────────────────────────────────────

import { sdk } from "../_core/sdk";
import { COOKIE_NAME } from "../../shared/const";
import { getSessionCookieOptions } from "../_core/cookies";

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

// ── Future adapters ───────────────────────────────────────────────────────────
//
// Example — BetterAuth (https://better-auth.com):
//   import { betterAuth } from "better-auth";
//   class BetterAuthAdapter implements IAuthAdapter {
//     async getUserFromRequest(req) { ... }
//     logout(req, res) { ... }
//   }
//
// Example — Lucia (https://lucia-auth.com):
//   class LuciaAdapter implements IAuthAdapter { ... }
//
// Example — JWT/email-password (fully self-hosted, no OAuth):
//   class JWTAdapter implements IAuthAdapter { ... }

// ── Factory ───────────────────────────────────────────────────────────────────

function createAuthAdapter(): IAuthAdapter {
  const driver = process.env.AUTH_DRIVER ?? "manus";
  switch (driver) {
    case "manus":
      return new ManusOAuthAdapter();
    // case "better-auth": return new BetterAuthAdapter();
    // case "lucia":       return new LuciaAdapter();
    // case "jwt":         return new JWTAdapter();
    default:
      console.warn(`[Auth] Unknown AUTH_DRIVER="${driver}", falling back to manus`);
      return new ManusOAuthAdapter();
  }
}

export const authAdapter = createAuthAdapter();
