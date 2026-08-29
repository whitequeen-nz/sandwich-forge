import { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";
import type { Express, Request, Response } from "express";
import * as db from "../db";
import { getSessionCookieOptions } from "./cookies";
import { sdk } from "./sdk";

function getQueryParam(req: Request, key: string): string | undefined {
  const value = req.query[key];
  return typeof value === "string" ? value : undefined;
}

function parseState(state: string): { origin: string; returnPath: string } {
  try {
    const decoded = atob(state);
    const parsed = JSON.parse(decoded);
    return {
      origin: parsed.origin || "http://localhost:3000",
      returnPath: parsed.returnPath || "/",
    };
  } catch (error) {
    console.error("[OAuth] Failed to parse state:", error);
    return {
      origin: "http://localhost:3000",
      returnPath: "/",
    };
  }
}

export function registerOAuthRoutes(app: Express) {
  app.get("/api/oauth/callback", async (req: Request, res: Response) => {
    const code = getQueryParam(req, "code");
    const state = getQueryParam(req, "state");

    if (!code || !state) {
      res.status(400).json({ error: "code and state are required" });
      return;
    }

    try {
      const tokenResponse = await sdk.exchangeCodeForToken(code, state);
      const userInfo = await sdk.getUserInfo(tokenResponse.accessToken);

      if (!userInfo.openId) {
        res.status(400).json({ error: "openId missing from user info" });
        return;
      }

      await db.upsertUser({
        openId: userInfo.openId,
        name: userInfo.name || null,
        email: userInfo.email ?? null,
        loginMethod: userInfo.loginMethod ?? userInfo.platform ?? null,
        lastSignedIn: new Date(),
      });

      const sessionToken = await sdk.createSessionToken(userInfo.openId, {
        name: userInfo.name || "",
        expiresInMs: ONE_YEAR_MS,
      });

      const cookieOptions = getSessionCookieOptions(req);
      res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ONE_YEAR_MS });

      // Parse state to get the frontend origin and return path
      const { origin, returnPath } = parseState(state);
      const redirectUrl = `${origin}${returnPath}`;
      
      res.redirect(302, redirectUrl);
    } catch (error) {
      console.error("[OAuth] Callback failed", error);
      res.status(500).json({ error: "OAuth callback failed" });
    }
  });

  // ── JWT login route (AUTH_DRIVER=jwt, self-hosted) ──────────────────────────
  // POST /api/auth/login  { password: string }
  // Returns 200 + sets session cookie, or 401.
  app.post("/api/auth/login", async (req: Request, res: Response) => {
    if ((process.env.AUTH_DRIVER ?? "manus") !== "jwt") {
      res.status(404).json({ error: "JWT auth not enabled" });
      return;
    }
    const { jwtLogin } = await import("../adapters/auth");
    const { password } = req.body ?? {};
    const token = await jwtLogin(String(password ?? ""));
    if (!token) {
      res.status(401).json({ error: "Invalid password" });
      return;
    }
    const cookieOptions = getSessionCookieOptions(req);
    res.cookie(COOKIE_NAME, token, { ...cookieOptions, maxAge: ONE_YEAR_MS });
    res.json({ ok: true });
  });
}
