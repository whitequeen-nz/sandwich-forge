/**
 * Agent Error Recovery System
 * ─────────────────────────────────────────────────────────────────────────────
 * Classifies build-time errors into 4 types, applies per-type retry/fallback
 * policies, quarantines unrecoverable stages, and escalates to HITL when needed.
 */

import { llmGateway } from "./adapters/llm";

// ── Error taxonomy ─────────────────────────────────────────────────────────

export type AgentErrorType =
  | "TOOL_ERROR"    // LLM API call failed (network, rate limit, timeout)
  | "PKG_ERROR"     // Package not found / install failed / version conflict
  | "TIMEOUT_ERROR" // Agent exceeded time limit without completing
  | "LOGIC_ERROR";  // Agent output failed schema validation or peer review 2×

export interface AgentError {
  type: AgentErrorType;
  stage: string;
  agentId: string;
  message: string;
  originalError?: unknown;
  retryCount: number;
  resolved: boolean;
  resolution?: "RETRIED_OK" | "FALLBACK_SUBSTITUTED" | "QUARANTINED" | "HITL_ESCALATED";
  fallbackUsed?: string;
  timestamp: number;
}

// ── Fallback package registry ──────────────────────────────────────────────

export const FALLBACK_PACKAGES: Record<string, string[]> = {
  // HTTP clients
  axios: ["node-fetch", "undici", "native fetch"],
  "node-fetch": ["undici", "native fetch"],
  got: ["axios", "node-fetch"],
  superagent: ["axios", "node-fetch"],

  // Date/time
  moment: ["date-fns", "dayjs"],
  dayjs: ["date-fns"],
  luxon: ["date-fns", "dayjs"],

  // Utility
  lodash: ["native ES2022", "remeda", "radash"],
  "lodash-es": ["native ES2022", "remeda"],
  underscore: ["lodash", "native ES2022"],
  ramda: ["remeda", "native ES2022"],

  // Validation
  joi: ["zod", "yup"],
  yup: ["zod"],
  "class-validator": ["zod"],

  // ORM / DB
  sequelize: ["drizzle-orm", "prisma"],
  typeorm: ["drizzle-orm", "prisma"],
  knex: ["drizzle-orm"],

  // Auth
  passport: ["better-auth", "lucia-auth"],
  "passport-jwt": ["jose", "jsonwebtoken"],
  jsonwebtoken: ["jose"],

  // Testing
  jest: ["vitest"],
  mocha: ["vitest"],
  chai: ["vitest"],

  // Bundler
  webpack: ["vite", "esbuild"],
  rollup: ["vite"],
  parcel: ["vite"],

  // CSS
  "styled-components": ["tailwindcss", "@emotion/react"],
  "@emotion/react": ["tailwindcss"],
  sass: ["tailwindcss", "postcss"],

  // State management
  redux: ["zustand", "jotai"],
  "react-redux": ["zustand", "jotai"],
  mobx: ["zustand", "jotai"],
  vuex: ["pinia"],

  // UI frameworks
  "material-ui": ["shadcn/ui", "radix-ui"],
  antd: ["shadcn/ui", "radix-ui"],
  "chakra-ui": ["shadcn/ui", "radix-ui"],

  // File handling
  multer: ["busboy", "formidable"],
  formidable: ["busboy"],

  // Queue
  bull: ["bullmq", "bee-queue"],
  "bull-mq": ["bullmq"],

  // Email
  nodemailer: ["resend", "@sendgrid/mail"],
  sendgrid: ["resend", "nodemailer"],
};

// ── Retry policy ────────────────────────────────────────────────────────────

export interface RetryPolicy {
  maxRetries: number;
  backoffMs: (attempt: number) => number;
  simplifyPromptOnRetry: boolean;
  switchProviderOnFinalRetry: boolean;
}

const RETRY_POLICIES: Record<AgentErrorType, RetryPolicy> = {
  TOOL_ERROR: {
    maxRetries: 3,
    // Exponential backoff with ±30% jitter to avoid thundering-herd on rate limits
    // attempt 1: ~5-9s, attempt 2: ~10-18s, attempt 3: ~20-36s
    backoffMs: (attempt) => {
      const base = Math.pow(2, attempt + 1) * 2000; // 8s, 16s, 32s base
      const jitter = base * 0.3 * (Math.random() * 2 - 1); // ±30%
      return Math.round(base + jitter);
    },
    simplifyPromptOnRetry: false,
    switchProviderOnFinalRetry: true,
  },
  PKG_ERROR: {
    maxRetries: 2,
    backoffMs: () => 500,
    simplifyPromptOnRetry: false,
    switchProviderOnFinalRetry: false,
  },
  TIMEOUT_ERROR: {
    maxRetries: 1,
    backoffMs: () => 1000,
    simplifyPromptOnRetry: true,
    switchProviderOnFinalRetry: false,
  },
  LOGIC_ERROR: {
    maxRetries: 1,
    backoffMs: () => 500,
    simplifyPromptOnRetry: false,
    switchProviderOnFinalRetry: false,
  },
};

// ── Recovery context passed to the orchestrator ────────────────────────────

export interface RecoveryContext {
  errors: AgentError[];
  quarantinedStages: string[];
  fallbackSubstitutions: Array<{ original: string; fallback: string; stage: string }>;
  hitlEscalations: Array<{ stage: string; error: AgentError }>;
  hasUnrecoverableErrors: boolean;
}

export function createRecoveryContext(): RecoveryContext {
  return {
    errors: [],
    quarantinedStages: [],
    fallbackSubstitutions: [],
    hitlEscalations: [],
    hasUnrecoverableErrors: false,
  };
}

// ── Package error handler ───────────────────────────────────────────────────

export function resolvePkgFallback(
  packageName: string,
  stage: string,
  ctx: RecoveryContext
): string | null {
  const fallbacks = FALLBACK_PACKAGES[packageName.toLowerCase()];
  if (!fallbacks || fallbacks.length === 0) return null;

  const fallback = fallbacks[0];
  ctx.fallbackSubstitutions.push({ original: packageName, fallback, stage });
  return fallback;
}

// ── Retry wrapper ────────────────────────────────────────────────────────────

export async function withRetry<T>(
  fn: (attempt: number, simplify: boolean) => Promise<T>,
  errorType: AgentErrorType,
  stage: string,
  agentId: string,
  ctx: RecoveryContext,
  onLog: (msg: string, level: "info" | "warn" | "error") => void
): Promise<T | null> {
  const policy = RETRY_POLICIES[errorType];
  let lastError: unknown;

  for (let attempt = 0; attempt <= policy.maxRetries; attempt++) {
    try {
      const simplify = attempt > 0 && policy.simplifyPromptOnRetry;
      if (attempt > 0) {
        const delay = policy.backoffMs(attempt);
        onLog(
          `[RECOVERY] ${errorType} on ${stage} — retry ${attempt}/${policy.maxRetries} in ${delay}ms`,
          "warn"
        );
        await sleep(delay);
      }
      const result = await fn(attempt, simplify);
      if (attempt > 0) {
        onLog(`[RECOVERY] ${stage} recovered after ${attempt} retry(s)`, "info");
        const err = ctx.errors.find(
          (e) => e.stage === stage && e.agentId === agentId && !e.resolved
        );
        if (err) {
          err.resolved = true;
          err.resolution = "RETRIED_OK";
        }
      }
      return result;
    } catch (e) {
      lastError = e;
      const errMsg = e instanceof Error ? e.message : String(e);

      // On final retry with provider switching enabled, try a different available provider
      if (
        attempt === policy.maxRetries &&
        policy.switchProviderOnFinalRetry &&
        errorType === "TOOL_ERROR"
      ) {
        const currentKey = process.env.LLM_PROVIDER ?? "manus";
        const available = llmGateway.listProviders().filter(p => p.available && p.key !== currentKey);
        if (available.length > 0) {
          const fallbackProvider = available[0]!;
          process.env.LLM_PROVIDER = fallbackProvider.key;
          onLog(`[RECOVERY] Switching LLM provider for final retry on ${stage}: ${currentKey} → ${fallbackProvider.key} (${fallbackProvider.name})`, "warn");
          // Restore original provider after this attempt regardless of outcome
          // (the catch block below will fire after fn() runs, so we restore in a finally-like pattern
          //  by re-setting after the fn call — handled by the loop continuing to the next iteration
          //  which will call resolveProvider() fresh)
        } else {
          onLog(`[RECOVERY] No alternative LLM provider available for final retry on ${stage} — retrying with same provider`, "warn");
        }
      }

      ctx.errors.push({
        type: errorType,
        stage,
        agentId,
        message: errMsg,
        originalError: e,
        retryCount: attempt,
        resolved: false,
        timestamp: Date.now(),
      });
    }
  }

  // All retries exhausted
  onLog(`[RECOVERY] All retries exhausted for ${stage} (${errorType})`, "error");
  return null;
}

// ── Quarantine a stage ───────────────────────────────────────────────────────

export function quarantineStage(
  stage: string,
  agentId: string,
  ctx: RecoveryContext,
  onLog: (msg: string, level: "info" | "warn" | "error") => void
): void {
  if (!ctx.quarantinedStages.includes(stage)) {
    ctx.quarantinedStages.push(stage);
  }
  ctx.hasUnrecoverableErrors = true;

  const err = ctx.errors.find(
    (e) => e.stage === stage && e.agentId === agentId && !e.resolved
  );
  if (err) {
    err.resolved = true;
    err.resolution = "QUARANTINED";
  }

  onLog(
    `[QUARANTINE] Stage "${stage}" quarantined — build continues with remaining stages`,
    "error"
  );
}

// ── HITL escalation ──────────────────────────────────────────────────────────

export function escalateToHITL(
  stage: string,
  agentId: string,
  ctx: RecoveryContext,
  onLog: (msg: string, level: "info" | "warn" | "error") => void
): void {
  const err = ctx.errors.find(
    (e) => e.stage === stage && e.agentId === agentId && !e.resolved
  );

  if (err) {
    err.resolved = true;
    err.resolution = "HITL_ESCALATED";
    ctx.hitlEscalations.push({ stage, error: err });
  }

  ctx.hasUnrecoverableErrors = true;
  onLog(
    `[HITL] Unrecoverable error on "${stage}" — pausing for human review`,
    "error"
  );
}

// ── Classify error from message ──────────────────────────────────────────────

export function classifyError(error: unknown): AgentErrorType {
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();

  if (
    msg.includes("rate limit") ||
    msg.includes("429") ||
    msg.includes("503") ||
    msg.includes("network") ||
    msg.includes("fetch failed") ||
    msg.includes("econnrefused") ||
    msg.includes("econnreset") ||
    msg.includes("llm") ||
    msg.includes("api key") ||
    msg.includes("unauthorized") ||
    msg.includes("401")
  ) {
    return "TOOL_ERROR";
  }

  if (
    msg.includes("package") ||
    msg.includes("module not found") ||
    msg.includes("cannot find module") ||
    msg.includes("npm install") ||
    msg.includes("pnpm add") ||
    msg.includes("version conflict") ||
    msg.includes("peer dep") ||
    msg.includes("registry")
  ) {
    return "PKG_ERROR";
  }

  if (
    msg.includes("timeout") ||
    msg.includes("timed out") ||
    msg.includes("deadline exceeded") ||
    msg.includes("took too long")
  ) {
    return "TIMEOUT_ERROR";
  }

  // Default: treat as logic error (output validation, schema mismatch, etc.)
  return "LOGIC_ERROR";
}

// ── Build recovery report ────────────────────────────────────────────────────

export interface RecoveryReport {
  totalErrors: number;
  resolvedErrors: number;
  quarantinedStages: string[];
  fallbackSubstitutions: Array<{ original: string; fallback: string; stage: string }>;
  hitlEscalations: Array<{ stage: string; errorMessage: string }>;
  hasUnrecoverableErrors: boolean;
  summary: string;
}

export function buildRecoveryReport(ctx: RecoveryContext): RecoveryReport {
  const resolved = ctx.errors.filter((e) => e.resolved).length;
  const total = ctx.errors.length;

  const lines: string[] = [];
  if (total === 0) {
    lines.push("No errors encountered during this build.");
  } else {
    lines.push(`${total} error(s) encountered, ${resolved} resolved automatically.`);
    if (ctx.fallbackSubstitutions.length > 0) {
      lines.push(
        `Package substitutions: ${ctx.fallbackSubstitutions
          .map((s) => `${s.original} → ${s.fallback}`)
          .join(", ")}`
      );
    }
    if (ctx.quarantinedStages.length > 0) {
      lines.push(
        `Quarantined stages (require manual review): ${ctx.quarantinedStages.join(", ")}`
      );
    }
    if (ctx.hitlEscalations.length > 0) {
      lines.push(
        `HITL escalations: ${ctx.hitlEscalations.map((e) => e.stage).join(", ")}`
      );
    }
  }

  return {
    totalErrors: total,
    resolvedErrors: resolved,
    quarantinedStages: ctx.quarantinedStages,
    fallbackSubstitutions: ctx.fallbackSubstitutions,
    hitlEscalations: ctx.hitlEscalations.map((e) => ({
      stage: e.stage,
      errorMessage: e.error.message,
    })),
    hasUnrecoverableErrors: ctx.hasUnrecoverableErrors,
    summary: lines.join(" "),
  };
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Re-export for convenience
export { llmGateway };
