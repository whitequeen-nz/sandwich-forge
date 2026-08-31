/**
 * SSE (Server-Sent Events) streaming endpoint for build logs.
 * Replaces the polling interval in the Build Console with real-time push.
 *
 * Endpoint: GET /api/builds/:buildId/stream
 * Events:
 *   - "log"    — a new build log entry (JSON: BuildLog row)
 *   - "status" — build status changed (JSON: { status, buildId })
 *   - "done"   — build reached terminal state (done|failed), client should close
 *   - "ping"   — keepalive every 15s
 *
 * Portability: This is a plain Express SSE endpoint. It works with any
 * reverse proxy that supports chunked transfer (nginx, Caddy, Traefik).
 * For self-hosted deployments behind a proxy, ensure proxy_buffering is off.
 */

import type { Express, Request, Response } from "express";
import { eq, gt, and } from "drizzle-orm";
import { getDb } from "./db";
import { builds, buildLogs } from "../drizzle/schema";
import { controlSnapshot } from "./_core/buildControl";

// Active SSE connections: buildId → Set of Response objects
const connections = new Map<number, Set<Response>>();

/** Register the SSE route on the Express app */
export function registerSSE(app: Express) {
  app.get("/api/builds/:buildId/stream", async (req: Request, res: Response) => {
    const buildId = parseInt(req.params.buildId ?? "0", 10);
    if (!buildId || isNaN(buildId)) {
      res.status(400).json({ error: "Invalid buildId" });
      return;
    }

    // SSE headers
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no"); // nginx: disable proxy buffering
    res.flushHeaders();

    // Register this connection
    if (!connections.has(buildId)) connections.set(buildId, new Set());
    connections.get(buildId)!.add(res);

    // Send all existing logs immediately on connect
    try {
      const db = await getDb();
      if (db) {
        const existingLogs = await db
          .select()
          .from(buildLogs)
          .where(eq(buildLogs.buildId, buildId))
          .orderBy(buildLogs.id);

        for (const log of existingLogs) {
          sendEvent(res, "log", log);
        }

        const [build] = await db
          .select()
          .from(builds)
          .where(eq(builds.id, buildId))
          .limit(1);

        if (build) {
          sendEvent(res, "status", { status: build.status, buildId, ...controlSnapshot(buildId) });
          if (build.status === "done" || build.status === "failed") {
            sendEvent(res, "done", { status: build.status, buildId });
            res.end();
            connections.get(buildId)?.delete(res);
            return;
          }
        }
      }
    } catch (e) {
      console.error("[SSE] Error sending initial state:", e);
    }

    // Keepalive ping every 15s
    const pingInterval = setInterval(() => {
      if (res.writableEnded) {
        clearInterval(pingInterval);
        return;
      }
      res.write(": ping\n\n");
    }, 15000);

    // Cleanup on client disconnect
    req.on("close", () => {
      clearInterval(pingInterval);
      connections.get(buildId)?.delete(res);
      if (connections.get(buildId)?.size === 0) {
        connections.delete(buildId);
      }
    });
  });
}

/** Push a new log entry to all connected clients for a build */
export function pushLog(buildId: number, log: Record<string, unknown>) {
  const clients = connections.get(buildId);
  if (!clients || clients.size === 0) return;
  for (const res of Array.from(clients)) {
    if (!res.writableEnded) {
      sendEvent(res, "log", log);
    }
  }
}

/** Push a status change to all connected clients for a build */
export function pushStatus(buildId: number, status: string) {
  const clients = connections.get(buildId);
  if (!clients || clients.size === 0) return;
  const extra = controlSnapshot(buildId);
  for (const res of Array.from(clients)) {
    if (!res.writableEnded) {
      sendEvent(res, "status", { status, buildId, ...extra });
      if (status === "done" || status === "failed") {
        sendEvent(res, "done", { status, buildId });
        res.end();
      }
    }
  }
  // Clean up terminal connections
  if (status === "done" || status === "failed") {
    connections.delete(buildId);
  }
}

/** Format and write a single SSE event */
function sendEvent(res: Response, event: string, data: unknown) {
  try {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  } catch {
    // Client disconnected mid-write — ignore
  }
}
