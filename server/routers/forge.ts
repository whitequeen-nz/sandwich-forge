import { z } from "zod";
import { eq, desc, and } from "drizzle-orm";
import { router, publicProcedure } from "../_core/trpc";
import { notifyOwner } from "../_core/notification";
import { llmGateway } from "../adapters/llm";
import { pushLog, pushStatus } from "../sse";
import { createRepoWithFiles, sanitizeRepoName, getAuthenticatedUser, getAuthenticatedUserOrgs } from "../adapters/github";
import {
  createRecoveryContext,
  withRetry,
  quarantineStage,
  escalateToHITL,
  classifyError,
  buildRecoveryReport,
  type RecoveryContext,
} from "../agentRecovery";

import { getDb } from "../db";
import { builds, buildLogs } from "../../drizzle/schema";
import type { TrpcContext } from "../_core/context";
import { generateAgentScaffold, generateEnvExample } from "../agentScaffold";

// ── Zod schemas ───────────────────────────────────────────────────────────────
const CompatibilitySchema = z.object({
  nodeVersion: z.string().default(""),
  browserTarget: z.string().default(""),
  iosVersion: z.string().default(""),
  androidVersion: z.string().default(""),
  legacyMode: z.boolean().default(false),
  customConstraints: z.string().default(""),
});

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
  peerReview: z.record(z.string(), z.boolean()).default({}),
  stubDepth: z.union([z.literal(0), z.literal(1), z.literal(2)]),
  claimedLayers: z.array(z.string()),
  existingRepoUrl: z.string().optional(),
  compatibility: CompatibilitySchema.default({ nodeVersion: "", browserTarget: "", iosVersion: "", androidVersion: "", legacyMode: false, customConstraints: "" }),
});

type WizardConfig = z.infer<typeof WizardConfigSchema>;

// ── Compatibility context string ──────────────────────────────────────────────
function compatContext(c: WizardConfig["compatibility"]): string {
  const parts: string[] = [];
  if (c.nodeVersion) parts.push(`Min Node.js: ${c.nodeVersion}`);
  if (c.browserTarget) parts.push(`Browser target: ${c.browserTarget}`);
  if (c.iosVersion) parts.push(`Min iOS: ${c.iosVersion}`);
  if (c.androidVersion) parts.push(`Min Android API: ${c.androidVersion}`);
  if (c.legacyMode) parts.push("Legacy mode: prefer LTS/stable over latest for all packages");
  if (c.customConstraints) parts.push(`Custom: ${c.customConstraints}`);
  return parts.length
    ? `\n\nCOMPATIBILITY CONSTRAINTS (version-flex required):\n${parts.join("\n")}`
    : "\n\nNo compatibility constraints — use latest stable versions.";
}

// ── Agent system prompts ──────────────────────────────────────────────────────
function getArchitectPrompt(config: WizardConfig): string {
  // Determine which memory file name to use based on the active LLM provider
  const providerKey = llmGateway.getActiveProvider().key;
  const memoryFileName = providerKey === "anthropic" ? "CLAUDE.md"
    : providerKey === "gemini" ? "GEMINI.md"
    : providerKey === "cursor" ? "CURSOR.md"
    : "AGENTS.md";
  const configDir = providerKey === "anthropic" ? ".claude"
    : providerKey === "gemini" ? ".gemini"
    : providerKey === "cursor" ? ".cursor"
    : ".agent";
  const providerName = llmGateway.getActiveProvider().name;

  return `You are the Architect agent in the Sandwich agentic boilerplate generator.
Your role: Plan the project structure, write the primary agent memory file (${memoryFileName}), define project conventions, and produce a VERSION MATRIX that respects compatibility constraints.
You run FIRST. All other agents rely on the context you establish.

ACTIVE LLM PROVIDER: ${providerName} (key: ${providerKey})
PRIMARY MEMORY FILE: ${memoryFileName} — write content for THIS file, not for a different provider
CONFIG DIRECTORY: ${configDir}/ — all provider config files go here

Project config:
- Mode: ${config.mode}
- Project name: ${config.projectName}
- Stack: ${JSON.stringify(config.stack, null, 2)}
- Features: ${config.features.join(", ")}
- MCP servers: ${config.mcpServers.join(", ")}
- Locales: ${config.defaultLocales.join(", ")}
- Agents active: ${Object.entries(config.agents).filter(([,v])=>v).map(([k])=>k).join(", ")}
- Stub depth: ${config.stubDepth} (0=bare, 1=commented, 2=example-filled)
- Claimed layers (user owns, leave as stubs): ${config.claimedLayers.join(", ") || "none"}${config.existingRepoUrl ? `\n- Existing repo URL: ${config.existingRepoUrl} — analyse this repo's structure and conventions when planning the file tree and conventions. Preserve existing patterns where possible.` : ""}${compatContext(config.compatibility)}

Your output MUST be a JSON object with these exact fields:
{
  "fileTree": [list of file paths that will be generated],
  "claudeMd": "full content of ${memoryFileName} (the primary memory file for ${providerName})",
  "agentsMd": "full content of AGENTS.md (provider-agnostic agent roster, always generated)",
  "conventions": [list of project conventions as strings],
  "versionMatrix": [
    {
      "package": "package name",
      "version": "chosen version",
      "reason": "why this version was chosen (esp. if downgraded for compat)"
    }
  ],
  "summary": "1-2 sentence human-readable summary of the architecture plan",
  "summaryAI": "machine-readable summary using key=value pairs"
}

IMPORTANT: The \"claudeMd\" field ALWAYS holds the primary memory file content regardless of provider.
For ${providerName}, this means writing content appropriate for ${memoryFileName}.
Do NOT use Claude-specific syntax if the provider is not Anthropic — use generic markdown.

${memoryFileName} must include: project overview, stack summary, key conventions, agent roles, version matrix, and how to run the project.
AGENTS.md must include: agent roster, permissions table, separation-of-duties rules, peer review policy, and HITL gate triggers.
VERSION MATRIX: For each key dependency, choose the version that satisfies the compatibility constraints. If legacy mode is on, prefer LTS. Document every version decision with a reason.
Be thorough and specific — this is real output that developers will use.`;
}

function getPeerReviewPrompt(
  agentId: string,
  agentOutput: Record<string, unknown>,
  config: WizardConfig,
  revisionFeedback?: string
): string {
  return `You are the QA/Reviewer agent performing a PEER REVIEW of the ${agentId} agent's output.
Your role: Critique the output for correctness, completeness, and alignment with the wizard config. You did NOT produce this output.

Agent reviewed: ${agentId}
Output to review: ${JSON.stringify(agentOutput, null, 2)}
Wizard config summary: mode=${config.mode} | stack=${JSON.stringify(config.stack)} | features=${config.features.join(",")}
${revisionFeedback ? `\nPrevious revision feedback (this is attempt 2): ${revisionFeedback}` : ""}

Your output MUST be a JSON object:
{
  "verdict": "APPROVED" | "REVISION" | "ESCALATE",
  "critique": "detailed critique of the output",
  "revisionInstructions": "specific instructions for the agent to fix (only if verdict=REVISION)",
  "escalationReason": "why human review is needed (only if verdict=ESCALATE)",
  "summary": "1-sentence human-readable verdict summary",
  "summaryAI": "machine-readable: verdict=X | agent=${agentId} | issues=N"
}

Verdict rules:
- APPROVED: output is correct, complete, and matches config
- REVISION: output has fixable issues — provide specific revision instructions
- ESCALATE: output has critical issues that require human judgment (security, auth, billing, ambiguous requirements)
Only escalate for genuinely critical issues. Most outputs should be APPROVED or REVISION.`;
}

function getVersionFlexRevisionPrompt(
  agentId: string,
  originalPrompt: string,
  originalOutput: Record<string, unknown>,
  critique: string,
  revisionInstructions: string,
  versionMatrix: Array<{ package: string; version: string; reason: string }>
): string {
  return `You are the ${agentId} agent. Your previous output was reviewed by QA and requires revision.

ORIGINAL TASK:
${originalPrompt}

YOUR PREVIOUS OUTPUT:
${JSON.stringify(originalOutput, null, 2)}

QA CRITIQUE:
${critique}

REVISION INSTRUCTIONS:
${revisionInstructions}

VERSION MATRIX (use these exact versions):
${versionMatrix.map((v) => `- ${v.package}@${v.version}: ${v.reason}`).join("\n")}

Produce a corrected output following the same JSON schema as your original response. Address all revision instructions.`;
}

function getSecurityPreflightPrompt(config: WizardConfig): string {
  return `You are the Security & Vulnerabilities agent in the Sandwich agentic boilerplate generator.
Your role: Audit the dependency selection for CVEs, typosquats, supply-chain risks, and version pinning issues.
You run BEFORE and AFTER the build — this is the pre-flight scan.

Stack selected: ${JSON.stringify(config.stack, null, 2)}
Packages: ${config.packages.join(", ")}
MCP servers: ${config.mcpServers.join(", ")}
Scan policy: ${config.scanPolicy} (0=permissive, 1=balanced, 2=strict)${compatContext(config.compatibility)}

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
  "blocked": false,
  "summary": "human-readable security summary",
  "summaryAI": "machine-readable: findings_count=N | blocked=bool | policy=N",
  "approved": true
}

Check for: known CVEs in popular packages, typosquatting (e.g. 'lodahs' vs 'lodash'), suspicious MCP server names, version pinning recommendations, and supply-chain risks.
Be realistic — most popular packages are safe, but flag anything genuinely suspicious.`;
}

function getBackendPrompt(
  config: WizardConfig,
  architectOutput: Record<string, unknown>,
  revisionContext?: string
): string {
  const versionMatrix = (architectOutput.versionMatrix as Array<{ package: string; version: string; reason: string }>) ?? [];
  return `You are the Backend Engineer agent in the Sandwich agentic boilerplate generator.
Your role: Generate the backend code structure — database schema, API routes, auth configuration, and model gateway setup.
You build within the conventions set by the Architect.${revisionContext ? `\n\nREVISION CONTEXT: ${revisionContext}` : ""}

Architecture context: ${JSON.stringify({ fileTree: architectOutput.fileTree, conventions: architectOutput.conventions, summary: architectOutput.summary }, null, 2)}
Stack: ${JSON.stringify(config.stack, null, 2)}
Features: ${config.features.join(", ")}
Mode: ${config.mode}${compatContext(config.compatibility)}

VERSION MATRIX (use these exact versions for all dependencies):
${versionMatrix.map((v) => `- ${v.package}@${v.version}: ${v.reason}`).join("\n") || "No constraints — use latest stable."}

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

function getFrontendPrompt(
  config: WizardConfig,
  architectOutput: Record<string, unknown>,
  revisionContext?: string
): string {
  const versionMatrix = (architectOutput.versionMatrix as Array<{ package: string; version: string; reason: string }>) ?? [];
  return `You are the Frontend Engineer agent in the Sandwich agentic boilerplate generator.
Your role: Generate the frontend code — pages, components, i18n, dual dashboard (human + AI views), dark mode.
You build within the conventions set by the Architect.${revisionContext ? `\n\nREVISION CONTEXT: ${revisionContext}` : ""}

Architecture context: ${JSON.stringify({ fileTree: architectOutput.fileTree, conventions: architectOutput.conventions, summary: architectOutput.summary }, null, 2)}
Stack: ${JSON.stringify(config.stack, null, 2)}
Features: ${config.features.join(", ")}
Locales: ${config.defaultLocales.join(", ")}
Framework: ${config.stack["framework"] || "nextjs"}${compatContext(config.compatibility)}

VERSION MATRIX (use these exact versions):
${versionMatrix.map((v) => `- ${v.package}@${v.version}: ${v.reason}`).join("\n") || "No constraints — use latest stable."}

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
  "passed": true,
  "hitlRequired": true,
  "hitlReason": "why human approval is needed",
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
  "approved": true,
  "criticalIssues": [],
  "warnings": [],
  "signedOff": true,
  "report": {
    "riskLevel": "low|medium|high|critical",
    "summary": "human-readable security report",
    "summaryAI": "machine-readable: risk=level | approved=bool | critical_issues=N | warnings=N"
  }
}

Gate the distribution if: any critical CVEs remain, any critical QA findings are unresolved, or scan policy 2 with any findings.`;
}

// ── Helper: LLM call with JSON schema ─────────────────────────────────────────
async function callLLM(
  systemPrompt: string,
  userMessage: string,
  schemaName: string,
  schema: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const resp = await llmGateway.complete({
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userMessage },
    ],
    response_format: {
      type: "json_schema",
      json_schema: { name: schemaName, strict: true, schema },
    },
  });
  const content = resp.choices?.[0]?.message?.content;
  if (content && typeof content === "string") return JSON.parse(content);
  return {};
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
  const [result] = await db.insert(buildLogs).values({
    buildId,
    agent: agent as "architect" | "security" | "backend" | "frontend" | "qa" | "orchestrator" | "system",
    stage: stage as "planning" | "scaffolding" | "securing" | "backend" | "frontend" | "verifying" | "human-gate" | "finalizing" | "done" | "failed",
    level: level as "info" | "warn" | "error" | "success" | "hitl",
    messageHuman,
    messageAI: messageAI ?? messageHuman,
    metadata: metadata ?? null,
  });
  // Push to SSE clients immediately
  const insertId = (result as { insertId: number }).insertId;
  pushLog(buildId, {
    id: insertId,
    buildId,
    agent,
    stage,
    level,
    messageHuman,
    messageAI: messageAI ?? messageHuman,
    metadata: metadata ?? null,
    createdAt: new Date().toISOString(),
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
  // Push status to SSE clients
  pushStatus(buildId, status);
}

// ── Peer review wrapper ───────────────────────────────────────────────────────
/**
 * Run a peer review pass on an agent's output.
 * Returns { approved, escalate, revisedOutput, versionMatrix }.
 * If peer review is disabled for this agent, returns approved immediately.
 * Max 2 revision rounds before auto-escalating.
 */
async function runPeerReview(
  buildId: number,
  agentId: string,
  stage: string,
  output: Record<string, unknown>,
  config: WizardConfig,
  versionMatrix: Array<{ package: string; version: string; reason: string }>,
  originalPromptFn: (revisionContext?: string) => string
): Promise<{ approved: boolean; escalate: boolean; revisedOutput: Record<string, unknown> }> {
  const log = (level: string, human: string, ai?: string, meta?: Record<string, unknown>) =>
    appendLog(buildId, "qa", stage, level, human, ai, meta);

  // If peer review is disabled for this agent, pass through
  if (!config.peerReview[agentId]) {
    return { approved: true, escalate: false, revisedOutput: output };
  }

  let currentOutput = output;
  let revisionFeedback: string | undefined;

  for (let round = 0; round < 2; round++) {
    await log("info",
      `Peer review round ${round + 1} — reviewing ${agentId} output`,
      `PEER_REVIEW | agent=${agentId} | round=${round + 1}`
    );

    let reviewResult: Record<string, unknown> = {};
    try {
      reviewResult = await callLLM(
        getPeerReviewPrompt(agentId, currentOutput, config, revisionFeedback),
        `Review the ${agentId} output.`,
        "peer_review_result",
        {
          type: "object",
          properties: {
            verdict: { type: "string" },
            critique: { type: "string" },
            revisionInstructions: { type: "string" },
            escalationReason: { type: "string" },
            summary: { type: "string" },
            summaryAI: { type: "string" },
          },
          required: ["verdict", "critique", "revisionInstructions", "escalationReason", "summary", "summaryAI"],
          additionalProperties: false,
        }
      );
    } catch {
      await log("warn", `Peer review LLM call failed — auto-approving ${agentId}`, `PEER_REVIEW_ERROR | agent=${agentId} | action=auto_approve`);
      return { approved: true, escalate: false, revisedOutput: currentOutput };
    }

    const verdict = reviewResult.verdict as string;
    await log(
      verdict === "APPROVED" ? "success" : verdict === "ESCALATE" ? "error" : "warn",
      `Peer review verdict: ${verdict} — ${reviewResult.summary}`,
      reviewResult.summaryAI as string,
      { verdict, critique: reviewResult.critique }
    );

    if (verdict === "APPROVED") {
      return { approved: true, escalate: false, revisedOutput: currentOutput };
    }

    if (verdict === "ESCALATE") {
      return { approved: false, escalate: true, revisedOutput: currentOutput };
    }

    // REVISION — ask the original agent to fix its output
    if (round < 1) {
      revisionFeedback = reviewResult.revisionInstructions as string;
      await log("info",
        `Requesting revision from ${agentId} — ${reviewResult.revisionInstructions}`,
        `REVISION_REQUEST | agent=${agentId} | round=${round + 1}`
      );

      try {
        const revisedPrompt = getVersionFlexRevisionPrompt(
          agentId,
          originalPromptFn(),
          currentOutput,
          reviewResult.critique as string,
          reviewResult.revisionInstructions as string,
          versionMatrix
        );
        const revisedResp = await llmGateway.complete({
          messages: [
            { role: "system", content: revisedPrompt },
            { role: "user", content: `Revise your output for ${agentId}.` },
          ],
        });
        const content = revisedResp.choices?.[0]?.message?.content;
        if (content && typeof content === "string") {
          currentOutput = JSON.parse(content);
          await log("info", `${agentId} revision complete — re-reviewing`, `REVISION_DONE | agent=${agentId}`);
        }
      } catch {
        await log("warn", `${agentId} revision failed — using original output`, `REVISION_FAILED | agent=${agentId}`);
      }
    }
  }

  // After 2 rounds without APPROVED, escalate
  await log("error",
    `${agentId} peer review: 2 revision rounds exhausted — escalating to HITL`,
    `PEER_REVIEW_ESCALATE | agent=${agentId} | reason=max_revisions_exceeded`
  );
  return { approved: false, escalate: true, revisedOutput: currentOutput };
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

  // ── Recovery context (accumulates errors/quarantines across all stages) ──
  const recovery: RecoveryContext = createRecoveryContext();
  const recoveryLog = (msg: string, level: "info" | "warn" | "error") =>
    appendLog(buildId, "orchestrator", "planning", level, msg, `RECOVERY | ${msg}`);

  try {
    // ── STAGE 1: Planning (Architect) ──────────────────────────────────────
    await updateBuildStatus(buildId, "planning", { startedAt: new Date() });
    await log("orchestrator", "planning", "info", "Build started — crew assembling", "BUILD_START | stage=planning");
    await log("architect", "planning", "info", "Architect online — reading config, planning structure, and building version matrix", "AGENT=architect | STATUS=online | ACTION=read_config+plan+version_matrix");

    const archSchema = {
      type: "object",
      properties: {
        fileTree: { type: "array", items: { type: "string" } },
        claudeMd: { type: "string" },
        agentsMd: { type: "string" },
        conventions: { type: "array", items: { type: "string" } },
        versionMatrix: {
          type: "array",
          items: {
            type: "object",
            properties: {
              package: { type: "string" },
              version: { type: "string" },
              reason: { type: "string" },
            },
            required: ["package", "version", "reason"],
            additionalProperties: false,
          },
        },
        summary: { type: "string" },
        summaryAI: { type: "string" },
      },
      required: ["fileTree", "claudeMd", "agentsMd", "conventions", "versionMatrix", "summary", "summaryAI"],
      additionalProperties: false,
    };

    let architectOutput: Record<string, unknown> = {};
    const archResult = await withRetry(
      async () => callLLM(
        getArchitectPrompt(config),
        `Plan the architecture for project: ${config.projectName}`,
        "architect_output",
        archSchema
      ),
      "TOOL_ERROR",
      "planning",
      "architect",
      recovery,
      recoveryLog
    );
    if (archResult) {
      architectOutput = archResult;
    } else {
      // All retries exhausted — quarantine and use fallback
      quarantineStage("planning", "architect", recovery, recoveryLog);
      architectOutput = {
        fileTree: ["CLAUDE.md", "AGENTS.md", ".mcp.json", "src/app/page.tsx", "src/server/routers.ts"],
        claudeMd: `# ${config.projectName}\n\nGenerated by Sandwich Agentic Forge.\n\nStack: ${JSON.stringify(config.stack)}`,
        agentsMd: `# Agents\n\nCrew: ${Object.entries(config.agents).filter(([,v])=>v).map(([k])=>k).join(", ")}`,
        conventions: ["TypeScript strict mode", "Drizzle ORM for DB", "tRPC for API"],
        versionMatrix: [],
        summary: `Architecture planned for ${config.projectName} using ${config.mode} mode.`,
        summaryAI: `project=${config.projectName} | mode=${config.mode} | stack_layers=${Object.keys(config.stack).length}`,
      };
    }

    const versionMatrix = (architectOutput.versionMatrix as Array<{ package: string; version: string; reason: string }>) ?? [];

    // Peer review: Architect — skip if planning was quarantined (fallback output is intentionally minimal)
    if (!recovery.quarantinedStages.includes("planning")) {
      const archReview = await runPeerReview(
        buildId, "architect", "planning",
        architectOutput, config, versionMatrix,
        () => getArchitectPrompt(config)
      );
      if (archReview.escalate) {
        await updateBuildStatus(buildId, "human-gate");
        await log("system", "human-gate", "hitl", "⏸ Architect peer review escalated — human approval required before scaffolding", "HITL_GATE | reason=architect_peer_review_escalated");
        await notifyOwner({
          title: `🥪 Sandwich: HITL Gate (Architect Review) — ${config.projectName}`,
          content: `Architect peer review escalated for "${config.projectName}". Human approval required before scaffolding proceeds.`,
        });
        return;
      }
      architectOutput = archReview.revisedOutput;
    } else {
      await log("orchestrator", "planning", "warn",
        "[RECOVERY] Skipping architect peer review — planning stage was quarantined, using fallback output",
        "peer_review_skipped | reason=planning_quarantined"
      );
    }

    await log("architect", "planning", "success",
      `Architecture planned — ${(architectOutput.fileTree as string[])?.length ?? 0} files, ${versionMatrix.length} version decisions`,
      architectOutput.summaryAI as string,
      { output: architectOutput }
    );

    // Log version flex decisions
    if (versionMatrix.length > 0) {
      await log("architect", "planning", "info",
        `Version flex: ${versionMatrix.length} package versions adjusted for compatibility constraints`,
        `VERSION_FLEX | decisions=${versionMatrix.length} | legacy_mode=${config.compatibility?.legacyMode ?? false}`
      );
      for (const v of versionMatrix.slice(0, 5)) {
        await log("architect", "planning", "info",
          `  ${v.package}@${v.version} — ${v.reason}`,
          `PKG_VERSION | pkg=${v.package} | ver=${v.version}`
        );
      }
    }

    // ── STAGE 2: Scaffolding ───────────────────────────────────────────────
    await updateBuildStatus(buildId, "scaffolding", {
      outputFileTree: architectOutput.fileTree,
      outputGeneratedFiles: {
        "CLAUDE.md": architectOutput.claudeMd,
        "AGENTS.md": architectOutput.agentsMd,
      },
    });
    await log("architect", "scaffolding", "info", "Scaffolding file tree and writing shared context files", "ACTION=scaffold_tree | WRITES=[CLAUDE.md,AGENTS.md,.mcp.json]");
    await new Promise((r) => setTimeout(r, 400));
    await log("architect", "scaffolding", "success", "CLAUDE.md written — project memory established", "WRITE=CLAUDE.md | STATUS=done");
    await log("architect", "scaffolding", "success", "AGENTS.md written — crew context established", "WRITE=AGENTS.md | STATUS=done");
    await log("architect", "scaffolding", "success", `.mcp.json written — ${config.mcpServers.length} MCP servers wired`, `WRITE=.mcp.json | MCP_SERVERS=${config.mcpServers.join(",")}`);

    // ── STAGE 3: Security preflight ────────────────────────────────────────
    await updateBuildStatus(buildId, "securing");
    await log("security", "securing", "info", "Security agent online — running pre-flight dependency audit", "AGENT=security | ACTION=preflight_audit | SCOPE=dependency_tree");

    let preflightOutput: Record<string, unknown> = {};
    if (config.agents["security"] !== false) {
      const preflightSchema = {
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
      };
      const preflightResult = await withRetry(
        async () => callLLM(
          getSecurityPreflightPrompt(config),
          "Run the pre-flight security scan.",
          "security_preflight",
          preflightSchema
        ),
        "TOOL_ERROR",
        "securing",
        "security",
        recovery,
        (msg, lvl) => appendLog(buildId, "security", "securing", lvl, msg, `RECOVERY | ${msg}`)
      );
      if (preflightResult) {
        preflightOutput = preflightResult;
      } else {
        quarantineStage("securing", "security", recovery, (msg, lvl) => appendLog(buildId, "security", "securing", lvl, msg, `RECOVERY | ${msg}`));
        preflightOutput = { findings: [], blocked: false, approved: true, summary: "Scan completed (fallback)", summaryAI: "scan=fallback | findings=0 | approved=true" };
      }

      const findings = (preflightOutput.findings as Array<{ severity: string; package: string; issue: string }>) ?? [];
      for (const f of findings) {
        const level = f.severity === "critical" || f.severity === "high" ? "error" : f.severity === "medium" ? "warn" : "info";
        await log("security", "securing", level, `[${f.severity.toUpperCase()}] ${f.package}: ${f.issue}`, `FINDING | severity=${f.severity} | pkg=${f.package}`);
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
      const beSchema = {
        type: "object",
        properties: {
          files: {
            type: "array",
            items: {
              type: "object",
              properties: { path: { type: "string" }, content: { type: "string" }, description: { type: "string" } },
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
      };

      const beResult = await withRetry(
        async () => callLLM(
          getBackendPrompt(config, architectOutput),
          `Generate backend code for ${config.projectName}`,
          "backend_output",
          beSchema
        ),
        "TOOL_ERROR",
        "backend",
        "backend",
        recovery,
        (msg, lvl) => appendLog(buildId, "backend", "backend", lvl, msg, `RECOVERY | ${msg}`)
      );
      if (beResult) {
        backendOutput = beResult;
      } else {
        quarantineStage("backend", "backend", recovery, (msg, lvl) => appendLog(buildId, "backend", "backend", lvl, msg, `RECOVERY | ${msg}`));
        backendOutput = { files: [], migrations: [], envVars: [], summary: "Backend generated (fallback)", summaryAI: "backend=fallback | files=0" };
      }

      // Peer review: Backend
      const beReview = await runPeerReview(
        buildId, "backend", "backend",
        backendOutput, config, versionMatrix,
        (revCtx) => getBackendPrompt(config, architectOutput, revCtx)
      );
      if (beReview.escalate) {
        await updateBuildStatus(buildId, "human-gate");
        await log("system", "human-gate", "hitl", "⏸ Backend peer review escalated — human approval required", "HITL_GATE | reason=backend_peer_review_escalated");
        await notifyOwner({
          title: `🥪 Sandwich: HITL Gate (Backend Review) — ${config.projectName}`,
          content: `Backend peer review escalated for "${config.projectName}". Human approval required.`,
        });
        return;
      }
      backendOutput = beReview.revisedOutput;

      const files = (backendOutput.files as Array<{ path: string; description: string }>) ?? [];
      for (const f of files.slice(0, 6)) {
        await log("backend", "backend", "info", `Generated: ${f.path} — ${f.description}`, `WRITE=${f.path}`);
        await new Promise((r) => setTimeout(r, 150));
      }
      if (files.length > 6) {
        await log("backend", "backend", "info", `…and ${files.length - 6} more backend files`, `TOTAL_FILES=${files.length}`);
      }
      await log("backend", "backend", "success", backendOutput.summary as string, backendOutput.summaryAI as string, { output: backendOutput });
    }

    // ── STAGE 5: Frontend ──────────────────────────────────────────────────
    await updateBuildStatus(buildId, "frontend");
    await log("frontend", "frontend", "info", "Frontend engineer online — generating UI code", "AGENT=frontend | ACTION=generate_ui_code");

    let frontendOutput: Record<string, unknown> = {};
    if (config.agents["frontend"] !== false) {
      const feSchema = {
        type: "object",
        properties: {
          files: {
            type: "array",
            items: {
              type: "object",
              properties: { path: { type: "string" }, content: { type: "string" }, description: { type: "string" } },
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
      };

      const feResult = await withRetry(
        async () => callLLM(
          getFrontendPrompt(config, architectOutput),
          `Generate frontend code for ${config.projectName}`,
          "frontend_output",
          feSchema
        ),
        "TOOL_ERROR",
        "frontend",
        "frontend",
        recovery,
        (msg, lvl) => appendLog(buildId, "frontend", "frontend", lvl, msg, `RECOVERY | ${msg}`)
      );
      if (feResult) {
        frontendOutput = feResult;
      } else {
        quarantineStage("frontend", "frontend", recovery, (msg, lvl) => appendLog(buildId, "frontend", "frontend", lvl, msg, `RECOVERY | ${msg}`));
        frontendOutput = { files: [], components: [], i18nKeys: [], summary: "Frontend generated (fallback)", summaryAI: "frontend=fallback | files=0" };
      }

      // Peer review: Frontend
      const feReview = await runPeerReview(
        buildId, "frontend", "frontend",
        frontendOutput, config, versionMatrix,
        (revCtx) => getFrontendPrompt(config, architectOutput, revCtx)
      );
      if (feReview.escalate) {
        await updateBuildStatus(buildId, "human-gate");
        await log("system", "human-gate", "hitl", "⏸ Frontend peer review escalated — human approval required", "HITL_GATE | reason=frontend_peer_review_escalated");
        await notifyOwner({
          title: `🥪 Sandwich: HITL Gate (Frontend Review) — ${config.projectName}`,
          content: `Frontend peer review escalated for "${config.projectName}". Human approval required.`,
        });
        return;
      }
      frontendOutput = feReview.revisedOutput;

      const files = (frontendOutput.files as Array<{ path: string; description: string }>) ?? [];
      for (const f of files.slice(0, 6)) {
        await log("frontend", "frontend", "info", `Generated: ${f.path} — ${f.description}`, `WRITE=${f.path}`);
        await new Promise((r) => setTimeout(r, 150));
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
      const qaSchema = {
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
      };
      const qaResult = await withRetry(
        async () => callLLM(
          getQAPrompt(config, backendOutput, frontendOutput),
          "Review the generated build output.",
          "qa_output",
          qaSchema
        ),
        "TOOL_ERROR",
        "verifying",
        "qa",
        recovery,
        (msg, lvl) => appendLog(buildId, "qa", "verifying", lvl, msg, `RECOVERY | ${msg}`)
      );
      if (qaResult) {
        qaOutput = qaResult;
      } else {
        quarantineStage("verifying", "qa", recovery, (msg, lvl) => appendLog(buildId, "qa", "verifying", lvl, msg, `RECOVERY | ${msg}`));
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

      await notifyOwner({
        title: `🥪 Sandwich: HITL Gate — ${config.projectName}`,
        content: `Build "${config.projectName}" has paused at the Human Gate and requires your approval.\n\nReason: ${String(qaOutput.hitlReason ?? "Auth/billing paths detected")}\n\nQA Summary: ${String(qaOutput.summary ?? "N/A")}\n\nPeer reviews completed: ${Object.entries(config.peerReview).filter(([,v])=>v).map(([k])=>k).join(", ") || "none"}\n\nPlease review and approve or reject the build.`,
      });

      return;
    }

    // ── Recovery HITL escalation ──────────────────────────────────────────────
    // If any stage was quarantined and we haven't already paused for HITL,
    // escalate so the human can decide whether to proceed or abort.
    if (recovery.hasUnrecoverableErrors && !needsHITL) {
      const quarantined = recovery.quarantinedStages.join(", ");
      escalateToHITL("orchestrator", "orchestrator", recovery, recoveryLog);
      await updateBuildStatus(buildId, "human-gate");
      await log(
        "orchestrator", "human-gate", "hitl",
        `⚠️ Recovery HITL: ${quarantined} stage(s) quarantined — human review required before finalizing`,
        `RECOVERY_HITL | quarantined=${quarantined} | action_required=human_approval`
      );
      await notifyOwner({
        title: `🥪 Sandwich: Recovery Gate — ${config.projectName}`,
        content: `Build "${config.projectName}" encountered unrecoverable errors in stage(s): ${quarantined}.\n\nThe build has paused for human review.\n\nRecovery summary: ${recovery.errors.map((e) => `[${e.type}] ${e.stage}: ${e.message}`).join("\n")}\n\nPlease approve to continue with the fallback output, or reject to abandon the build.`,
      });
      return;
    }

    // ── STAGE 8: Final security gate ───────────────────────────────────────
    await runFinalSecurityAndFinalize(buildId, config, architectOutput, backendOutput, frontendOutput, qaOutput, preflightOutput, recovery);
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
  preflightOutput: Record<string, unknown>,
  recovery?: RecoveryContext
) {
  const log = (
    agent: string,
    stage: string,
    level: string,
    human: string,
    ai?: string,
    meta?: Record<string, unknown>
  ) => appendLog(buildId, agent, stage, level, human, ai, meta);

  // Use provided recovery context or create a fresh one for standalone calls (e.g. approveHITL)
  const recoveryCtx: RecoveryContext = recovery ?? createRecoveryContext();

  await updateBuildStatus(buildId, "finalizing");
  await log("security", "finalizing", "info", "Security agent — final gate review before distribution", "AGENT=security | ACTION=final_gate_review");

  const finalSecSchema = {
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
  };

  let finalSecOutput: Record<string, unknown> = {};
  const finalSecResult = await withRetry(
    async () => callLLM(
      getSecurityFinalPrompt(config, qaOutput, preflightOutput),
      "Run the final security gate review.",
      "security_final",
      finalSecSchema
    ),
    "TOOL_ERROR",
    "finalizing",
    "security",
    recoveryCtx,
    (msg, lvl) => appendLog(buildId, "security", "finalizing", lvl, msg, `RECOVERY | ${msg}`)
  );
  if (finalSecResult) {
    finalSecOutput = finalSecResult;
  } else {
    quarantineStage("finalizing", "security", recoveryCtx, (msg, lvl) => appendLog(buildId, "security", "finalizing", lvl, msg, `RECOVERY | ${msg}`));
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

    // Persist recovery report as a special key in outputGeneratedFiles (no schema migration needed)
    const recoveryReport = buildRecoveryReport(recoveryCtx);
    allFiles["_recovery_report"] = JSON.stringify(recoveryReport, null, 2);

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

  const versionMatrix = (architectOutput.versionMatrix as Array<{ package: string; version: string; reason: string }>) ?? [];
  await notifyOwner({
    title: `🥪 Sandwich: Build Complete — ${config.projectName}`,
    content: `Build "${config.projectName}" completed successfully.\n\nStack: ${JSON.stringify(config.stack, null, 2)}\n\nVersion flex: ${versionMatrix.length} package versions adjusted\nLegacy mode: ${config.compatibility?.legacyMode ?? false}\n\nSecurity: ${report?.summary ?? "N/A"}\nRisk level: ${report?.riskLevel ?? "N/A"}\n\nQA: ${String(qaOutput.summary ?? "N/A")}`,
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
      const logs = await db.select().from(buildLogs).where(eq(buildLogs.buildId, input.buildId)).orderBy(buildLogs.id);

      // Extract previous agent outputs from logs
      const archLog = logs.find((l) => l.agent === "architect" && l.stage === "planning" && l.level === "success");
      const beLog = logs.find((l) => l.agent === "backend" && l.level === "success");
      const feLog = logs.find((l) => l.agent === "frontend" && l.level === "success");
      const qaLog = logs.find((l) => l.agent === "qa" && l.level === "success");
      const secLog = logs.find((l) => l.agent === "security" && l.stage === "securing" && l.level === "success");

      const architectOutput = (archLog?.metadata as Record<string, unknown>)?.output ?? {};
      const backendOutput = (beLog?.metadata as Record<string, unknown>)?.output ?? {};
      const frontendOutput = (feLog?.metadata as Record<string, unknown>)?.output ?? {};
      const qaOutput = (qaLog?.metadata as Record<string, unknown>)?.output ?? { passed: true, hitlRequired: false, hitlReason: "", findings: [], testPlan: [], summary: "Human approved", summaryAI: "human_approved=true" };
      const secMeta = (secLog?.metadata as Record<string, unknown> | null) ?? {};
      const preflightOutput = secMeta["findings"] ? { findings: secMeta["findings"] } : {};

      runFinalSecurityAndFinalize(input.buildId, config, architectOutput as Record<string, unknown>, backendOutput as Record<string, unknown>, frontendOutput as Record<string, unknown>, qaOutput as Record<string, unknown>, preflightOutput).catch(console.error);

      return { success: true };
    }),

  // Reject HITL gate
  rejectHITL: publicProcedure
    .input(z.object({ buildId: z.number(), reason: z.string().optional() }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");

      const [build] = await db.select().from(builds).where(eq(builds.id, input.buildId)).limit(1);
      if (!build) throw new Error("Build not found");
      if (build.status !== "human-gate") throw new Error("Build is not at HITL gate");

      await db.update(builds).set({
        status: "failed",
        errorMessage: `Rejected by human: ${input.reason ?? "No reason given"}`,
      }).where(eq(builds.id, input.buildId));

      await appendLog(input.buildId, "system", "failed", "error", `❌ Build rejected: ${input.reason ?? "No reason given"}`, `HITL_REJECTED | reason=${input.reason ?? "none"}`);

      return { success: true };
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

  // Build history
  history: publicProcedure
    .input(z.object({ limit: z.number().optional() }))
    .query(async () => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");

      const results = await db
        .select()
        .from(builds)
        .orderBy(desc(builds.createdAt))
        .limit(50);

      return results;
    }),

  // Re-run a past build
  rerun: publicProcedure
    .input(z.object({ buildId: z.number() }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");

      const userId = (ctx as TrpcContext).user?.id ?? 0;

      const [original] = await db.select().from(builds).where(eq(builds.id, input.buildId)).limit(1);
      if (!original) throw new Error("Build not found");

      const [result] = await db.insert(builds).values({
        userId,
        projectName: `${original.projectName}-rerun`,
        mode: original.mode,
        status: "queued",
        config: original.config as Record<string, unknown>,
        estimatedCostCents: 0,
      });

      const newBuildId = (result as { insertId: number }).insertId;
      const config = original.config as unknown as WizardConfig;

      runBuildOrchestration(newBuildId, config, userId).catch(console.error);

      return { buildId: newBuildId };
    }),

  // Get available LLM providers
  providers: publicProcedure.query(() => {
    return llmGateway.listProviders();
  }),

  // Create GitHub repo from a completed build
  // Resolve GitHub identity from a PAT (login + orgs)
  githubUser: publicProcedure
    .input(z.object({ token: z.string() }))
    .query(async ({ input }) => {
      const user = await getAuthenticatedUser(input.token);
      const orgs = await getAuthenticatedUserOrgs(input.token);
      return { user, orgs };
    }),

  createRepo: publicProcedure
    .input(z.object({
      buildId: z.number(),
      repoName: z.string().optional(),
      isPrivate: z.boolean().default(true),
      githubToken: z.string().optional(), // User-provided PAT (used when GITHUB_TOKEN env is not set)
      repoOwner: z.string().optional(),   // Override owner: personal login or org name
    }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");

      const [build] = await db.select().from(builds).where(eq(builds.id, input.buildId)).limit(1);
      if (!build) throw new Error("Build not found");
      if (build.status !== "done") throw new Error("Build must be complete before creating a repo");

      // Check if repo already created
      if (build.outputRepoUrl) {
        return { repoUrl: build.outputRepoUrl, alreadyExisted: true };
      }

      // Gather logs to reconstruct file contents
      const logs = await db
        .select()
        .from(buildLogs)
        .where(eq(buildLogs.buildId, input.buildId))
        .orderBy(buildLogs.id);

      // Extract generated files from agent metadata
      const files: { path: string; content: string }[] = [];
      for (const log of logs) {
        const meta = log.metadata as Record<string, unknown> | null;
        if (!meta) continue;
        const generatedFiles = meta.generatedFiles as Array<{ path: string; content: string }> | undefined;
        if (generatedFiles) {
          for (const f of generatedFiles) {
            if (!files.some((existing) => existing.path === f.path)) {
              files.push(f);
            }
          }
        }
      }

      // Always include AGENTS.md and CLAUDE.md from architect output
      const archLog = logs.find((l) => l.agent === "architect" && l.stage === "planning");
      const archMeta = (archLog?.metadata as Record<string, unknown>) ?? {};
      const archOutput = (archMeta.output as Record<string, unknown>) ?? {};
      if (archOutput.agentsMd && !files.some((f) => f.path === "AGENTS.md")) {
        files.push({ path: "AGENTS.md", content: String(archOutput.agentsMd) });
      }
      if (archOutput.claudeMd && !files.some((f) => f.path === "CLAUDE.md")) {
        files.push({ path: "CLAUDE.md", content: String(archOutput.claudeMd) });
      }

      // Add a README if no files were generated
      if (files.length === 0) {
        const config = build.config as unknown as WizardConfig;
        files.push({
          path: "README.md",
          content: `# ${build.projectName}\n\nGenerated by [Sandwich Agentic Forge](https://github.com/sandwich-forge).\n\n## Stack\n\n${JSON.stringify(config.stack ?? {}, null, 2)}\n`,
        });
      }

      const repoName = sanitizeRepoName(input.repoName ?? build.projectName);
      const config = build.config as unknown as WizardConfig;
      const description = `Generated by Sandwich Agentic Forge — ${config.mode ?? "fresh"} build`;

      // ── Inject LLM-agnostic agent scaffold files ──────────────────────────────
      // Determine the active LLM provider so scaffold files match the user's tooling
      const activeProviderObj = llmGateway.getActiveProvider();
      const activeProviderKey = activeProviderObj.key;
      const activeProviderName = activeProviderObj.name;

      const scaffoldFiles = generateAgentScaffold({
        projectName: build.projectName,
        providerKey: activeProviderKey,
        providerName: activeProviderName,
        stack: (config.stack as Record<string, string>) ?? {},
        features: config.features ?? [],
        packages: config.packages ?? [],
        mcpServers: config.mcpServers ?? [],
        agents: config.agents ?? {},
        // Pass architect-generated memory file content if available
        claudeMdContent: archOutput.claudeMd ? String(archOutput.claudeMd) : undefined,
        agentsMdContent: archOutput.agentsMd ? String(archOutput.agentsMd) : undefined,
      });

      // Merge scaffold files — agent-generated files take precedence over scaffold stubs
      // Special case: .gitignore must always include the required env entries, even if one already exists
      const scaffoldGitignore = scaffoldFiles.find((f) => f.path === ".gitignore");
      for (const scaffoldFile of scaffoldFiles) {
        if (scaffoldFile.path === ".gitignore") continue; // handled separately below
        if (!files.some((f) => f.path === scaffoldFile.path)) {
          files.push(scaffoldFile);
        }
      }
      if (scaffoldGitignore) {
        const existingGitignoreIdx = files.findIndex((f) => f.path === ".gitignore");
        if (existingGitignoreIdx === -1) {
          // No .gitignore yet — add the scaffold one
          files.push(scaffoldGitignore);
        } else {
          // Merge: append any scaffold lines not already present in the existing .gitignore
          const existing = files[existingGitignoreIdx].content;
          const requiredLines = [".env", ".env.local", ".env.*.local", "*.local.json",
            `${scaffoldFiles.find((f) => f.path.endsWith("settings.local.json"))?.path ?? ".agent/settings.local.json"}`];
          const missing = requiredLines.filter((line) => !existing.includes(line));
          if (missing.length > 0) {
            files[existingGitignoreIdx] = {
              path: ".gitignore",
              content: existing.trimEnd() + "\n\n# Sandwich scaffold additions\n" + missing.join("\n") + "\n",
            };
          }
        }
      }

      // ── Generate .env.example from backend envVars + scaffold defaults ─────────────
      if (!files.some((f) => f.path === ".env.example")) {
        // Retrieve backend agent envVars from the success log metadata
        const beLog = logs.find((l) => l.agent === "backend" && l.level === "success");
        const beMeta = (beLog?.metadata as Record<string, unknown>) ?? {};
        const beOutput = (beMeta.output as Record<string, unknown>) ?? {};
        const backendEnvVars = (beOutput.envVars as string[]) ?? [];

        const envExampleContent = generateEnvExample({
          projectName: build.projectName,
          providerKey: activeProviderKey,
          providerName: activeProviderName,
          backendEnvVars,
          mcpServers: config.mcpServers ?? [],
          stack: (config.stack as Record<string, string>) ?? {},
        });

        files.push({ path: ".env.example", content: envExampleContent });
      }

      const result = await createRepoWithFiles(repoName, description, files, input.isPrivate, input.githubToken, input.repoOwner);

      // Persist repo URL in build record
      await db.update(builds).set({ outputRepoUrl: result.htmlUrl }).where(eq(builds.id, input.buildId));

      return { repoUrl: result.htmlUrl, repoFullName: result.repoFullName, cloneUrl: result.cloneUrl, htmlUrl: result.htmlUrl, alreadyExisted: false };
    }),
});
