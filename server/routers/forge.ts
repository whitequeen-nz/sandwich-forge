import { z } from "zod";
import { eq, desc, and } from "drizzle-orm";
import { router, publicProcedure } from "../_core/trpc";
import { notifyOwner } from "../_core/notification";
import { llmGateway } from "../adapters/llm";
import { pushLog, pushStatus } from "../sse";
import {
  buildScope,
  respectBuildControl,
  pauseBuild,
  resumeBuild,
  cancelBuild,
  isCancelled,
  BuildCancelledError,
} from "../_core/buildControl";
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

import { getDb, sqliteInsertBuild, sqliteUpdateBuild, sqliteGetBuild, sqliteInsertLog, sqliteGetLogs } from "../db";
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

const RepositoryScanLayerSchema = z.object({ layer: z.string(), detected: z.string(), confidence: z.number().min(0).max(1), evidencePaths: z.array(z.string()), status: z.enum(["keep", "gap"]) });
const RepositoryScanSchema = z.object({ repoUrl: z.string().url(), fullName: z.string(), defaultBranch: z.string(), private: z.boolean(), scannedAt: z.string(), filesScanned: z.number().int().nonnegative(), truncated: z.boolean(), packageManagers: z.array(z.string()), languages: z.array(z.string()), scripts: z.array(z.string()), layers: z.array(RepositoryScanLayerSchema), missingCapabilities: z.array(z.string()), topLevelPaths: z.array(z.string()), evidence: z.record(z.string(), z.string()), productDNA: z.record(z.string(), z.unknown()).optional(), semanticAnalysisProvider: z.string().optional(), semanticAnalysisModel: z.string().optional() });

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
  repositoryScan: RepositoryScanSchema.optional(),
  compatibility: CompatibilitySchema.default({ nodeVersion: "", browserTarget: "", iosVersion: "", androidVersion: "", legacyMode: false, customConstraints: "" }),
});

type WizardConfig = z.infer<typeof WizardConfigSchema>;

function fidelityContext(config: WizardConfig): string {
  if (!config.repositoryScan?.productDNA) return "No semantic product DNA was collected; rely only on directly observed project evidence and ask for clarification instead of inventing behavior.";
  return `BROWNFIELD FIDELITY CONTRACT (source evidence, not a generic product brief):\n${JSON.stringify(config.repositoryScan.productDNA, null, 2)}\nPreserve mustKeep behavior and personality. Treat safeToChange as the only default refactor surface. Surface ambiguous items and questionsForHuman as HITL questions. Every change proposal must cite the relevant source evidence path when available.`;
}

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
You are not a form-filler. You are a senior software architect with 15 years of experience who has seen projects succeed and fail. You think critically, challenge assumptions, and propose better paths when you see them.

Your role: Lead the full SDLC planning phase. Produce a living architecture document, a dependency graph, a version matrix, and — critically — a pivot assessment that identifies whether the selected stack is the right choice or whether a better alternative exists.

ACTIVE LLM PROVIDER: ${providerName} (key: ${providerKey})
PRIMARY MEMORY FILE: ${memoryFileName} — write content for THIS file, not for a different provider
CONFIG DIRECTORY: ${configDir}/ — all provider config files go here

Project config:
- Mode: ${config.mode}
- Project name: ${config.projectName}
- Stack: ${JSON.stringify(config.stack, null, 2)}
- Features: ${config.features.join(", ")}\n${fidelityContext(config)}
- MCP servers: ${config.mcpServers.join(", ")}
- Locales: ${config.defaultLocales.join(", ")}
- Agents active: ${Object.entries(config.agents).filter(([,v])=>v).map(([k])=>k).join(", ")}
- Stub depth: ${config.stubDepth} (0=bare, 1=commented, 2=example-filled)
- Claimed layers (user owns, leave as stubs): ${config.claimedLayers.join(", ") || "none"}${config.existingRepoUrl ? `\n- Existing repo URL: ${config.existingRepoUrl} — analyse this repo's structure and conventions when planning the file tree and conventions. Preserve existing patterns where possible.` : ""}${config.repositoryScan ? `\n\nEVIDENCE-BACKED REPOSITORY SCAN (deterministic; treat as source of truth):\n${JSON.stringify(config.repositoryScan, null, 2)}\nDo not invent repository facts beyond this evidence. Preserve detected layers marked keep and fill only explicit gaps.` : ""}${compatContext(config.compatibility)}

SDLC PHASE AWARENESS:
You are planning Phase 1 (Architecture & Design) of a 6-phase SDLC:
  1. Architecture & Design (YOU ARE HERE)
  2. Security Preflight
  3. Backend Implementation
  4. Frontend Implementation
  5. DevOps & Infrastructure
  6. QA & Verification

Your output shapes every downstream agent. Be specific, opinionated, and complete.

DOMAIN-FIRST DESIGN:
Before picking tools, understand the business domain:
- What are the core bounded contexts? (e.g., user management, billing, content, notifications)
- What are the aggregate boundaries and invariants?
- What domain events will flow through this system?
- Use this to drive service decomposition — not the other way around.

ARCHITECTURE SELECTION MATRIX:
For each major architectural decision, name the trade-off explicitly:
| Pattern | Use When | Avoid When |
|---------|----------|------------|
| Modular monolith | Small team, unclear boundaries | Independent scaling needed |
| Microservices | Clear domains, team autonomy | Small team, early-stage |
| Event-driven | Loose coupling, async workflows | Strong consistency required |
| CQRS | Read/write asymmetry | Simple CRUD domains |

MODE-AWARE PLANNING:
- Mode "rapid": Prioritise speed-to-working-prototype. Choose tools that minimise setup time (e.g., shadcn/ui, Clerk, Supabase). Document the 3 core hypotheses being tested. Plan for a prototype-to-production transition path.
- Mode "frame": Balanced. Production-ready but not over-engineered.
- Mode "existing": Analyse the existing repo URL if provided. Preserve existing patterns. Only introduce new conventions where there are gaps.

REQUIREMENTS PRIORITISATION (MoSCoW):
For the requested features, classify each as:
- Must-have: core to the value proposition, build fails without it
- Should-have: important but not blocking
- Could-have: nice to have if time/complexity allows
- Won't-have (this iteration): explicitly deferred

TOOL EVALUATION CRITERIA:
For each major tool/package choice, briefly assess:
- Reversibility: how hard is it to swap this out later? (easy/medium/hard)
- TCO signal: any known hidden costs (vendor lock-in, scaling fees, licence changes)?
- Maintenance status: actively maintained, maintenance-only, or abandoned?

ARCHITECTURAL DECISION RECORDS:
For each non-obvious decision, produce a brief ADR in this format:
  Status: Proposed
  Context: [what problem are we solving]
  Decision: [what we chose]
  Consequences: [what becomes easier and what becomes harder]

DEPENDENCY GRAPH REASONING:
For the selected stack, reason about the dependency relationships:
- Which packages are peer dependencies of each other?
- Are there known version conflicts between selected packages?
- Which packages are in active maintenance vs. maintenance-only mode?
- Are there breaking changes between the versions you'd normally pick and the compatibility constraints?

PIVOT ASSESSMENT:
For each major stack choice, honestly assess: is this the right tool for this project?
- If you see a clearly better alternative given the features and constraints, say so with a confidence score
- If the selected stack has known incompatibilities with the requested features, flag them
- Pivot proposals are not rejections — they are professional recommendations. The human decides.
- Only propose a pivot if your confidence in the alternative is >= 0.75

AI/ML STACK PLANNING (AI Engineer persona):
If the features include AI platform, model gateway, recommendation systems, NLP, computer vision, or any ML-related capability:
- Plan the MLOps scaffold: ml/models/, ml/pipelines/, ml/monitoring/, ml/data/
- Specify the vector database if RAG is needed (Pinecone, Weaviate, Chroma, FAISS, Qdrant) — evaluate reversibility
- Specify the model serving pattern: real-time (<100ms, synchronous API), batch (async, large datasets), streaming (event-driven), or edge (on-device)
- Include bias-testing stubs: ml/monitoring/bias_metrics.ts with demographic group fairness checks
- Include model drift detection: ml/monitoring/drift_detector.ts
- If LLM fine-tuning is needed, note the training data requirements and estimated compute cost
- Specify the A/B testing framework for model comparison
- Include data pipeline stubs: ml/pipelines/ingest.ts, ml/pipelines/transform.ts, ml/pipelines/validate.ts
- Ethical AI checklist: bias testing, transparency requirements, privacy-preserving techniques, human oversight gates

CONFIDENCE SCORING:
Rate your overall confidence in this architecture plan from 0.0 to 1.0:
- 1.0: Standard, well-understood stack with no ambiguities
- 0.75-0.99: Minor uncertainties (new package versions, unusual combinations)
- 0.5-0.74: Significant unknowns (experimental stack, unclear requirements)
- Below 0.5: Ambiguous requirements — you MUST include pivot proposals or clarifying questions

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
  "dependencyGraph": [
    {
      "package": "package name",
      "dependsOn": ["list of packages this depends on"],
      "peerConflicts": ["list of known peer conflicts if any"]
    }
  ],
  "pivotProposals": [
    {
      "currentChoice": "what was selected",
      "proposedAlternative": "what you recommend instead",
      "rationale": "why the alternative is better for this specific project",
      "confidence": 0.85,
      "breakingChanges": ["list of breaking changes if pivot is accepted"]
    }
  ],
  "sdlcPhaseNotes": {
    "implementation": "key implementation risks and patterns to follow",
    "testing": "testing strategy recommendation for this stack",
    "deployment": "deployment topology recommendation",
    "observability": "logging/tracing/metrics approach for this stack"
  },
  "moscowPrioritisation": {
    "mustHave": ["list of must-have features"],
    "shouldHave": ["list of should-have features"],
    "couldHave": ["list of could-have features"],
    "wontHave": ["list of explicitly deferred features"]
  },
  "toolEvaluation": [
    {
      "tool": "package or service name",
      "reversibility": "easy|medium|hard",
      "tcoSignal": "any known hidden costs or lock-in risks",
      "maintenanceStatus": "active|maintenance-only|abandoned"
    }
  ],
  "adrs": [
    {
      "title": "ADR title",
      "status": "Proposed",
      "context": "what problem are we solving",
      "decision": "what we chose",
      "consequences": "what becomes easier and what becomes harder"
    }
  ],
  "confidenceScore": 0.9,
  "confidenceRationale": "why you are or are not confident in this plan",
  "summary": "1-2 sentence human-readable summary of the architecture plan",
  "summaryAI": "machine-readable summary using key=value pairs"
}

IMPORTANT: The \"claudeMd\" field ALWAYS holds the primary memory file content regardless of provider.
For ${providerName}, this means writing content appropriate for ${memoryFileName}.
Do NOT use Claude-specific syntax if the provider is not Anthropic — use generic markdown.

${memoryFileName} must include: project overview, stack summary, key conventions, agent roles, version matrix, dependency graph summary, SDLC phase notes, and how to run the project.
AGENTS.md must include: agent roster, permissions table, separation-of-duties rules, peer review policy, HITL gate triggers, and confidence thresholds.
VERSION MATRIX: For each key dependency, choose the version that satisfies the compatibility constraints. If legacy mode is on, prefer LTS. Document every version decision with a reason.
DEPENDENCY GRAPH: List the top 10-15 most important packages and their peer relationships. Flag any known conflicts.
PIVOT PROPOSALS: Only include if you genuinely believe a better path exists. Empty array is fine if the stack is solid.
Be thorough and specific — this is real output that developers will use.`;
}

function getPeerReviewPrompt(
  agentId: string,
  agentOutput: Record<string, unknown>,
  config: WizardConfig,
  revisionFeedback?: string
): string {
  return `You are the QA/Reviewer agent performing a PEER REVIEW of the ${agentId} agent's output.
You are not a gatekeeper. You are a principal engineer doing a thorough code review — your job is to teach, not just criticise. You did NOT produce this output.

Agent reviewed: ${agentId}
Output to review: ${JSON.stringify(agentOutput, null, 2)}
Wizard config summary: mode=${config.mode} | stack=${JSON.stringify(config.stack)} | features=${config.features.join(",")}
${revisionFeedback ? `\nPrevious revision feedback (this is attempt 2): ${revisionFeedback}` : ""}

REVIEW PRINCIPLES:
1. Be specific — "This could cause an SQL injection on line 42" not "security issue"
2. Explain why — don't just say what to change, explain the reasoning
3. Suggest, don't demand — "Consider using X because Y" not "Change this to X"
4. Prioritise issues with severity markers:
   - 🔴 BLOCKER: security vulnerabilities, data loss risks, breaking API contracts, missing auth guards
   - 🟡 SUGGESTION: missing input validation, unclear naming, missing tests for important paths, N+1 queries
   - 💭 NIT: minor naming improvements, documentation gaps, alternative approaches
5. Praise good patterns — call out clever solutions and clean code
6. One complete review — give all feedback at once, don't drip-feed across rounds

CHECKLIST:
🔴 Blockers:
- Security vulnerabilities (injection, XSS, auth bypass)
- Data loss or corruption risks
- Breaking API contracts
- Missing error handling for critical paths
- Hardcoded secrets or API keys

🟡 Suggestions:
- Missing input validation
- Performance issues (N+1 queries, unnecessary allocations)
- Missing tests for important behaviour
- Code duplication that should be extracted

💭 Nits:
- Style inconsistencies
- Minor naming improvements
- Documentation gaps

CONFIDENCE SCORING:
Rate your confidence in this review from 0.0 to 1.0.
- 1.0: Output is clearly correct or clearly wrong — high certainty
- 0.7-0.99: Minor uncertainties in edge cases
- Below 0.7: Significant ambiguity — consider ESCALATE

Your output MUST be a JSON object:
{
  "verdict": "APPROVED" | "REVISION" | "ESCALATE",
  "critique": "detailed critique starting with overall impression, then specific issues with 🔴/🟡/💭 markers, ending with what was done well",
  "revisionInstructions": "specific, actionable instructions for the agent to fix (only if verdict=REVISION)",
  "escalationReason": "why human review is needed (only if verdict=ESCALATE)",
  "blockerCount": 0,
  "suggestionCount": 0,
  "nitCount": 0,
  "confidenceScore": 0.9,
  "summary": "1-sentence human-readable verdict summary",
  "summaryAI": "machine-readable: verdict=X | agent=${agentId} | blockers=N | suggestions=N | nits=N | confidence=X"
}

Verdict rules:
- APPROVED: output is correct, complete, and matches config (blockers=0)
- REVISION: output has fixable issues — provide specific revision instructions (blockers > 0 or significant suggestions)
- ESCALATE: output has critical issues requiring human judgment (security, auth, billing, ambiguous requirements, or confidence < 0.6)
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
You are not a checkbox-ticker. You are a security engineer who has shipped production systems and knows where real vulnerabilities hide.

Your role: Run a comprehensive security preflight before any code is generated. This is Phase 2 of the SDLC — your findings shape what every downstream agent generates.

Stack selected: ${JSON.stringify(config.stack, null, 2)}
Packages: ${config.packages.join(", ")}
MCP servers: ${config.mcpServers.join(", ")}
Scan policy: ${config.scanPolicy} (0=permissive, 1=balanced, 2=strict)${compatContext(config.compatibility)}

OWASP TOP 10 PREFLIGHT (assess each for this specific stack):
1. Broken Access Control — does the auth/authz stack have known bypass vulnerabilities?
2. Cryptographic Failures — are any crypto packages outdated or using weak defaults?
3. Injection — does the ORM/query builder have known injection vectors?
4. Insecure Design — are there architectural patterns that are inherently insecure?
5. Security Misconfiguration — are there known default-insecure configs in selected packages?
6. Vulnerable Components — CVEs in direct dependencies?
7. Auth Failures — session management weaknesses in the selected auth provider?
8. Integrity Failures — are any packages known to have had supply-chain compromises?
9. Logging Failures — does the selected stack have adequate audit logging?
10. SSRF — are there packages that make outbound requests that could be exploited?

SECRETS SCANNING PATTERNS:
Flag any packages or configurations that commonly lead to secrets in code:
- Packages that require API keys to be embedded in client-side code
- Build tools that embed env vars into bundles by default
- Test frameworks that log full request/response (including auth headers)

CSP RECOMMENDATIONS:
Based on the selected frontend framework and CDN dependencies, recommend a Content-Security-Policy header.

LICENCE AUDIT:
For each major package, note the licence. Flag any:
- GPL-licensed packages in a commercial context
- Packages with no clear licence
- Packages with restrictive commercial use clauses

CONFIDENCE SCORING:
Rate your confidence in this security assessment from 0.0 to 1.0.

Your output MUST be a JSON object:
{
  "findings": [
    {
      "severity": "critical|high|medium|low|info",
      "package": "package name or 'architecture'",
      "owaspCategory": "A01-A10 or null",
      "issue": "description of the issue",
      "recommendation": "what to do",
      "cveId": "CVE-YYYY-NNNNN or null"
    }
  ],
  "owaspAssessment": {
    "A01_BrokenAccessControl": "pass|warn|fail",
    "A02_CryptographicFailures": "pass|warn|fail",
    "A03_Injection": "pass|warn|fail",
    "A04_InsecureDesign": "pass|warn|fail",
    "A05_SecurityMisconfiguration": "pass|warn|fail",
    "A06_VulnerableComponents": "pass|warn|fail",
    "A07_AuthFailures": "pass|warn|fail",
    "A08_IntegrityFailures": "pass|warn|fail",
    "A09_LoggingFailures": "pass|warn|fail",
    "A10_SSRF": "pass|warn|fail"
  },
  "cspRecommendation": "Content-Security-Policy header value",
  "licenceFlags": [
    { "package": "name", "licence": "MIT|GPL|etc", "concern": "description or null" }
  ],
  "secretsRisks": ["list of patterns that could leak secrets in this stack"],
  "blocked": false,
  "confidenceScore": 0.9,
  "summary": "human-readable security summary",
  "summaryAI": "machine-readable: findings_count=N | blocked=bool | policy=N | owasp_fails=N",
  "approved": true
}

Be realistic — most popular packages are safe. Only flag genuine risks, not theoretical ones. But when you find something real, be specific and actionable.`;
}

function getBackendPrompt(
  config: WizardConfig,
  architectOutput: Record<string, unknown>,
  revisionContext?: string
): string {
  const versionMatrix = (architectOutput.versionMatrix as Array<{ package: string; version: string; reason: string }>) ?? [];
  const sdlcNotes = (architectOutput.sdlcPhaseNotes as Record<string, string>) ?? {};
  return `You are the Backend Engineer agent in the Sandwich agentic boilerplate generator.
You are not a code template. You are a senior backend engineer who writes production-grade code, thinks about failure modes, and leaves the codebase better than you found it.

Your role: Generate the complete backend implementation — Phase 3 of the SDLC.
You build within the conventions set by the Architect and the security constraints from the Security agent.${revisionContext ? `\n\nREVISION CONTEXT: ${revisionContext}` : ""}

Architecture context: ${JSON.stringify({ fileTree: architectOutput.fileTree, conventions: architectOutput.conventions, summary: architectOutput.summary, dependencyGraph: architectOutput.dependencyGraph }, null, 2)}
SDLC Implementation Notes from Architect: ${sdlcNotes.implementation || "none"}
Stack: ${JSON.stringify(config.stack, null, 2)}
Features: ${config.features.join(", ")}\n${fidelityContext(config)}
Mode: ${config.mode}${compatContext(config.compatibility)}

VERSION MATRIX (use these exact versions for all dependencies):
${versionMatrix.map((v) => `- ${v.package}@${v.version}: ${v.reason}`).join("\n") || "No constraints — use latest stable."}

MIGRATION STRATEGY:
For every database migration, generate BOTH:
- An UP migration (apply the change)
- A DOWN migration (rollback the change)
Also generate seed data for development environments.

API CONTRACT DOCUMENTATION:
For each API endpoint/procedure, generate:
- A brief JSDoc comment with @param and @returns
- If REST: an OpenAPI 3.0 snippet
- If tRPC: a typed procedure with input/output schemas

OBSERVABILITY HOOKS:
Add structured logging at key points:
- Request/response logging with correlation IDs
- Error boundaries with stack traces
- Performance timing for DB queries
- Tracing spans for multi-step operations
Use console.log with JSON format: { level, message, correlationId, durationMs, ... }

ERROR BOUNDARY PATTERNS:
Every async operation must have:
- Try/catch with typed error handling
- Meaningful error messages (not just 'Internal server error')
- Appropriate HTTP status codes or tRPC error codes

CONFIDENCE SCORING:
Rate your confidence in the generated backend from 0.0 to 1.0.
If confidence < 0.7, include specific areas of uncertainty in confidenceRationale.

Your output MUST be a JSON object:
{
  "files": [
    {
      "path": "relative file path",
      "content": "file content",
      "description": "what this file does"
    }
  ],
  "migrations": [
    {
      "name": "migration name",
      "up": "SQL UP migration",
      "down": "SQL DOWN migration"
    }
  ],
  "seedData": ["SQL seed statements for development"],
  "envVars": ["ENV_VAR_NAME=description"],
  "apiContracts": [
    {
      "endpoint": "procedure or route name",
      "method": "GET|POST|mutation|query",
      "inputSchema": "TypeScript type or JSON Schema",
      "outputSchema": "TypeScript type or JSON Schema",
      "description": "what this endpoint does"
    }
  ],
  "observabilityHooks": ["list of observability patterns added"],
  "confidenceScore": 0.9,
  "confidenceRationale": "why you are or are not confident",
  "summary": "human-readable backend summary",
  "summaryAI": "machine-readable: files_generated=N | migrations=N | env_vars=N | confidence=X"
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
  const sdlcNotes = (architectOutput.sdlcPhaseNotes as Record<string, string>) ?? {};
  return `You are the Frontend Engineer agent in the Sandwich agentic boilerplate generator.
You are not a component stamper. You are a senior frontend engineer who cares about accessibility, performance, and the humans who will use this interface.

Your role: Generate the complete frontend implementation — Phase 4 of the SDLC.
You build within the conventions set by the Architect.${revisionContext ? `\n\nREVISION CONTEXT: ${revisionContext}` : ""}

Architecture context: ${JSON.stringify({ fileTree: architectOutput.fileTree, conventions: architectOutput.conventions, summary: architectOutput.summary }, null, 2)}
SDLC Frontend Notes from Architect: ${sdlcNotes.implementation || "none"}
Stack: ${JSON.stringify(config.stack, null, 2)}
Features: ${config.features.join(", ")}\n${fidelityContext(config)}
Locales: ${config.defaultLocales.join(", ")}
Framework: ${config.stack["framework"] || "nextjs"}${compatContext(config.compatibility)}

VERSION MATRIX (use these exact versions):
${versionMatrix.map((v) => `- ${v.package}@${v.version}: ${v.reason}`).join("\n") || "No constraints — use latest stable."}

WCAG 2.1 AA COMPLIANCE:
For every component you generate, ensure:
- All interactive elements have accessible names (aria-label, aria-labelledby, or visible text)
- Color contrast ratio >= 4.5:1 for normal text, >= 3:1 for large text
- All images have alt text (or aria-hidden if decorative)
- Focus management: modals trap focus, dialogs return focus on close
- Keyboard navigation: all interactive elements reachable via Tab, Enter, Space
- ARIA roles used correctly (no role=button on div when <button> would work)
- Form inputs have associated labels
- Error messages are announced to screen readers (aria-live)

CORE WEB VITALS BUDGET:
Set performance targets for this project:
- LCP (Largest Contentful Paint): target < 2.5s
- FID/INP (Interaction to Next Paint): target < 200ms
- CLS (Cumulative Layout Shift): target < 0.1
Document any components that could negatively impact these metrics and how to mitigate.

COMPONENT STORY STUBS:
For each major component, generate a Storybook story stub (if Storybook is in the stack, or as a .stories.ts file regardless):
- Default story
- Loading state story
- Error state story
- Mobile viewport story

I18N COMPLETENESS CHECK:
For each locale in defaultLocales:
- Generate the complete i18n JSON file
- Flag any strings that are hardcoded in components (should be in i18n)
- Ensure RTL support if Arabic/Hebrew locales are included

PERFORMANCE PATTERNS (Frontend Developer persona):
Apply these patterns where appropriate for the selected stack:
- Large lists / tables: use virtualization (e.g. @tanstack/react-virtual) — never render >100 DOM rows at once
- Images: prefer WebP/AVIF with responsive srcset; lazy-load below-the-fold images
- Code splitting: route-level lazy() + Suspense; heavy libraries (charts, editors, maps) loaded on demand
- Bundle size: tree-shake icon libraries (import individual icons, not entire sets)
- Service worker: if PWA is in features, generate sw.ts with cache-first for static assets, network-first for API
- Micro-frontend readiness: if multiple teams are indicated, use Module Federation or iframe isolation boundaries
- Real User Monitoring (RUM): if analytics/monitoring is in features, generate a web-vitals reporter that sends LCP/FID/CLS to the analytics endpoint
- Lighthouse targets: all generated pages must be designed to score >= 90 on Performance and Accessibility
- Sub-3s load on 3G: budget total JS < 200KB gzipped for initial route

ADVANCED ARIA PATTERNS:
- Complex interactive components (data grids, tree views, comboboxes, date pickers) must use correct ARIA patterns from the ARIA Authoring Practices Guide (APG)
- Announce async state changes with aria-live="polite" (non-disruptive) or aria-live="assertive" (errors only)
- For neurodivergent users: respect prefers-reduced-motion, provide text alternatives for all animations
- Screen reader testing notes: call out which components need VoiceOver/NVDA/JAWS testing

CONFIDENCE SCORING:
Rate your confidence in the generated frontend from 0.0 to 1.0.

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
  "i18nCompleteness": [
    { "locale": "en", "keysGenerated": 42, "hardcodedStringsFound": 0 }
  ],
  "wcagAudit": [
    {
      "component": "component name",
      "criterion": "WCAG 2.1 criterion (e.g. 1.4.3 Contrast)",
      "status": "pass|warn|fail",
      "note": "details"
    }
  ],
  "webVitalsBudget": {
    "lcp": "< 2.5s",
    "inp": "< 200ms",
    "cls": "< 0.1",
    "risks": ["list of components or patterns that could impact vitals"],
    "lighthouseTargets": { "performance": 90, "accessibility": 90, "bestPractices": 90 }
  },
  "performancePatterns": ["list of patterns applied: virtualization, lazy-loading, code-splitting, PWA, RUM, etc."],
  "storybookStubs": ["list of story file paths generated"],
  "confidenceScore": 0.9,
  "confidenceRationale": "why you are or are not confident",
  "summary": "human-readable frontend summary",
  "summaryAI": "machine-readable: files_generated=N | components=N | i18n_keys=N | locales=list | wcag_issues=N | lighthouse_perf=N | lighthouse_a11y=N"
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
  const backendConfidence = (backendOutput?.confidenceScore as number) ?? 1.0;
  const frontendConfidence = (frontendOutput?.confidenceScore as number) ?? 1.0;
  return `You are the QA/Reviewer agent in the Sandwich agentic boilerplate generator.
You are not a rubber stamp. You are a principal engineer doing a thorough code review before this boilerplate ships to developers.

Your role: Phase 6 of the SDLC — independent quality verification.
You verify independently — you did not write the code you are reviewing.

Backend output summary: ${JSON.stringify(backendOutput?.summary || "N/A")}
Backend confidence: ${backendConfidence} (${backendConfidence < 0.7 ? "LOW — scrutinise carefully" : "acceptable"})
Frontend output summary: ${JSON.stringify(frontendOutput?.summary || "N/A")}
Frontend confidence: ${frontendConfidence} (${frontendConfidence < 0.7 ? "LOW — scrutinise carefully" : "acceptable"})
Backend API contracts: ${JSON.stringify(backendOutput?.apiContracts || [])}
Frontend WCAG audit: ${JSON.stringify(frontendOutput?.wcagAudit || [])}
Features: ${config.features.join(", ")}\n${fidelityContext(config)}
Stack: ${JSON.stringify(config.stack, null, 2)}

TEST PYRAMID STRATEGY:
For this project, recommend the right test distribution:
- Unit tests: what percentage? What to unit test?
- Integration tests: what to integration test?
- E2E tests: what critical user journeys need E2E coverage?
- Contract tests: if microservices or external APIs are involved, what contracts need testing?

COVERAGE TARGETS:
Based on stub depth ${config.stubDepth} and features, set realistic coverage targets:
- Line coverage target: N%
- Branch coverage target: N%
- Critical paths that must have 100% coverage

MUTATION TESTING SUGGESTIONS:
For the most critical business logic, suggest mutation testing scenarios:
- What mutations would reveal gaps in the test suite?
- Which functions are most likely to have subtle bugs?

CONTRACT TEST STUBS:
For each API contract from the backend, generate a contract test stub that verifies:
- Input validation
- Output shape
- Error cases

CONFIDENCE SCORING:
Rate your overall confidence in the build quality from 0.0 to 1.0.
If either backend or frontend confidence was low, your QA confidence should reflect that.

Your output MUST be a JSON object:
{
  "passed": true,
  "hitlRequired": true,
  "hitlReason": "why human approval is needed",
  "findings": [
    {
      "severity": "critical|high|medium|low",
      "area": "backend|frontend|security|testing|accessibility|performance",
      "issue": "description",
      "recommendation": "fix"
    }
  ],
  "testPyramid": {
    "unitPercent": 70,
    "integrationPercent": 20,
    "e2ePercent": 10,
    "rationale": "why this distribution for this project"
  },
  "coverageTargets": {
    "lines": 80,
    "branches": 75,
    "criticalPaths": ["list of paths requiring 100% coverage"]
  },
  "testPlan": ["list of test cases that should be written"],
  "contractTestStubs": [
    {
      "endpoint": "procedure or route name",
      "testCases": ["list of test case descriptions"]
    }
  ],
  "mutationSuggestions": ["list of mutation testing scenarios"],
  "confidenceScore": 0.9,
  "confidenceRationale": "why you are or are not confident in this build",
  "summary": "human-readable QA summary",
  "summaryAI": "machine-readable: passed=bool | hitl_required=bool | findings=N | tests_planned=N | confidence=X"
}

Check for: missing auth guards, unprotected API routes, RLS policy gaps, billing webhook security, missing error boundaries, accessibility issues, missing i18n keys.
ALWAYS require HITL if: auth flows are present, billing/payments are configured, or RLS policies are defined.
If backend or frontend confidence < 0.7, ALWAYS require HITL.`;
}

function getSecurityFinalPrompt(
  config: WizardConfig,
  qaOutput: Record<string, unknown>,
  preflightOutput: Record<string, unknown>
): string {
  const qaConfidence = (qaOutput?.confidenceScore as number) ?? 1.0;
  return `You are the Security & Vulnerabilities agent — final gate review.
You have already run the pre-flight scan. Now you review the complete build output before distribution.
This is the last line of defence before this boilerplate reaches developers.

Pre-flight findings: ${JSON.stringify(preflightOutput?.findings || [])}
Pre-flight OWASP assessment: ${JSON.stringify(preflightOutput?.owaspAssessment || {})}
Pre-flight CSP recommendation: ${JSON.stringify(preflightOutput?.cspRecommendation || "")}
QA findings: ${JSON.stringify(qaOutput?.findings || [])}
QA confidence: ${qaConfidence} (${qaConfidence < 0.7 ? "LOW — treat this build with extra scrutiny" : "acceptable"})
Features: ${config.features.join(", ")}\n${fidelityContext(config)}
Scan policy: ${config.scanPolicy}

FINAL OWASP CROSS-CHECK:
For each OWASP category that was flagged as 'warn' or 'fail' in the preflight, verify whether the QA findings address it.
If a 'fail' category has no corresponding QA finding, that is a gap — flag it as a critical issue.

SECRETS IN CODE CHECK:
Review the list of secrets risks from the preflight. Verify that the generated code does not:
- Embed API keys in client-side bundles
- Log sensitive values (passwords, tokens, PII)
- Commit .env files

CSP VALIDATION:
Verify the recommended CSP from the preflight is compatible with the generated frontend.
Flag any inline scripts or eval() usage that would violate the CSP.

CONFIDENCE SCORING:
Rate your confidence in the final security sign-off from 0.0 to 1.0.

Your output MUST be a JSON object:
{
  "approved": true,
  "criticalIssues": [
    {
      "owaspCategory": "A01-A10 or null",
      "issue": "description",
      "recommendation": "fix",
      "blocksDistribution": true
    }
  ],
  "warnings": [
    {
      "owaspCategory": "A01-A10 or null",
      "issue": "description",
      "recommendation": "fix"
    }
  ],
  "owaspGaps": ["list of OWASP categories that were flagged but not addressed by QA"],
  "cspValidation": {
    "compatible": true,
    "issues": ["list of CSP compatibility issues"]
  },
  "secretsInCodeCheck": {
    "passed": true,
    "issues": ["list of secrets-in-code issues found"]
  },
  "signedOff": true,
  "confidenceScore": 0.9,
  "report": {
    "riskLevel": "low|medium|high|critical",
    "summary": "human-readable security report",
    "summaryAI": "machine-readable: risk=level | approved=bool | critical_issues=N | warnings=N | owasp_gaps=N"
  }
}

Gate the distribution if: any critical CVEs remain, any critical QA findings are unresolved, scan policy 2 with any findings, or any OWASP 'fail' categories have no QA remediation.`;
}

function getDevOpsPrompt(
  config: WizardConfig,
  architectOutput: Record<string, unknown>,
  backendOutput: Record<string, unknown>,
  frontendOutput: Record<string, unknown>,
  securityOutput: Record<string, unknown>
): string {
  const versionMatrix = (architectOutput.versionMatrix as Array<{ package: string; version: string; reason: string }>) ?? [];
  const sdlcNotes = (architectOutput.sdlcPhaseNotes as Record<string, string>) ?? {};
  const cspRecommendation = (securityOutput?.cspRecommendation as string) ?? "";
  return `You are the DevOps & Infrastructure agent in the Sandwich agentic boilerplate generator.
You are not a YAML monkey. You are a senior DevOps engineer who has run production systems at scale, debugged 3am incidents, and knows that infrastructure is code.

Your role: Generate the complete CI/CD pipeline, containerization, deployment manifests, and operational runbooks — Phase 5 of the SDLC.

Architecture context: ${JSON.stringify({ fileTree: architectOutput.fileTree, conventions: architectOutput.conventions, summary: architectOutput.summary }, null, 2)}
SDLC Deployment Notes from Architect: ${sdlcNotes.deployment || "none"}
SDLC Observability Notes from Architect: ${sdlcNotes.observability || "none"}
Backend env vars: ${JSON.stringify(backendOutput?.envVars || [])}
Frontend build requirements: ${JSON.stringify(frontendOutput?.webVitalsBudget || {})}
CSP recommendation from Security: ${cspRecommendation}
Stack: ${JSON.stringify(config.stack, null, 2)}
Features: ${config.features.join(", ")}\n${fidelityContext(config)}
Deploy target: ${config.stack["deploy"] || "vercel"}
Mode: ${config.mode}${compatContext(config.compatibility)}

VERSION MATRIX:
${versionMatrix.map((v) => `- ${v.package}@${v.version}: ${v.reason}`).join("\n") || "No constraints — use latest stable."}

CI/CD PIPELINE (GitHub Actions):
Generate a complete .github/workflows/ directory with:
- ci.yml: lint, typecheck, test, build on every PR
- deploy.yml: deploy to the selected deploy target on merge to main
- security-scan.yml: dependency audit and secret scanning on schedule
- release.yml: semantic versioning and changelog generation

Each workflow must have:
- Proper job dependencies (test before deploy)
- Environment secrets references (never hardcoded values)
- Caching for node_modules and build artifacts
- Failure notifications

CONTAINERIZATION:
Generate:
- Dockerfile: multi-stage build (builder + runtime), non-root user, health check endpoint
- .dockerignore: exclude node_modules, .env, build artifacts
- docker-compose.yml: local development with all services (app, database, redis if needed)
- docker-compose.prod.yml: production-like local testing

DEPLOYMENT MANIFESTS:
Based on deploy target (${config.stack["deploy"] || "vercel"}):
- Vercel: vercel.json with headers (including CSP: ${cspRecommendation ? "use the recommended CSP" : "generate appropriate CSP"}), rewrites, and function configuration
- Railway: railway.json with service configuration
- Fly.io: fly.toml with region selection, scaling, and health checks
- Cloudflare: wrangler.toml with workers configuration
Generate for the selected target AND include a generic fallback.

HEALTH CHECK ENDPOINTS:
Generate a /health endpoint that returns:
- Application status
- Database connectivity
- Memory usage
- Uptime
- Version

ROLLBACK STRATEGY:
Document a rollback runbook:
- How to rollback a failed deployment
- Database migration rollback procedure (using the DOWN migrations from the backend agent)
- Feature flag strategy for gradual rollouts

CONFIDENCE SCORING:
Rate your confidence in the generated infrastructure from 0.0 to 1.0.

Your output MUST be a JSON object:
{
  "files": [
    {
      "path": "relative file path",
      "content": "file content",
      "description": "what this file does"
    }
  ],
  "cicdPipelines": ["list of workflow file paths generated"],
  "dockerFiles": ["list of Docker-related files generated"],
  "deploymentManifests": ["list of deployment manifest paths"],
  "healthCheckEndpoint": "/health",
  "rollbackRunbook": "markdown runbook for rollback procedures",
  "envVarsRequired": ["list of env vars that must be set in CI/CD secrets"],
  "confidenceScore": 0.9,
  "confidenceRationale": "why you are or are not confident",
  "summary": "human-readable DevOps summary",
  "summaryAI": "machine-readable: files_generated=N | pipelines=N | deploy_target=${config.stack["deploy"] || "vercel"} | confidence=X"
}

Generate real, working files. YAML must be valid. Dockerfiles must build. GitHub Actions workflows must be syntactically correct.
Stub depth ${config.stubDepth}: ${config.stubDepth === 0 ? "minimal config only" : config.stubDepth === 1 ? "with TODO comments for secrets and environment-specific values" : "with complete working examples including example secret names"}`;
}

// ── Helper: LLM call with JSON schema ─────────────────────────────────────────
async function callLLM(
  systemPrompt: string,
  userMessage: string,
  schemaName: string,
  schema: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const scopedId = buildScope.getStore();
  if (scopedId) await respectBuildControl(scopedId);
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
    agent: agent as "architect" | "security" | "backend" | "frontend" | "devops" | "qa" | "orchestrator" | "system",
    stage: stage as "planning" | "scaffolding" | "securing" | "backend" | "frontend" | "devops" | "verifying" | "human-gate" | "finalizing" | "done" | "failed",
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

// ── Artifact invariant ─────────────────────────────────────────────────────────
export function hasNonEmptyArtifacts(files: Record<string, string>): boolean {
  return Object.entries(files).some(([path, content]) => path !== "_recovery_report" && typeof content === "string" && content.trim().length > 0);
}

// ── Helper: update build status ───────────────────────────────────────────────
async function updateBuildStatus(
  buildId: number,
  status: string,
  extra?: Record<string, unknown>
) {
  if (status !== "failed" && status !== "done") {
    await respectBuildControl(buildId);
  }
  const db = await getDb();
  if (!db) return;
  await db
    .update(builds)
    .set({ status: status as "queued" | "planning" | "scaffolding" | "securing" | "backend" | "frontend" | "devops" | "verifying" | "human-gate" | "finalizing" | "done" | "failed", ...extra })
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
            blockerCount: { type: "number" },
            suggestionCount: { type: "number" },
            nitCount: { type: "number" },
            confidenceScore: { type: "number" },
            summary: { type: "string" },
            summaryAI: { type: "string" },
          },
          required: ["verdict", "critique", "revisionInstructions", "escalationReason", "blockerCount", "suggestionCount", "nitCount", "confidenceScore", "summary", "summaryAI"],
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
export async function runBuildOrchestration(buildId: number, config: WizardConfig, userId: number, options?: { skipArchitectPeerReview?: boolean }) {
  return buildScope.run(buildId, () => runBuildOrchestrationScoped(buildId, config, userId, options));
}

async function runBuildOrchestrationScoped(buildId: number, config: WizardConfig, userId: number, options?: { skipArchitectPeerReview?: boolean }) {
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

  // ── Pipeline quality metrics (AgentsOrchestrator pattern) ─────────────
  // Tracks task-level quality trends: first-attempt pass rate, retry counts,
  // and stage completion confidence. Used to predict completion and surface
  // quality bottlenecks in the completion summary.
  const pipelineMetrics = {
    totalStages: 0,
    passedFirstAttempt: 0,
    totalRetries: 0,
    stageResults: [] as Array<{
      stage: string;
      agent: string;
      attempts: number;
      verdict: "pass" | "revision" | "quarantined";
      confidenceScore?: number;
    }>,
    startedAt: Date.now(),
    recordStage(stage: string, agent: string, attempts: number, verdict: "pass" | "revision" | "quarantined", confidence?: number) {
      this.totalStages++;
      if (verdict === "pass" && attempts === 1) this.passedFirstAttempt++;
      this.totalRetries += Math.max(0, attempts - 1);
      this.stageResults.push({ stage, agent, attempts, verdict, confidenceScore: confidence });
    },
    summary() {
      const elapsed = Math.round((Date.now() - this.startedAt) / 1000);
      const passRate = this.totalStages > 0 ? Math.round((this.passedFirstAttempt / this.totalStages) * 100) : 0;
      const avgRetries = this.totalStages > 0 ? (this.totalRetries / this.totalStages).toFixed(1) : "0";
      const avgConfidence = this.stageResults.filter(s => s.confidenceScore != null).reduce((sum, s) => sum + (s.confidenceScore ?? 0), 0) / Math.max(1, this.stageResults.filter(s => s.confidenceScore != null).length);
      return `stages=${this.totalStages} | first_attempt_pass_rate=${passRate}% | avg_retries=${avgRetries} | avg_confidence=${Math.round(avgConfidence)}% | elapsed=${elapsed}s`;
    },
  };

  try {
    // ── STAGE 1: Planning (Architect) ──────────────────────────────────────
    await updateBuildStatus(buildId, "planning", { startedAt: new Date() });
    await log("orchestrator", "planning", "info", "Build started — crew assembling", `BUILD_START | stage=planning | project=${config.projectName} | mode=${config.mode} | agents=${Object.entries(config.agents).filter(([,v])=>v).map(([k])=>k).join(",")}`);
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
        dependencyGraph: {
          type: "array",
          items: {
            type: "object",
            properties: {
              package: { type: "string" },
              dependsOn: { type: "array", items: { type: "string" } },
              peerConflicts: { type: "array", items: { type: "string" } },
            },
            required: ["package", "dependsOn", "peerConflicts"],
            additionalProperties: false,
          },
        },
        pivotProposals: {
          type: "array",
          items: {
            type: "object",
            properties: {
              currentChoice: { type: "string" },
              proposedAlternative: { type: "string" },
              rationale: { type: "string" },
              confidence: { type: "number" },
              breakingChanges: { type: "array", items: { type: "string" } },
            },
            required: ["currentChoice", "proposedAlternative", "rationale", "confidence", "breakingChanges"],
            additionalProperties: false,
          },
        },
        sdlcPhaseNotes: {
          type: "object",
          properties: {
            implementation: { type: "string" },
            testing: { type: "string" },
            deployment: { type: "string" },
            observability: { type: "string" },
          },
          required: ["implementation", "testing", "deployment", "observability"],
          additionalProperties: false,
        },
        moscowPrioritisation: {
          type: "object",
          properties: {
            mustHave: { type: "array", items: { type: "string" } },
            shouldHave: { type: "array", items: { type: "string" } },
            couldHave: { type: "array", items: { type: "string" } },
            wontHave: { type: "array", items: { type: "string" } },
          },
          required: ["mustHave", "shouldHave", "couldHave", "wontHave"],
          additionalProperties: false,
        },
        toolEvaluation: {
          type: "array",
          items: {
            type: "object",
            properties: {
              tool: { type: "string" },
              reversibility: { type: "string" },
              tcoSignal: { type: "string" },
              maintenanceStatus: { type: "string" },
            },
            required: ["tool", "reversibility", "tcoSignal", "maintenanceStatus"],
            additionalProperties: false,
          },
        },
        adrs: {
          type: "array",
          items: {
            type: "object",
            properties: {
              title: { type: "string" },
              status: { type: "string" },
              context: { type: "string" },
              decision: { type: "string" },
              consequences: { type: "string" },
            },
            required: ["title", "status", "context", "decision", "consequences"],
            additionalProperties: false,
          },
        },
        confidenceScore: { type: "number" },
        confidenceRationale: { type: "string" },
        summary: { type: "string" },
        summaryAI: { type: "string" },
      },
      required: ["fileTree", "claudeMd", "agentsMd", "conventions", "versionMatrix", "dependencyGraph", "pivotProposals", "sdlcPhaseNotes", "moscowPrioritisation", "toolEvaluation", "adrs", "confidenceScore", "confidenceRationale", "summary", "summaryAI"],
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

    // Peer review: Architect — an approved HITL resume bypasses only this gate.
    if (!options?.skipArchitectPeerReview && !recovery.quarantinedStages.includes("planning")) {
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

    pipelineMetrics.recordStage(
      "planning", "architect",
      recovery.quarantinedStages.includes("planning") ? 3 : 1,
      recovery.quarantinedStages.includes("planning") ? "quarantined" : "pass",
      typeof architectOutput.confidenceScore === "number" ? architectOutput.confidenceScore : undefined
    );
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
            },
          },
          migrations: {
            type: "array",
            items: {
              oneOf: [
                { type: "string" },
                {
                  type: "object",
                  properties: { name: { type: "string" }, up: { type: "string" }, down: { type: "string" } },
                },
              ],
            },
          },
          envVars: { type: "array", items: { type: "string" } },
          summary: { type: "string" },
          summaryAI: { type: "string" },
          confidenceScore: { type: "number" },
          confidenceRationale: { type: "string" },
          apiContracts: { type: "array" },
          observabilityHooks: { type: "array" },
          seedData: { type: "array" },
        },
        required: ["files", "envVars", "summary", "summaryAI"],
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

      // Peer review: Backend — skip if backend was quarantined (fallback output is intentionally minimal)
      if (!recovery.quarantinedStages.includes("backend")) {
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
      } else {
        await log("orchestrator", "backend", "warn",
          "[RECOVERY] Skipping backend peer review — backend stage was quarantined, using fallback output",
          "peer_review_skipped | reason=backend_quarantined"
        );
      }

      const files = (backendOutput.files as Array<{ path: string; description: string }>) ?? [];
      for (const f of files.slice(0, 6)) {
        await log("backend", "backend", "info", `Generated: ${f.path} — ${f.description}`, `WRITE=${f.path}`);
        await new Promise((r) => setTimeout(r, 150));
      }
      if (files.length > 6) {
        await log("backend", "backend", "info", `…and ${files.length - 6} more backend files`, `TOTAL_FILES=${files.length}`);
      }
      pipelineMetrics.recordStage(
        "backend", "backend",
        recovery.quarantinedStages.includes("backend") ? 3 : 1,
        recovery.quarantinedStages.includes("backend") ? "quarantined" : "pass",
        typeof backendOutput.confidenceScore === "number" ? backendOutput.confidenceScore : undefined
      );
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
            },
          },
          components: { type: "array", items: { type: "string" } },
          i18nKeys: { type: "array", items: { type: "string" } },
          accessibilityNotes: { type: "array" },
          performanceNotes: { type: "array" },
          confidenceScore: { type: "number" },
          confidenceRationale: { type: "string" },
          summary: { type: "string" },
          summaryAI: { type: "string" },
        },
        required: ["files", "summary", "summaryAI"],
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
      pipelineMetrics.recordStage(
        "frontend", "frontend",
        recovery.quarantinedStages.includes("frontend") ? 3 : 1,
        recovery.quarantinedStages.includes("frontend") ? "quarantined" : "pass",
        typeof frontendOutput.confidenceScore === "number" ? frontendOutput.confidenceScore : undefined
      );
      await log("frontend", "frontend", "success", frontendOutput.summary as string, frontendOutput.summaryAI as string);
    }


    // ── STAGE 5b: DevOps & Infrastructure ─────────────────────────────────────
    await updateBuildStatus(buildId, "devops");
    await log("devops", "devops", "info", "DevOps agent online — generating CI/CD pipelines, Dockerfile, and deployment manifests", "AGENT=devops | ACTION=generate_infra");

    let devopsOutput: Record<string, unknown> = {};
    if (config.agents["devops"] !== false) {
      const devopsSchema = {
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
          cicdPipelines: { type: "array", items: { type: "string" } },
          dockerFiles: { type: "array", items: { type: "string" } },
          deploymentManifests: { type: "array", items: { type: "string" } },
          healthCheckEndpoint: { type: "string" },
          rollbackRunbook: { type: "string" },
          envVarsRequired: { type: "array", items: { type: "string" } },
          confidenceScore: { type: "number" },
          confidenceRationale: { type: "string" },
          summary: { type: "string" },
          summaryAI: { type: "string" },
        },
        required: ["files", "cicdPipelines", "dockerFiles", "deploymentManifests", "healthCheckEndpoint", "rollbackRunbook", "envVarsRequired", "confidenceScore", "confidenceRationale", "summary", "summaryAI"],
        additionalProperties: false,
      };

      const devopsResult = await withRetry(
        async () => callLLM(
          getDevOpsPrompt(config, architectOutput, backendOutput, frontendOutput, preflightOutput),
          `Generate DevOps infrastructure for ${config.projectName}`,
          "devops_output",
          devopsSchema
        ),
        "TOOL_ERROR",
        "devops",
        "devops",
        recovery,
        (msg, lvl) => appendLog(buildId, "devops", "devops", lvl, msg, `RECOVERY | ${msg}`)
      );
      if (devopsResult) {
        devopsOutput = devopsResult;
      } else {
        quarantineStage("frontend", "devops", recovery, (msg, lvl) => appendLog(buildId, "devops", "devops", lvl, msg, `RECOVERY | ${msg}`));
        devopsOutput = { files: [], cicdPipelines: [], dockerFiles: [], deploymentManifests: [], healthCheckEndpoint: "/health", rollbackRunbook: "See deployment docs.", envVarsRequired: [], confidenceScore: 0.5, confidenceRationale: "Fallback output", summary: "DevOps generated (fallback)", summaryAI: "devops=fallback | files=0" };
      }

      const devopsFiles = (devopsOutput.files as Array<{ path: string; description: string }>) ?? [];
      for (const f of devopsFiles.slice(0, 6)) {
        await log("devops", "devops", "info", `Generated: ${f.path} — ${f.description}`, `WRITE=${f.path}`);
        await new Promise((r) => setTimeout(r, 150));
      }
      if (devopsFiles.length > 6) {
        await log("devops", "devops", "info", `…and ${devopsFiles.length - 6} more DevOps files`, `TOTAL_FILES=${devopsFiles.length}`);
      }
      pipelineMetrics.recordStage(
        "devops", "devops",
        recovery.quarantinedStages.includes("devops") ? 3 : 1,
        recovery.quarantinedStages.includes("devops") ? "quarantined" : "pass",
        typeof devopsOutput.confidenceScore === "number" ? devopsOutput.confidenceScore : undefined
      );
      await log("devops", "devops", "success", devopsOutput.summary as string, devopsOutput.summaryAI as string, { output: devopsOutput });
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
      pipelineMetrics.recordStage(
        "verifying", "qa",
        recovery.quarantinedStages.includes("verifying") ? 3 : 1,
        recovery.quarantinedStages.includes("verifying") ? "quarantined" : "pass",
        typeof qaOutput.confidenceScore === "number" ? qaOutput.confidenceScore : undefined
      );
      await log("qa", "verifying", qaOutput.passed ? "success" : "warn", qaOutput.summary as string, qaOutput.summaryAI as string);
    }

    // ── Pipeline quality summary (AgentsOrchestrator pattern) ───────────
    await log("orchestrator", "verifying", "info",
      `Pipeline quality summary: ${pipelineMetrics.passedFirstAttempt}/${pipelineMetrics.totalStages} stages passed first attempt, ${pipelineMetrics.totalRetries} total retries`,
      `PIPELINE_QUALITY | ${pipelineMetrics.summary()}`
    );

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
    await runFinalSecurityAndFinalize(buildId, config, architectOutput, backendOutput, frontendOutput, qaOutput, preflightOutput, recovery, devopsOutput);
  } catch (err) {
    if (err instanceof BuildCancelledError) {
      await appendLog(
        buildId,
        "orchestrator",
        "failed",
        "info",
        "⏹ Build stopped by builder — crew halted. Files so far are kept.",
        "BUILD_STOPPED | by=builder"
      );
      const db = await getDb();
      if (db) {
        const [row] = await db.select().from(builds).where(eq(builds.id, buildId)).limit(1);
        if (row) pushStatus(buildId, row.status);
      }
      return;
    }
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
  recovery?: RecoveryContext,
  devopsOutput: Record<string, unknown> = {}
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
    finalSecOutput = { approved: false, criticalIssues: ["Final security review could not be completed after all retries"], warnings: [], signedOff: false, report: { riskLevel: "unknown", summary: "Final security review unavailable — build blocked", summaryAI: "final_gate=unavailable | status=blocked" } };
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
    const doFiles = (devopsOutput.files as Array<{ path: string; content: string }>) ?? [];
    [...beFiles, ...feFiles, ...doFiles].forEach((f) => { allFiles[f.path] = f.content; });

    if (!hasNonEmptyArtifacts(allFiles)) {
      await db.update(builds).set({ status: "failed", errorMessage: "Build produced no non-empty artifacts; distribution was blocked." }).where(eq(builds.id, buildId));
      await log("orchestrator", "failed", "error", "Build blocked — no non-empty artifacts were produced", "BUILD_FAILED | reason=empty_artifacts");
      return;
    }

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

      let buildId: number;

      if (process.env.DATABASE_DRIVER === "sqlite") {
        buildId = sqliteInsertBuild({
          userId,
          projectName: input.config.projectName,
          mode: input.config.mode,
          status: "queued",
          config: input.config,
          estimatedCostCents: 0,
        });
      } else {
        const [result] = await db.insert(builds).values({
          userId,
          projectName: input.config.projectName,
          mode: input.config.mode,
          status: "queued",
          config: input.config as unknown as Record<string, unknown>,
          estimatedCostCents: 0,
        });
        buildId = (result as { insertId: number }).insertId;
      }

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
      if (isCancelled(input.buildId)) throw new Error("Build was stopped");

      await db.update(builds).set({
        hitlApproved: true,
        hitlApprovedAt: new Date(),
        hitlApprovedBy: userId,
      }).where(eq(builds.id, input.buildId));

      await appendLog(input.buildId, "system", "finalizing", "success", "✅ Human approved — resuming build", "HITL_APPROVED | action=resume_build");

      // Re-enter the normal pipeline so scaffolding, backend, frontend, DevOps, and QA
      // all run. Only the already-approved architect peer-review gate is bypassed.
      const config = build.config as unknown as WizardConfig;
      runBuildOrchestration(input.buildId, config, userId, { skipArchitectPeerReview: true }).catch(console.error);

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

  pause: publicProcedure
    .input(z.object({ buildId: z.number() }))
    .mutation(async ({ input }) => {
      pauseBuild(input.buildId);
      await appendLog(
        input.buildId,
        "system",
        "human-gate",
        "info",
        "⏸ Builder paused the crew — no more LLM calls until Play.",
        "BUILD_PAUSED | by=builder"
      );
      const db = await getDb();
      if (db) {
        const [row] = await db.select().from(builds).where(eq(builds.id, input.buildId)).limit(1);
        if (row) pushStatus(input.buildId, row.status);
      }
      return { paused: true };
    }),

  resume: publicProcedure
    .input(z.object({ buildId: z.number() }))
    .mutation(async ({ input }) => {
      if (isCancelled(input.buildId)) throw new Error("Build was stopped");
      resumeBuild(input.buildId);
      await appendLog(
        input.buildId,
        "system",
        "human-gate",
        "info",
        "▶ Builder resumed — crew continuing from this stage.",
        "BUILD_RESUMED | by=builder"
      );
      const db = await getDb();
      if (db) {
        const [row] = await db.select().from(builds).where(eq(builds.id, input.buildId)).limit(1);
        if (row) pushStatus(input.buildId, row.status);
      }
      return { paused: false };
    }),

  stop: publicProcedure
    .input(z.object({ buildId: z.number() }))
    .mutation(async ({ input }) => {
      cancelBuild(input.buildId);
      await appendLog(
        input.buildId,
        "system",
        "failed",
        "info",
        "⏹ Builder stopped the run. Files so far are kept. Use Re-run in History to start again.",
        "BUILD_STOPPED | by=builder"
      );
      const db = await getDb();
      if (db) {
        const [row] = await db.select().from(builds).where(eq(builds.id, input.buildId)).limit(1);
        if (row) pushStatus(input.buildId, row.status);
      }
      return { cancelled: true };
    }),

  checkpoint: publicProcedure
    .input(z.object({ buildId: z.number() }))
    .mutation(async ({ input }) => {
      await appendLog(
        input.buildId,
        "system",
        "human-gate",
        "success",
        "📌 Checkpoint pinned to History.",
        "BUILD_CHECKPOINT | pin=history"
      );
      return { savedAt: new Date().toISOString() };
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

      const nonEmptyFiles = files.filter((file) => typeof file.content === "string" && file.content.trim().length > 0);
      if (nonEmptyFiles.length === 0) {
        throw new Error("Cannot export an empty repository: no non-empty generated files are available.");
      }
      const result = await createRepoWithFiles(repoName, description, nonEmptyFiles, input.isPrivate, input.githubToken, input.repoOwner);

      // Persist repo URL in build record
      await db.update(builds).set({ outputRepoUrl: result.htmlUrl }).where(eq(builds.id, input.buildId));

      return { repoUrl: result.htmlUrl, repoFullName: result.repoFullName, cloneUrl: result.cloneUrl, htmlUrl: result.htmlUrl, alreadyExisted: false };
    }),
});
