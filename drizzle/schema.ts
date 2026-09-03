import {
  int,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  varchar,
  json,
  boolean,
} from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

// ── Builds ────────────────────────────────────────────────────────────────────
export const builds = mysqlTable("builds", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  projectName: varchar("projectName", { length: 128 }).notNull(),
  mode: mysqlEnum("mode", ["fresh", "frame", "existing"]).notNull(),
  status: mysqlEnum("status", [
    "queued",
    "planning",
    "scaffolding",
    "securing",
    "backend",
    "frontend",
    "devops",
    "verifying",
    "human-gate",
    "finalizing",
    "done",
    "failed",
  ])
    .default("queued")
    .notNull(),
  // Full wizard config snapshot (JSON)
  config: json("config").notNull(),
  // Stack selections summary
  stackSummary: json("stackSummary"),
  // Feature selections
  featuresSummary: json("featuresSummary"),
  // Crew selections
  crewSummary: json("crewSummary"),
  // Estimated monthly cost in USD cents
  estimatedCostCents: int("estimatedCostCents").default(0),
  // Output artifacts
  outputRepoUrl: text("outputRepoUrl"),
  outputFileTree: json("outputFileTree"),
  outputGeneratedFiles: json("outputGeneratedFiles"), // { "CLAUDE.md": "...", "AGENTS.md": "...", ".mcp.json": "..." }
  // Security report
  securityReport: json("securityReport"),
  // HITL gate
  hitlApproved: boolean("hitlApproved").default(false),
  hitlApprovedAt: timestamp("hitlApprovedAt"),
  hitlApprovedBy: int("hitlApprovedBy"),
  // Error info
  errorMessage: text("errorMessage"),
  // Timestamps
  startedAt: timestamp("startedAt"),
  completedAt: timestamp("completedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Build = typeof builds.$inferSelect;
export type InsertBuild = typeof builds.$inferInsert;

// ── Build Logs ────────────────────────────────────────────────────────────────
export const buildLogs = mysqlTable("build_logs", {
  id: int("id").autoincrement().primaryKey(),
  buildId: int("buildId").notNull(),
  // Which agent produced this log
  agent: mysqlEnum("agent", [
    "architect",
    "security",
    "backend",
    "frontend",
    "qa",
    "devops",
    "orchestrator",
    "system",
  ]).notNull(),
  // Build stage when this log was emitted
  stage: mysqlEnum("stage", [
    "planning",
    "scaffolding",
    "securing",
    "backend",
    "frontend",
    "devops",
    "verifying",
    "human-gate",
    "finalizing",
    "done",
    "failed",
  ]).notNull(),
  // Log level
  level: mysqlEnum("level", ["info", "warn", "error", "success", "hitl"]).default("info").notNull(),
  // Human-readable message
  messageHuman: text("messageHuman").notNull(),
  // AI/machine-readable message
  messageAI: text("messageAI"),
  // Optional structured data (tool calls, decisions, etc.)
  metadata: json("metadata"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type BuildLog = typeof buildLogs.$inferSelect;
export type InsertBuildLog = typeof buildLogs.$inferInsert;

// ── User Recipes ──────────────────────────────────────────────────────────────
export const userRecipes = mysqlTable("user_recipes", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  name: varchar("name", { length: 128 }).notNull(),
  emoji: varchar("emoji", { length: 8 }).default("🥪"),
  tagline: text("tagline"),
  tags: json("tags"), // string[]
  difficulty: mysqlEnum("difficulty", ["starter", "mid", "advanced"]).default("mid").notNull(),
  // Full wizard config snapshot
  config: json("config").notNull(),
  // Estimated cost in USD cents
  estimatedCostCents: int("estimatedCostCents").default(0),
  // Source build ID (if saved from a completed build)
  sourceBuildId: int("sourceBuildId"),
  // Usage count
  useCount: int("useCount").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type UserRecipe = typeof userRecipes.$inferSelect;
export type InsertUserRecipe = typeof userRecipes.$inferInsert;

// ── LLM Settings ──────────────────────────────────────────────────────────────
// Persists per-user LLM provider configuration (API keys, base URLs, model overrides).
// API keys are stored as-is (the DB connection itself is TLS-encrypted at rest).
// Keys are NEVER returned to the client in plaintext — only a masked status indicator is exposed.
export const llmSettings = mysqlTable("llm_settings", {
  id: int("id").autoincrement().primaryKey(),
  // Owner of this configuration
  userId: int("userId").notNull(),
  // Provider key: manus | anthropic | openai | ollama | openai-compat
  providerKey: varchar("providerKey", { length: 64 }).notNull(),
  // API key for this provider (null = not configured, use built-in)
  apiKey: text("apiKey"),
  // Base URL override (used for ollama and openai-compat)
  baseUrl: text("baseUrl"),
  // Model override (e.g. "claude-opus-4-5", "gpt-4o")
  model: varchar("model", { length: 128 }),
  // Human-readable name for openai-compat custom providers
  customName: varchar("customName", { length: 128 }),
  // Whether this is the currently active provider for this user
  isActive: boolean("isActive").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type LlmSetting = typeof llmSettings.$inferSelect;
export type InsertLlmSetting = typeof llmSettings.$inferInsert;
