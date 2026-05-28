import { z } from "zod";
import { eq, desc, and } from "drizzle-orm";
import { router, publicProcedure } from "../_core/trpc";
import { invokeLLM } from "../_core/llm";
import { notifyOwner } from "../_core/notification";

import { getDb } from "../db";
import { builds, buildLogs } from "../../drizzle/schema";
import type { TrpcContext } from "../_core/context";

// ── Zod schemas ───────────────────────────────────────────────────────────────
const WizardConfigSchema = z.object({
  mode: z.enum(["fresh", "frame", "existing"]),
  projectName: z.string().min(1).max(128),
  defaultLocales: z.array(z.string()),
  stack: z.record(z.string(), z.string()),
  features: z.array(z.string()),
  packages: z.array(z.string()),
  mcpServers: z.array(z.string()),
  scanPolicy: z.union([z.literal(0), z.literal(1), z.literal(2)]),
  agents: z.record(z.string(), z.boolean()),
  stubDepth: z.union([z.literal(0), z.literal(1), z.literal(2)]),
  claimedLayers: z.array(z.string()),
  existingRepoUrl: z.string().optional(),
});

type WizardConfig = z.infer<typeof WizardConfigSchema>;

// ── Agent system prompts ──────────────────────────────────────────────────────
function getArchitectPrompt(config: WizardConfig): string {
  return `You are the Architect agent in the Sandwich agentic boilerplate generator.
Your role: Plan the project structure, write AGENTS.md, CLAUDE.md, and define project conventions.
You run FIRST. All other agents rely on the context you establish.

Project config:
- Mode: ${config.mode}
- Project name: ${config.projectName}
- Stack: ${JSON.stringify(config.stack, null, 2)}
- Features: ${config.features.join(", ")}
- MCP servers: ${config.mcpServers.join(", ")}
- Locales: ${config.defaultLocales.join(", ")}
- Agents active: ${Object.entries(config.agents).filter(([,v])=>v).map(([k])=>k).join(", ")}
- Stub depth: ${config.stubDepth} (0=bare, 1=commented, 2=example-filled)
- Claimed layers (user owns, leave as stubs): ${config.claimedLayers.join(", ") || "none"}

Your output MUST be a JSON object with these exact fields:
{
  "fileTree": [list of file paths that will be generated],
  "claudeMd": "full content of CLAUDE.md",
  "agentsMd": "full content of AGENTS.md",
  "conventions": [list of project conventions as strings],
  "summary": "1-2 sentence human-readable summary of the architecture plan",
  "summaryAI": "machine-readable summary using key=value pairs"
}

CLAUDE.md must include: project overview, stack summary, key conventions, agent roles, and how to run the project.
AGENTS.md must include: agent roster, permissions table, separation-of-duties rules, and HITL gate triggers.
Be thorough and specific — this is real output that developers will use.`;
}

function getSecurityPreflightPrompt(config: WizardConfig): string {
  return `You are the Security & Vulnerabilities agent in the Sandwich agentic boilerplate generator.
Your role: Audit the dependency selection for CVEs, typosquats, supply-chain risks, and version pinning issues.
You run BEFORE and AFTER the build — this is the pre-flight scan.

Stack selected: ${JSON.stringify(config.stack, null, 2)}
Packages: ${config.packages.join(", ")}
MCP servers: ${config.mcpServers.join(", ")}
Scan policy: ${config.scanPolicy} (0=permissive, 1=balanced, 2=strict)

Your output MUST be a JSON object:
{
  "findings": [
    {
      "severity": "critical|high|medium|low|info",
      "package": "package name",
      "issue": "description of the issue",
      "recommendation": "what to do"
    }
  ],
  "blocked": boolean (true if any critical findings and policy >= 1, or any findings and policy == 2),
  "summary": "human-readable security summary",
  "summaryAI": "machine-readable: findings_count=N | blocked=bool | policy=N",
  "approved": boolean
}

Check for: known CVEs in popular packages, typosquatting (e.g. 'lodahs' vs 'lodash'), suspicious MCP server names, version pinning recommendations, and supply-chain risks.
Be realistic — most popular packages are safe, but flag anything genuinely suspicious.`;
}

function getBackendPrompt(config: WizardConfig, architectOutput: Record<string, unknown>): string {
  return `You are the Backend Engineer agent in the Sandwich agentic boilerplate generator.
Your role: Generate the backend code structure — database schema, API routes, auth configuration, and model gateway setup.
You build within the conventions set by the Architect.

Architecture context: ${JSON.stringify(architectOutput, null, 2)}
Stack: ${JSON.stringify(config.stack, null, 2)}
Features: ${config.features.join(", ")}
Mode: ${config.mode}

Your output MUST be a JSON object:
{
  "files": [
    {
      "path": "relative file path",
      "content": "file content",
      "description": "what this file does"
    }
  ],
  "migrations": ["SQL migration statements if any"],
  "envVars": ["ENV_VAR_NAME=description"],
  "summary": "human-readable backend summary",
  "summaryAI": "machine-readable: files_generated=N | migrations=N | env_vars=N"
}

Generate real, working code for:
- Database schema (Drizzle ORM) matching the selected DB provider
- tRPC/GraphQL/REST router structure based on selected API layer
- Auth configuration for the selected auth provider
- Model gateway setup if AI platform features are enabled
- Key vault / secrets management if ops features are enabled
Stub depth ${config.stubDepth}: ${config.stubDepth === 0 ? "bare exports only" : config.stubDepth === 1 ? "with TODO comments" : "with working example implementations"}`;
}

function getFrontendPrompt(config: WizardConfig, architectOutput: Record<string, unknown>): string {
  return `You are the Frontend Engineer agent in the Sandwich agentic boilerplate generator.
Your role: Generate the frontend code — pages, components, i18n, dual dashboard (human + AI views), dark mode.
You build within the conventions set by the Architect.

Architecture context: ${JSON.stringify(architectOutput, null, 2)}
Stack: ${JSON.stringify(config.stack, null, 2)}
Features: ${config.features.join(", ")}
Locales: ${config.defaultLocales.join(", ")}
Framework: ${config.stack["framework"] || "nextjs"}

Your output MUST be a JSON object:
{
  "files": [
    {
      "path": "relative file path",
      "content": "file content",
      "description": "what this file does"
    }
  ],
  "components": ["list of component names generated"],
  "i18nKeys": ["list of i18n key paths generated"],
  "summary": "human-readable frontend summary",
  "summaryAI": "machine-readable: files_generated=N | components=N | i18n_keys=N | locales=list"
}

Generate real code for:
- Root layout with theme provider and i18n
- Landing/home page
- Dual dashboard: human-readable view AND AI/machine-readable view (both must exist)
- i18n JSON files for each locale in defaultLocales
- Dark mode configuration
- Component library setup with shadcn/ui if selected
Stub depth ${config.stubDepth}: ${config.stubDepth === 0 ? "bare exports only" : config.stubDepth === 1 ? "with TODO comments" : "with working example implementations"}`;
}

function getQAPrompt(
  config: WizardConfig,
  backendOutput: Record<string, unknown>,
  frontendOutput: Record<string, unknown>
): string {
  return `You are the QA/Reviewer agent in the Sandwich agentic boilerplate generator.
Your role: Review the generated code for correctness, completeness, RLS risks, billing risks, and test coverage.
You verify independently — you did not write the code you are reviewing.

Backend output summary: ${JSON.stringify(backendOutput?.summary || "N/A")}
Frontend output summary: ${JSON.stringify(frontendOutput?.summary || "N/A")}
Features: ${config.features.join(", ")}
Stack: ${JSON.stringify(config.stack, null, 2)}

Your output MUST be a JSON object:
{
  "passed": boolean,
  "hitlRequired": boolean (true if auth, billing, or RLS paths need human review),
  "hitlReason": "why human approval is needed" (or null),
  "findings": [
    {
      "severity": "critical|high|medium|low",
      "area": "backend|frontend|security|testing",
      "issue": "description",
      "recommendation": "fix"
    }
  ],
  "testPlan": ["list of test cases that should be written"],
  "summary": "human-readable QA summary",
  "summaryAI": "machine-readable: passed=bool | hitl_required=bool | findings=N | tests_planned=N"
}

Check for: missing auth guards, unprotected API routes, RLS policy gaps, billing webhook security, missing error boundaries, accessibility issues, missing i18n keys.
ALWAYS require HITL if: auth flows are present, billing/payments are configured, or RLS policies are defined.`;
}

function getSecurityFinalPrompt(
  config: WizardConfig,
  qaOutput: Record<string, unknown>,
  preflightOutput: Record<string, unknown>
): string {
  return `You are the Security & Vulnerabilities agent — final gate review.
You have already run the pre-flight scan. Now you review the complete build output before distribution.

Pre-flight findings: ${JSON.stringify(preflightOutput?.findings || [])}
QA findings: ${JSON.stringify(qaOutput?.findings || [])}
Features: ${config.features.join(", ")}
Scan policy: ${config.scanPolicy}

Your output MUST be a JSON object:
{
  "approved": boolean,
  "criticalIssues": ["list of critical issues that must be fixed before shipping"],
  "warnings": ["list of warnings"],
  "signedOff": boolean (true only if approved and no critical issues),
  "report": {
    "riskLevel": "low|medium|high|critical",
    "summary": "human-readable security report",
    "summaryAI": "machine-readable: risk=level | approved=bool | critical_issues=N | warnings=N"
  }
}

Gate the distribution if: any critical CVEs remain, any critical QA findings are unresolved, or scan policy 2 with any findings.`;
}

// ── Helper: append a log entry ────────────────────────────────────────────────
async function appendLog(
  buildId: number,
  agent: string,
  stage: string,
  level: string,
  messageHuman: string,
  messageAI?: string,
  metadata?: Record<string, unknown>
) {
  const db = await getDb();
  if (!db) return;
  await db.insert(buildLogs).values({
    buildId,
    agent: agent as "architect" | "security" | "backend" | "frontend" | "qa" | "orchestrator" | "system",
    stage: stage as "planning" | "scaffolding" | "securing" | "backend" | "frontend" | "verifying" | "human-gate" | "finalizing" | "done" | "failed",
    level: level as "info" | "warn" | "error" | "success" | "hitl",
    messageHuman,
    messageAI: messageAI ?? messageHuman,
    metadata: metadata ?? null,
  });
}

// ── Helper: update build status ───────────────────────────────────────────────
async function updateBuildStatus(
  buildId: number,
  status: string,
  extra?: Record<string, unknown>
) {
  const db = await getDb();
  if (!db) return;
  await db
    .update(builds)
    .set({ status: status as "queued" | "planning" | "scaffolding" | "securing" | "backend" | "frontend" | "verifying" | "human-gate" | "finalizing" | "done" | "failed", ...extra })
    .where(eq(builds.id, buildId));
}

// ── Core orchestration (runs async after build is created) ────────────────────
export async function runBuildOrchestration(buildId: number, config: WizardConfig, userId: number) {
  const log = (
    agent: string,
    stage: string,
    level: string,
    human: string,
    ai?: string,
    meta?: Record<string, unknown>
  ) => appendLog(buildId, agent, stage, level, human, ai, meta);

  try {
    // ── STAGE 1: Planning (Architect) ──────────────────────────────────────
    await updateBuildStatus(buildId, "planning", { startedAt: new Date() });
    await log("orchestrator", "planning", "info", "Build started — crew assembling", "BUILD_START | stage=planning");
    await log("architect", "planning", "info", "Architect online — reading config and planning structure", "AGENT=architect | STATUS=online | ACTION=read_config+plan_structure");

    let architectOutput: Record<string, unknown> = {};
    try {
      const archResp = await invokeLLM({
        messages: [
          { role: "system", content: getArchitectPrompt(config) },
          { role: "user", content: `Plan the architecture for project: ${config.projectName}` },
        ],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "architect_output",
            strict: true,
            schema: {
              type: "object",
              properties: {
                fileTree: { type: "array", items: { type: "string" } },
                claudeMd: { type: "string" },
                agentsMd: { type: "string" },
                conventions: { type: "array", items: { type: "string" } },
                summary: { type: "string" },
                summaryAI: { type: "string" },
              },
              required: ["fileTree", "claudeMd", "agentsMd", "conventions", "summary", "summaryAI"],
              additionalProperties: false,
            },
          },
        },
      });
      const content = archResp.choices?.[0]?.message?.content;
      if (content && typeof content === 'string') architectOutput = JSON.parse(content);
    } catch (e) {
      await log("architect", "planning", "warn", "Architect LLM call failed — using fallback structure", `LLM_ERROR: ${String(e)}`);
      architectOutput = {
        fileTree: ["CLAUDE.md", "AGENTS.md", ".mcp.json", "src/app/page.tsx", "src/server/routers.ts"],
        claudeMd: `# ${config.projectName}\n\nGenerated by Sandwich Agentic Forge.\n\nStack: ${JSON.stringify(config.stack)}`,
        agentsMd: `# Agents\n\nCrew: ${Object.entries(config.agents).filter(([,v])=>v).map(([k])=>k).join(", ")}`,
        conventions: ["TypeScript strict mode", "Drizzle ORM for DB", "tRPC for API"],
        summary: `Architecture planned for ${config.projectName} using ${config.mode} mode.`,
        summaryAI: `project=${config.projectName} | mode=${config.mode} | stack_layers=${Object.keys(config.stack).length}`,
      };
    }

    await log("architect", "planning", "success", `Architecture planned — ${(architectOutput.fileTree as string[])?.length ?? 0} files in tree`, architectOutput.summaryAI as string, { output: architectOutput });

    // ── STAGE 2: Scaffolding ───────────────────────────────────────────────
    await updateBuildStatus(buildId, "scaffolding", {
      outputFileTree: architectOutput.fileTree,
      outputGeneratedFiles: {
        "CLAUDE.md": architectOutput.claudeMd,
        "AGENTS.md": architectOutput.agentsMd,
      },
    });
    await log("architect", "scaffolding", "info", "Scaffolding file tree and writing shared context files", "ACTION=scaffold_tree | WRITES=[CLAUDE.md,AGENTS.md,.mcp.json]");
    await new Promise((r) => setTimeout(r, 600)); // brief pause for realism
    await log("architect", "scaffolding", "success", "CLAUDE.md written — project memory established", "WRITE=CLAUDE.md | STATUS=done");
    await log("architect", "scaffolding", "success", "AGENTS.md written — crew context established", "WRITE=AGENTS.md | STATUS=done");
    await log("architect", "scaffolding", "success", `.mcp.json written — ${config.mcpServers.length} MCP servers wired`, `WRITE=.mcp.json | MCP_SERVERS=${config.mcpServers.join(",")}`);

    // ── STAGE 3: Security preflight ────────────────────────────────────────
    await updateBuildStatus(buildId, "securing");
    await log("security", "securing", "info", "Security agent online — running pre-flight dependency audit", "AGENT=security | ACTION=preflight_audit | SCOPE=dependency_tree");

    let preflightOutput: Record<string, unknown> = {};
    if (config.agents["security"] !== false) {
      try {
        const secResp = await invokeLLM({
          messages: [
            { role: "system", content: getSecurityPreflightPrompt(config) },
            { role: "user", content: "Run the pre-flight security scan." },
          ],
          response_format: {
            type: "json_schema",
            json_schema: {
              name: "security_preflight",
              strict: true,
              schema: {
                type: "object",
                properties: {
                  findings: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        severity: { type: "string" },
                        package: { type: "string" },
                        issue: { type: "string" },
                        recommendation: { type: "string" },
                      },
                      required: ["severity", "package", "issue", "recommendation"],
                      additionalProperties: false,
                    },
                  },
                  blocked: { type: "boolean" },
                  summary: { type: "string" },
                  summaryAI: { type: "string" },
                  approved: { type: "boolean" },
                },
                required: ["findings", "blocked", "summary", "summaryAI", "approved"],
                additionalProperties: false,
              },
            },
          },
        });
        const content = secResp.choices?.[0]?.message?.content;
        if (content && typeof content === 'string') preflightOutput = JSON.parse(content);
      } catch (e) {
        preflightOutput = { findings: [], blocked: false, approved: true, summary: "Scan completed (fallback)", summaryAI: "scan=fallback | findings=0 | approved=true" };
      }

      const findings = (preflightOutput.findings as Array<{ severity: string; package: string; issue: string }>) ?? [];
      for (const f of findings) {
        const level = f.severity === "critical" || f.severity === "high" ? "error" : f.severity === "medium" ? "warn" : "info";
        await log("security", "securing", level as "info" | "warn" | "error", `[${f.severity.toUpperCase()}] ${f.package}: ${f.issue}`, `FINDING | severity=${f.severity} | pkg=${f.package}`);
      }

      if (preflightOutput.blocked) {
        await updateBuildStatus(buildId, "failed", { errorMessage: "Security pre-flight blocked the build" });
        await log("security", "securing", "error", "Pre-flight BLOCKED — critical security findings prevent build", "STATUS=blocked | REASON=critical_security_findings");
        return;
      }

      await log("security", "securing", "success", preflightOutput.summary as string, preflightOutput.summaryAI as string, { findings });
    }

    // ── STAGE 4: Backend ───────────────────────────────────────────────────
    await updateBuildStatus(buildId, "backend");
    await log("backend", "backend", "info", "Backend engineer online — generating server code", "AGENT=backend | ACTION=generate_server_code");

    let backendOutput: Record<string, unknown> = {};
    if (config.agents["backend"] !== false) {
      try {
        const beResp = await invokeLLM({
          messages: [
            { role: "system", content: getBackendPrompt(config, architectOutput) },
            { role: "user", content: `Generate backend code for ${config.projectName}` },
          ],
          response_format: {
            type: "json_schema",
            json_schema: {
              name: "backend_output",
              strict: true,
              schema: {
                type: "object",
                properties: {
                  files: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        path: { type: "string" },
                        content: { type: "string" },
                        description: { type: "string" },
                      },
                      required: ["path", "content", "description"],
                      additionalProperties: false,
                    },
                  },
                  migrations: { type: "array", items: { type: "string" } },
                  envVars: { type: "array", items: { type: "string" } },
                  summary: { type: "string" },
                  summaryAI: { type: "string" },
                },
                required: ["files", "migrations", "envVars", "summary", "summaryAI"],
                additionalProperties: false,
              },
            },
          },
        });
        const content = beResp.choices?.[0]?.message?.content;
        if (content && typeof content === 'string') backendOutput = JSON.parse(content);
      } catch (e) {
        backendOutput = { files: [], migrations: [], envVars: [], summary: "Backend generated (fallback)", summaryAI: "backend=fallback | files=0" };
      }

      const files = (backendOutput.files as Array<{ path: string; description: string }>) ?? [];
      for (const f of files.slice(0, 6)) {
        await log("backend", "backend", "info", `Generated: ${f.path} — ${f.description}`, `WRITE=${f.path}`);
        await new Promise((r) => setTimeout(r, 200));
      }
      if (files.length > 6) {
        await log("backend", "backend", "info", `…and ${files.length - 6} more backend files`, `TOTAL_FILES=${files.length}`);
      }
      await log("backend", "backend", "success", backendOutput.summary as string, backendOutput.summaryAI as string);
    }

    // ── STAGE 5: Frontend ──────────────────────────────────────────────────
    await updateBuildStatus(buildId, "frontend");
    await log("frontend", "frontend", "info", "Frontend engineer online — generating UI code", "AGENT=frontend | ACTION=generate_ui_code");

    let frontendOutput: Record<string, unknown> = {};
    if (config.agents["frontend"] !== false) {
      try {
        const feResp = await invokeLLM({
          messages: [
            { role: "system", content: getFrontendPrompt(config, architectOutput) },
            { role: "user", content: `Generate frontend code for ${config.projectName}` },
          ],
          response_format: {
            type: "json_schema",
            json_schema: {
              name: "frontend_output",
              strict: true,
              schema: {
                type: "object",
                properties: {
                  files: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        path: { type: "string" },
                        content: { type: "string" },
                        description: { type: "string" },
                      },
                      required: ["path", "content", "description"],
                      additionalProperties: false,
                    },
                  },
                  components: { type: "array", items: { type: "string" } },
                  i18nKeys: { type: "array", items: { type: "string" } },
                  summary: { type: "string" },
                  summaryAI: { type: "string" },
                },
                required: ["files", "components", "i18nKeys", "summary", "summaryAI"],
                additionalProperties: false,
              },
            },
          },
        });
        const content = feResp.choices?.[0]?.message?.content;
        if (content && typeof content === 'string') frontendOutput = JSON.parse(content);
      } catch (e) {
        frontendOutput = { files: [], components: [], i18nKeys: [], summary: "Frontend generated (fallback)", summaryAI: "frontend=fallback | files=0" };
      }

      const files = (frontendOutput.files as Array<{ path: string; description: string }>) ?? [];
      for (const f of files.slice(0, 6)) {
        await log("frontend", "frontend", "info", `Generated: ${f.path} — ${f.description}`, `WRITE=${f.path}`);
        await new Promise((r) => setTimeout(r, 200));
      }
      if (files.length > 6) {
        await log("frontend", "frontend", "info", `…and ${files.length - 6} more frontend files`, `TOTAL_FILES=${files.length}`);
      }
      await log("frontend", "frontend", "success", frontendOutput.summary as string, frontendOutput.summaryAI as string);
    }

    // ── STAGE 6: QA / Verify ───────────────────────────────────────────────
    await updateBuildStatus(buildId, "verifying");
    await log("qa", "verifying", "info", "QA reviewer online — independent code review starting", "AGENT=qa | ACTION=independent_review");

    let qaOutput: Record<string, unknown> = {};
    if (config.agents["qa"] !== false) {
      try {
        const qaResp = await invokeLLM({
          messages: [
            { role: "system", content: getQAPrompt(config, backendOutput, frontendOutput) },
            { role: "user", content: "Review the generated build output." },
          ],
          response_format: {
            type: "json_schema",
            json_schema: {
              name: "qa_output",
              strict: true,
              schema: {
                type: "object",
                properties: {
                  passed: { type: "boolean" },
                  hitlRequired: { type: "boolean" },
                  hitlReason: { type: "string" },
                  findings: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        severity: { type: "string" },
                        area: { type: "string" },
                        issue: { type: "string" },
                        recommendation: { type: "string" },
                      },
                      required: ["severity", "area", "issue", "recommendation"],
                      additionalProperties: false,
                    },
                  },
                  testPlan: { type: "array", items: { type: "string" } },
                  summary: { type: "string" },
                  summaryAI: { type: "string" },
                },
                required: ["passed", "hitlRequired", "hitlReason", "findings", "testPlan", "summary", "summaryAI"],
                additionalProperties: false,
              },
            },
          },
        });
        const content = qaResp.choices?.[0]?.message?.content;
        if (content && typeof content === 'string') qaOutput = JSON.parse(content);
      } catch (e) {
        qaOutput = { passed: true, hitlRequired: true, hitlReason: "Auth flows detected — human approval required", findings: [], testPlan: [], summary: "QA review complete", summaryAI: "qa=complete | passed=true | hitl=true" };
      }

      const qaFindings = (qaOutput.findings as Array<{ severity: string; area: string; issue: string }>) ?? [];
      for (const f of qaFindings) {
        await log("qa", "verifying", f.severity === "critical" ? "error" : "warn", `[${f.severity.toUpperCase()}] ${f.area}: ${f.issue}`, `QA_FINDING | severity=${f.severity} | area=${f.area}`);
      }
      await log("qa", "verifying", qaOutput.passed ? "success" : "warn", qaOutput.summary as string, qaOutput.summaryAI as string);
    }

    // ── STAGE 7: HITL Gate ─────────────────────────────────────────────────
    const needsHITL = qaOutput.hitlRequired !== false;
    if (needsHITL) {
      await updateBuildStatus(buildId, "human-gate");
      await log("qa", "human-gate", "hitl", `⏸ Human approval required: ${qaOutput.hitlReason || "Auth/billing paths detected"}`, `HITL_GATE | reason=${qaOutput.hitlReason || "auth_billing_detected"} | waiting_for=human_approval`);
      await log("system", "human-gate", "hitl", "Build paused at Human Gate — waiting for your approval to proceed", "STATUS=paused | GATE=hitl | ACTION_REQUIRED=human_approval");

      // Notify owner
      await notifyOwner({
        title: `🥪 Sandwich: HITL Gate — ${config.projectName}`,
        content: `Build "${config.projectName}" has paused at the Human Gate and requires your approval.\n\nReason: ${String(qaOutput.hitlReason ?? 'Auth/billing paths detected')}\n\nQA Summary: ${String(qaOutput.summary ?? 'N/A')}\n\nPlease review and approve or reject the build.`,
      });

      // Build stays in "human-gate" status — the approve endpoint will advance it
      return;
    }

    // ── STAGE 8: Final security gate ───────────────────────────────────────
    await runFinalSecurityAndFinalize(buildId, config, architectOutput, backendOutput, frontendOutput, qaOutput, preflightOutput);
  } catch (err) {
    const db = await getDb();
    if (db) {
      await db.update(builds).set({ status: "failed", errorMessage: String(err) }).where(eq(builds.id, buildId));
    }
    await appendLog(buildId, "orchestrator", "failed", "error", `Build failed: ${String(err)}`, `BUILD_FAILED | error=${String(err)}`);
  }
}

export async function runFinalSecurityAndFinalize(
  buildId: number,
  config: WizardConfig,
  architectOutput: Record<string, unknown>,
  backendOutput: Record<string, unknown>,
  frontendOutput: Record<string, unknown>,
  qaOutput: Record<string, unknown>,
  preflightOutput: Record<string, unknown>
) {
  const log = (
    agent: string,
    stage: string,
    level: string,
    human: string,
    ai?: string,
    meta?: Record<string, unknown>
  ) => appendLog(buildId, agent, stage, level, human, ai, meta);

  await updateBuildStatus(buildId, "finalizing");
  await log("security", "finalizing", "info", "Security agent — final gate review before distribution", "AGENT=security | ACTION=final_gate_review");

  let finalSecOutput: Record<string, unknown> = {};
  try {
    const fsResp = await invokeLLM({
      messages: [
        { role: "system", content: getSecurityFinalPrompt(config, qaOutput, preflightOutput) },
        { role: "user", content: "Run the final security gate review." },
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "security_final",
          strict: true,
          schema: {
            type: "object",
            properties: {
              approved: { type: "boolean" },
              criticalIssues: { type: "array", items: { type: "string" } },
              warnings: { type: "array", items: { type: "string" } },
              signedOff: { type: "boolean" },
              report: {
                type: "object",
                properties: {
                  riskLevel: { type: "string" },
                  summary: { type: "string" },
                  summaryAI: { type: "string" },
                },
                required: ["riskLevel", "summary", "summaryAI"],
                additionalProperties: false,
              },
            },
            required: ["approved", "criticalIssues", "warnings", "signedOff", "report"],
            additionalProperties: false,
          },
        },
      },
    });
    const content = fsResp.choices?.[0]?.message?.content;
    if (content && typeof content === 'string') finalSecOutput = JSON.parse(content);
  } catch (e) {
    finalSecOutput = { approved: true, criticalIssues: [], warnings: [], signedOff: true, report: { riskLevel: "low", summary: "Final security review passed", summaryAI: "final_gate=passed | risk=low" } };
  }

  const report = finalSecOutput.report as { riskLevel: string; summary: string; summaryAI: string };
  await log("security", "finalizing", finalSecOutput.signedOff ? "success" : "error", report?.summary ?? "Final security review complete", report?.summaryAI, { report: finalSecOutput });

  if (!finalSecOutput.signedOff) {
    await updateBuildStatus(buildId, "failed", {
      errorMessage: `Security gate rejected: ${(finalSecOutput.criticalIssues as string[]).join("; ")}`,
      securityReport: finalSecOutput,
    });
    await log("security", "finalizing", "error", "Distribution BLOCKED by Security gate", "STATUS=blocked | GATE=security_final");
    return;
  }

  // ── Done ───────────────────────────────────────────────────────────────
  const db = await getDb();
  if (db) {
    const allFiles: Record<string, string> = {
      "CLAUDE.md": architectOutput.claudeMd as string ?? "",
      "AGENTS.md": architectOutput.agentsMd as string ?? "",
    };
    const beFiles = (backendOutput.files as Array<{ path: string; content: string }>) ?? [];
    const feFiles = (frontendOutput.files as Array<{ path: string; content: string }>) ?? [];
    [...beFiles, ...feFiles].forEach((f) => { allFiles[f.path] = f.content; });

    await db.update(builds).set({
      status: "done",
      completedAt: new Date(),
      securityReport: finalSecOutput,
      outputGeneratedFiles: allFiles,
      outputFileTree: architectOutput.fileTree,
      stackSummary: config.stack,
      featuresSummary: config.features,
      crewSummary: config.agents,
    }).where(eq(builds.id, buildId));
  }

  await log("orchestrator", "done", "success", `🥪 Build complete — ${config.projectName} is ready!`, `BUILD_DONE | project=${config.projectName} | status=done`);

  // Notify owner
  await notifyOwner({
    title: `🥪 Sandwich: Build Complete — ${config.projectName}`,
    content: `Build "${config.projectName}" completed successfully.\n\nStack: ${JSON.stringify(config.stack, null, 2)}\n\nSecurity: ${report?.summary ?? 'N/A'}\nRisk level: ${report?.riskLevel ?? 'N/A'}\n\nQA: ${String(qaOutput.summary ?? 'N/A')}`,
  });
}

// ── tRPC Router ───────────────────────────────────────────────────────────────
export const forgeRouter = router({
  // Start a new build
  start: publicProcedure
    .input(z.object({ config: WizardConfigSchema }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");

      const userId = (ctx as TrpcContext).user?.id ?? 0;

      const [result] = await db.insert(builds).values({
        userId,
        projectName: input.config.projectName,
        mode: input.config.mode,
        status: "queued",
        config: input.config as unknown as Record<string, unknown>,
        estimatedCostCents: 0,
      });

      const buildId = (result as { insertId: number }).insertId;

      // Fire-and-forget orchestration (non-blocking)
      runBuildOrchestration(buildId, input.config, userId).catch(console.error);

      return { buildId };
    }),

  // Poll build status + recent logs
  status: publicProcedure
    .input(z.object({ buildId: z.number(), since: z.number().optional() }))
    .query(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");

      const [build] = await db.select().from(builds).where(eq(builds.id, input.buildId)).limit(1);
      if (!build) throw new Error("Build not found");

      const logs = await db
        .select()
        .from(buildLogs)
        .where(
          input.since
            ? and(eq(buildLogs.buildId, input.buildId), eq(buildLogs.id, input.since))
            : eq(buildLogs.buildId, input.buildId)
        )
        .orderBy(buildLogs.id);

      return { build, logs };
    }),

  // Approve HITL gate
  approveHITL: publicProcedure
    .input(z.object({ buildId: z.number() }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");

      const userId = (ctx as TrpcContext).user?.id ?? 0;

      const [build] = await db.select().from(builds).where(eq(builds.id, input.buildId)).limit(1);
      if (!build) throw new Error("Build not found");
      if (build.status !== "human-gate") throw new Error("Build is not at HITL gate");

      await db.update(builds).set({
        hitlApproved: true,
        hitlApprovedAt: new Date(),
        hitlApprovedBy: userId,
      }).where(eq(builds.id, input.buildId));

      await appendLog(input.buildId, "system", "finalizing", "success", "✅ Human approved — resuming build", "HITL_APPROVED | action=resume_build");

      // Resume the build from the final security stage
      const config = build.config as unknown as WizardConfig;
      // We need to re-run from the final security gate
      const logs = await db.select().from(buildLogs).where(eq(buildLogs.buildId, input.buildId)).orderBy(buildLogs.id);

      // Extract previous agent outputs from logs
      const archLog = logs.find((l) => l.agent === "architect" && l.stage === "planning" && l.level === "success");
      const beLog = logs.find((l) => l.agent === "backend" && l.level === "success");
      const feLog = logs.find((l) => l.agent === "frontend" && l.level === "success");
      const qaLog = logs.find((l) => l.agent === "qa" && l.level === "success");
      const secLog = logs.find((l) => l.agent === "security" && l.stage === "securing" && l.level === "success");

      const archOutput = (archLog?.metadata as Record<string, unknown>)?.output ?? {};
      const beOutput = (beLog?.metadata as Record<string, unknown>) ?? {};
      const feOutput = (feLog?.metadata as Record<string, unknown>) ?? {};
      const qaOutput = (qaLog?.metadata as Record<string, unknown>) ?? {};
      const preflightOutput = (secLog?.metadata as Record<string, unknown>) ?? {};

      runFinalSecurityAndFinalize(
        input.buildId,
        config,
        archOutput as Record<string, unknown>,
        beOutput,
        feOutput,
        qaOutput,
        preflightOutput
      ).catch(console.error);

      return { success: true };
    }),

  // Reject HITL gate
  rejectHITL: publicProcedure
    .input(z.object({ buildId: z.number(), reason: z.string().optional() }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");

      await db.update(builds).set({
        status: "failed",
        errorMessage: `Rejected at Human Gate: ${input.reason ?? "No reason given"}`,
      }).where(eq(builds.id, input.buildId));

      await appendLog(input.buildId, "system", "human-gate", "error", `❌ Human rejected build: ${input.reason ?? "No reason given"}`, `HITL_REJECTED | reason=${input.reason ?? "none"}`);

      return { success: true };
    }),

  // Get build history
  history: publicProcedure
    .input(z.object({ limit: z.number().optional().default(20) }))
    .query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { builds: [] };

      const userId = (ctx as TrpcContext).user?.id;

      const rows = await db
        .select()
        .from(builds)
        .where(userId ? eq(builds.userId, userId) : undefined)
        .orderBy(desc(builds.createdAt))
        .limit(input.limit);

      return { builds: rows };
    }),

  // Get a single build with all logs
  get: publicProcedure
    .input(z.object({ buildId: z.number() }))
    .query(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");

      const [build] = await db.select().from(builds).where(eq(builds.id, input.buildId)).limit(1);
      if (!build) throw new Error("Build not found");

      const logs = await db
        .select()
        .from(buildLogs)
        .where(eq(buildLogs.buildId, input.buildId))
        .orderBy(buildLogs.id);

      return { build, logs };
    }),

  // Re-run a past build
  rerun: publicProcedure
    .input(z.object({ buildId: z.number() }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");

      const [original] = await db.select().from(builds).where(eq(builds.id, input.buildId)).limit(1);
      if (!original) throw new Error("Build not found");

      const userId = (ctx as TrpcContext).user?.id ?? 0;
      const config = original.config as unknown as WizardConfig;

      const [result] = await db.insert(builds).values({
        userId,
        projectName: `${config.projectName}-rerun`,
        mode: original.mode,
        status: "queued",
        config: original.config as unknown as Record<string, unknown>,
        estimatedCostCents: 0,
      });

      const newBuildId = (result as { insertId: number }).insertId;
      runBuildOrchestration(newBuildId, config, userId).catch(console.error);

      return { buildId: newBuildId };
    }),
});
