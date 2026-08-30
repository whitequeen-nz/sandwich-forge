/**
 * HITL (Human-in-the-Loop) HTTP routes
 *
 * GET /api/hitl/approve?buildId=N&action=approve|reject
 *
 * Tapping this URL from the Telegram notification approves or rejects the build.
 * No auth required for now (URL is a capability token — only Vanessa gets it).
 * Returns a simple HTML page so tapping the link gives visual feedback.
 */

import type { Express, Request, Response } from "express";
import { sqliteUpdateBuild, getRawSqlite } from "../db";

export function registerHITLRoutes(app: Express) {
  app.get("/api/hitl/approve", async (req: Request, res: Response) => {
    const buildId = parseInt(String(req.query.buildId ?? ""), 10);
    const action = String(req.query.action ?? "approve");

    if (!buildId || isNaN(buildId)) {
      res.status(400).send(htmlPage("❌ Invalid build ID", "No build ID provided."));
      return;
    }

    try {
      const driver = process.env.DATABASE_DRIVER ?? "mysql";

      if (driver === "sqlite") {
        const db = getRawSqlite();
        if (!db) { res.status(500).send(htmlPage("❌ DB Error", "Database not available.")); return; }

        const build = db.prepare("SELECT * FROM builds WHERE id = ?").get(buildId) as Record<string, unknown> | null;
        if (!build) { res.status(404).send(htmlPage("❌ Not Found", `Build #${buildId} not found.`)); return; }
        if (build.status !== "human-gate") {
          res.send(htmlPage("ℹ️ Already processed", `Build #${buildId} is in status: ${build.status}`));
          return;
        }

        if (action === "approve") {
          sqliteUpdateBuild(buildId, { status: "verifying", hitlApproved: 1, hitlApprovedAt: new Date().toISOString() });
          res.send(htmlPage("✅ Build Approved!", `Build #${buildId} approved. The crew will continue from where they left off.`));
        } else {
          sqliteUpdateBuild(buildId, { status: "failed", errorMessage: "Rejected by human at HITL gate." });
          res.send(htmlPage("❌ Build Rejected", `Build #${buildId} has been rejected and stopped.`));
        }
      } else {
        // MySQL path — use tRPC procedure via direct import
        const { appRouter } = await import("../routers");
        const { createContext } = await import("./context");
        const caller = appRouter.createCaller(await createContext({ req, res } as any));

        if (action === "approve") {
          await caller.forge.approveBuild({ buildId, approved: true });
          res.send(htmlPage("✅ Build Approved!", `Build #${buildId} approved. The crew will continue.`));
        } else {
          await caller.forge.approveBuild({ buildId, approved: false });
          res.send(htmlPage("❌ Build Rejected", `Build #${buildId} has been rejected and stopped.`));
        }
      }
    } catch (err) {
      console.error("[HITL] Error processing approval:", err);
      res.status(500).send(htmlPage("❌ Error", String(err)));
    }
  });
}

function htmlPage(title: string, message: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #0a0a0a; color: #f5f5f5;
      display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; }
    .card { background: #1a1a1a; border: 1px solid #333; border-radius: 16px;
      padding: 2rem; max-width: 400px; text-align: center; }
    h1 { font-size: 2rem; margin: 0 0 1rem; }
    p { color: #999; line-height: 1.6; }
    a { color: #c8ff00; text-decoration: none; font-weight: 600; }
  </style>
</head>
<body>
  <div class="card">
    <h1>${title}</h1>
    <p>${message}</p>
    <p><a href="http://100.77.81.118:3000">← Back to Sandwich</a></p>
  </div>
</body>
</html>`;
}
