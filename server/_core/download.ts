/**
 * Download routes — GET /api/download/:buildId
 *
 * Streams a ZIP of all generated files from a completed build.
 * Works even when GitHub repo creation failed or was skipped.
 */

import type { Express, Request, Response } from "express";
import JSZip from "jszip";
import { getRawSqlite } from "../db";

export function registerDownloadRoutes(app: Express) {
  app.get("/api/download/:buildId", async (req: Request, res: Response) => {
    const buildId = parseInt(req.params.buildId, 10);
    if (!buildId || isNaN(buildId)) {
      res.status(400).json({ error: "Invalid build ID" });
      return;
    }

    try {
      // Get build record
      const driver = process.env.DATABASE_DRIVER ?? "mysql";
      let build: Record<string, unknown> | null = null;
      let logs: Record<string, unknown>[] = [];

      if (driver === "sqlite") {
        const db = getRawSqlite();
        if (!db) { res.status(500).json({ error: "DB not available" }); return; }
        build = db.prepare("SELECT * FROM builds WHERE id = ?").get(buildId) as Record<string, unknown> | null;
        logs = db.prepare("SELECT * FROM build_logs WHERE buildId = ? ORDER BY id ASC").all(buildId) as Record<string, unknown>[];
      } else {
        // MySQL path
        const mysql2 = await import("mysql2/promise");
        const conn = await mysql2.createConnection(process.env.DATABASE_URL!);
        const [buildRows] = await conn.execute("SELECT * FROM builds WHERE id = ?", [buildId]);
        build = (buildRows as Record<string, unknown>[])[0] ?? null;
        const [logRows] = await conn.execute("SELECT * FROM build_logs WHERE buildId = ? ORDER BY id ASC", [buildId]);
        logs = logRows as Record<string, unknown>[];
        await conn.end();
      }

      if (!build) {
        res.status(404).json({ error: `Build #${buildId} not found` });
        return;
      }

      // Collect files from build logs (same logic as createRepo tRPC procedure)
      const files: { path: string; content: string }[] = [];
      const seenPaths = new Set<string>();

      // Generated files stored directly on build record
      const generatedFiles = (() => {
        try {
          const gf = build.outputGeneratedFiles;
          if (!gf) return {};
          return typeof gf === "string" ? JSON.parse(gf) : (gf as Record<string, string>);
        } catch { return {}; }
      })();

      for (const [path, content] of Object.entries(generatedFiles)) {
        if (path.startsWith("_")) continue; // skip internal keys like _recovery_report
        if (content && !seenPaths.has(path)) {
          files.push({ path, content: String(content) });
          seenPaths.add(path);
        }
      }

      // Also collect from agent success log metadata
      for (const log of logs) {
        if (log.level !== "success") continue;
        const meta = (() => {
          try {
            const m = log.metadata;
            if (!m) return null;
            return typeof m === "string" ? JSON.parse(m) : (m as Record<string, unknown>);
          } catch { return null; }
        })();
        if (!meta?.output) continue;
        const output = meta.output as Record<string, unknown>;
        const agentFiles = (output.files as { path: string; content: string }[]) ?? [];
        for (const f of agentFiles) {
          if (f.path && f.content && !seenPaths.has(f.path)) {
            files.push({ path: f.path, content: f.content });
            seenPaths.add(f.path);
          }
        }
      }

      if (files.length === 0) {
        res.status(404).json({ error: "No files found for this build. The build may not have completed successfully." });
        return;
      }

      // Build ZIP
      const zip = new JSZip();
      const projectName = String(build.projectName ?? `build-${buildId}`).replace(/[^a-zA-Z0-9-_]/g, "-");
      const folder = zip.folder(projectName)!;

      for (const { path, content } of files) {
        folder.file(path, content);
      }

      // Add a README note about the build
      folder.file("SANDWICH-BUILD.md", [
        `# ${projectName}`,
        ``,
        `Built by [Sandwich Forge](http://100.77.81.118:3000) on ${new Date().toISOString().slice(0, 10)}.`,
        ``,
        `## Files (${files.length})`,
        files.map(f => `- \`${f.path}\``).join("\n"),
        ``,
        `## Setup`,
        `1. Copy \`.env.example\` to \`.env\` and fill in your credentials`,
        `2. \`npm install\``,
        `3. \`npm run dev\``,
      ].join("\n"));

      const zipBuffer = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });

      res.setHeader("Content-Type", "application/zip");
      res.setHeader("Content-Disposition", `attachment; filename="${projectName}.zip"`);
      res.setHeader("Content-Length", zipBuffer.length);
      res.send(zipBuffer);

      console.log(`[Download] Build #${buildId} downloaded — ${files.length} files, ${zipBuffer.length} bytes`);
    } catch (err) {
      console.error("[Download] Error:", err);
      res.status(500).json({ error: String(err) });
    }
  });
}
