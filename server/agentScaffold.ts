/**
 * agentScaffold.ts
 *
 * Generates a complete, LLM-agnostic agentic project scaffold for GitHub output.
 * Inspired by the Claude Code Project Structure reference, but provider-aware:
 *
 *   anthropic   → CLAUDE.md  + .claude/  + .mcp.json
 *   openai      → AGENTS.md  + .openai/  + .mcp.json
 *   manus       → AGENTS.md  + .agent/   + .mcp.json   (Gemini 2.5 Flash via Manus)
 *   ollama      → AGENTS.md  + .ollama/  + .mcp.json
 *   openai-compat → AGENTS.md + .agent/ + .mcp.json
 *   cursor      → CURSOR.md  + .cursor/  + .mcp.json
 *   gemini      → GEMINI.md  + .gemini/  + .mcp.json
 *
 * All generated files are returned as FileEntry[] ready to be pushed to GitHub.
 */

export interface FileEntry {
  path: string;
  content: string;
}

export interface ScaffoldInput {
  projectName: string;
  providerKey: string;           // from llmGateway.getActiveProvider()
  providerName: string;          // human-readable, e.g. "Claude (Anthropic)"
  stack: Record<string, string>; // e.g. { frontend: "React", backend: "Express", db: "Postgres" }
  features: string[];
  packages: string[];
  mcpServers: string[];          // e.g. ["github", "postgres", "slack"]
  agents: Record<string, boolean>;
  /** Optional rich CLAUDE.md / AGENTS.md content from architect LLM output */
  agentsMdContent?: string;
  claudeMdContent?: string;
}

// ── Provider profile ──────────────────────────────────────────────────────────

interface ProviderProfile {
  /** Primary memory / context file name */
  memoryFile: string;
  /** Config directory (e.g. .claude, .openai) */
  configDir: string;
  /** Settings file name inside configDir */
  settingsFile: string;
  /** Local overrides file (gitignored) */
  settingsLocalFile: string;
  /** Commands subdirectory */
  commandsDir: string;
  /** Human-readable display name */
  displayName: string;
  /** Whether this provider supports MCP natively */
  mcpNative: boolean;
  /** Env var for thinking tokens budget */
  thinkingTokensEnv: string;
  /** Env var for context compaction */
  compactEnv: string;
  /** Hook command for pre-tool safety check */
  preToolHookCmd: string;
  /** Hook command for post-tool lint */
  postToolHookCmd: string;
}

const PROVIDER_PROFILES: Record<string, ProviderProfile> = {
  anthropic: {
    memoryFile: "CLAUDE.md",
    configDir: ".claude",
    settingsFile: "settings.json",
    settingsLocalFile: "settings.local.json",
    commandsDir: "commands",
    displayName: "Claude (Anthropic)",
    mcpNative: true,
    thinkingTokensEnv: "MAX_THINKING_TOKENS",
    compactEnv: "CLAUDE_AUTOCOMPACT_PCT_OVERRIDE",
    preToolHookCmd: "sbck-safety.sh",
    postToolHookCmd: "npm run lint",
  },
  openai: {
    memoryFile: "AGENTS.md",
    configDir: ".openai",
    settingsFile: "config.json",
    settingsLocalFile: "config.local.json",
    commandsDir: "prompts",
    displayName: "GPT-4o (OpenAI)",
    mcpNative: false,
    thinkingTokensEnv: "OPENAI_MAX_TOKENS",
    compactEnv: "OPENAI_CONTEXT_LIMIT_PCT",
    preToolHookCmd: "safety-check.sh",
    postToolHookCmd: "npm run lint",
  },
  manus: {
    memoryFile: "AGENTS.md",
    configDir: ".agent",
    settingsFile: "config.json",
    settingsLocalFile: "config.local.json",
    commandsDir: "prompts",
    displayName: "Gemini 2.5 Flash (Manus)",
    mcpNative: false,
    thinkingTokensEnv: "AGENT_MAX_TOKENS",
    compactEnv: "AGENT_CONTEXT_LIMIT_PCT",
    preToolHookCmd: "safety-check.sh",
    postToolHookCmd: "npm run lint",
  },
  ollama: {
    memoryFile: "AGENTS.md",
    configDir: ".ollama",
    settingsFile: "config.json",
    settingsLocalFile: "config.local.json",
    commandsDir: "prompts",
    displayName: "Ollama (Local)",
    mcpNative: false,
    thinkingTokensEnv: "OLLAMA_MAX_TOKENS",
    compactEnv: "OLLAMA_CONTEXT_LIMIT_PCT",
    preToolHookCmd: "safety-check.sh",
    postToolHookCmd: "npm run lint",
  },
  "openai-compat": {
    memoryFile: "AGENTS.md",
    configDir: ".agent",
    settingsFile: "config.json",
    settingsLocalFile: "config.local.json",
    commandsDir: "prompts",
    displayName: "OpenAI-Compatible LLM",
    mcpNative: false,
    thinkingTokensEnv: "AGENT_MAX_TOKENS",
    compactEnv: "AGENT_CONTEXT_LIMIT_PCT",
    preToolHookCmd: "safety-check.sh",
    postToolHookCmd: "npm run lint",
  },
  gemini: {
    memoryFile: "GEMINI.md",
    configDir: ".gemini",
    settingsFile: "settings.json",
    settingsLocalFile: "settings.local.json",
    commandsDir: "commands",
    displayName: "Gemini (Google)",
    mcpNative: true,
    thinkingTokensEnv: "GEMINI_MAX_TOKENS",
    compactEnv: "GEMINI_CONTEXT_LIMIT_PCT",
    preToolHookCmd: "safety-check.sh",
    postToolHookCmd: "npm run lint",
  },
  cursor: {
    memoryFile: "CURSOR.md",
    configDir: ".cursor",
    settingsFile: "settings.json",
    settingsLocalFile: "settings.local.json",
    commandsDir: "rules",
    displayName: "Cursor",
    mcpNative: true,
    thinkingTokensEnv: "CURSOR_MAX_TOKENS",
    compactEnv: "CURSOR_CONTEXT_LIMIT_PCT",
    preToolHookCmd: "safety-check.sh",
    postToolHookCmd: "npm run lint",
  },
};

function getProfile(providerKey: string): ProviderProfile {
  return PROVIDER_PROFILES[providerKey] ?? PROVIDER_PROFILES["manus"];
}

// ── File generators ───────────────────────────────────────────────────────────

function genMemoryFile(input: ScaffoldInput, p: ProviderProfile): string {
  // Use architect-provided content if available, otherwise generate a solid default
  const existing = p.memoryFile === "CLAUDE.md" ? input.claudeMdContent : input.agentsMdContent;
  if (existing && existing.trim().length > 100) return existing;

  const stackLines = Object.entries(input.stack)
    .map(([k, v]) => `- **${k}**: ${v}`)
    .join("\n");
  const featureLines = input.features.map((f) => `- ${f}`).join("\n");
  const packageLines = input.packages.map((pkg) => `- \`${pkg}\``).join("\n");

  return `# ${input.projectName}

> AI-native project scaffold generated by [Sandwich Agentic Forge](https://github.com/sandwich-forge).
> LLM provider: **${p.displayName}**

---

## Project Overview

${input.projectName} is a production-ready application scaffolded with full agentic support.

---

## Tech Stack

${stackLines || "- See package.json for full dependency list"}

---

## Features

${featureLines || "- See project README for feature list"}

---

## Key Packages

${packageLines || "- See package.json"}

---

## Project Conventions & Style Guide

1. **TypeScript everywhere** — no plain JS files in src/
2. **Conventional commits** — \`feat:\`, \`fix:\`, \`chore:\`, \`docs:\`, \`test:\`
3. **Never commit directly to main** — always branch from \`develop\`, open a PR
4. **ESLint + Prettier** — run \`npm run lint\` before every commit
5. **Prefer server components** — keep client bundles small
6. **src/components** — UI components only; no business logic
7. **src/services** — business logic; no UI imports
8. **src/utils** — pure utility functions; no side effects
9. **src/types** — shared TypeScript types; no runtime code

---

## Testing Requirements

- Write tests **before** implementation (TDD preferred)
- Unit tests in \`src/tests/unit/\`
- Integration tests in \`src/tests/integration/\`
- E2E tests in \`src/tests/e2e/\`
- Minimum 80% coverage on services and utils
- Run \`npm test\` before every PR

---

## Git Workflow & Branch Strategy

\`\`\`
main        ← production releases only (protected)
develop     ← integration branch (default PR target)
feature/*   ← new features
fix/*       ← bug fixes
chore/*     ← tooling, deps, config
\`\`\`

---

## Security & Compliance Rules

- No secrets in code or logs — use environment variables
- Validate all user inputs at the API boundary
- Use parameterized queries — never string-concatenate SQL
- Enable row-level security on all database tables
- Rotate secrets regularly; never reuse across environments

---

## File Naming & Folder Conventions

- Components: \`PascalCase.tsx\`
- Services/utils: \`camelCase.ts\`
- Tests: \`*.test.ts\` or \`*.spec.ts\` co-located with source
- Constants: \`SCREAMING_SNAKE_CASE\`

---

## Review Checklist Before Commits

- [ ] Tests pass (\`npm test\`)
- [ ] Lint passes (\`npm run lint\`)
- [ ] No \`console.log\` left in production code
- [ ] No hardcoded secrets or API keys
- [ ] PR description explains the *why*, not just the *what*
- [ ] Breaking changes documented in CHANGELOG.md

---

## Context Management

- 0–60% context: work normally
- 50–70%: monitor usage, summarise long threads
- 70–80%: run compact / summarise
- 80%+: clear mandatory — start a new session

---

*Generated by Sandwich Agentic Forge · ${new Date().toISOString().split("T")[0]}*
`;
}

function genSettingsJson(input: ScaffoldInput, p: ProviderProfile): string {
  const settings: Record<string, unknown> = {
    permissions: {
      allow: [
        "Bash(npm run *)",
        "Bash(git *)",
        "Bash(npx *)",
        "Read(**)",
        "Write(src/**)",
        "Write(tests/**)",
      ],
      deny: [
        "Bash(rm -rf /)",
        "Bash(curl * | bash)",
        "Bash(wget * | sh)",
      ],
    },
    hooks: {
      PreToolUse: [
        {
          matcher: "Bash",
          hooks: [{ type: "command", command: p.preToolHookCmd }],
        },
      ],
      PostToolUse: [
        {
          matcher: "Write",
          hooks: [{ type: "command", command: p.postToolHookCmd }],
        },
      ],
    },
    env: {
      [p.thinkingTokensEnv]: "10000",
      [p.compactEnv]: "50",
    },
  };

  // Add MCP servers if provider supports it natively
  if (p.mcpNative && input.mcpServers.length > 0) {
    const mcpConfig: Record<string, unknown> = {};
    for (const srv of input.mcpServers) {
      mcpConfig[srv] = getMcpServerEntry(srv);
    }
    settings.mcpServers = mcpConfig;
  }

  return JSON.stringify(settings, null, 2);
}

function genSettingsLocalJson(p: ProviderProfile): string {
  return JSON.stringify(
    {
      _comment: `Local overrides for ${p.displayName}. This file is gitignored — do not commit.`,
      env: {
        [p.thinkingTokensEnv]: "20000",
      },
    },
    null,
    2
  );
}

function getMcpServerEntry(serverName: string): Record<string, unknown> {
  const entries: Record<string, Record<string, unknown>> = {
    github: {
      type: "stdio",
      command: "npx",
      args: ["-y", "@anthropic/mcp-github"],
      env: { GITHUB_TOKEN: "${GITHUB_TOKEN}" },
    },
    postgres: {
      type: "stdio",
      command: "npx",
      args: ["-y", "@anthropic/mcp-postgres"],
      env: { DATABASE_URL: "${DATABASE_URL}" },
    },
    slack: {
      type: "stdio",
      command: "npx",
      args: ["-y", "@anthropic/mcp-slack"],
      env: { SLACK_BOT_TOKEN: "${SLACK_BOT_TOKEN}" },
    },
    filesystem: {
      type: "stdio",
      command: "npx",
      args: ["-y", "@anthropic/mcp-filesystem", "./src"],
    },
    playwright: {
      type: "stdio",
      command: "npx",
      args: ["-y", "@anthropic/mcp-playwright"],
    },
    jira: {
      type: "stdio",
      command: "npx",
      args: ["-y", "@anthropic/mcp-jira"],
      env: { JIRA_API_TOKEN: "${JIRA_API_TOKEN}", JIRA_BASE_URL: "${JIRA_BASE_URL}" },
    },
  };
  return entries[serverName] ?? { type: "stdio", command: "npx", args: ["-y", `@mcp/${serverName}`] };
}

function genMcpJson(input: ScaffoldInput): string {
  const mcpServers: Record<string, unknown> = {};
  for (const srv of input.mcpServers) {
    mcpServers[srv] = getMcpServerEntry(srv);
  }
  // Always include github if not already present
  if (!mcpServers.github) {
    mcpServers.github = getMcpServerEntry("github");
  }
  return JSON.stringify({ mcpServers }, null, 2);
}

function genCommand(name: string, projectName: string, p: ProviderProfile): string {
  const commands: Record<string, string> = {
    "review.md": `# /review — Code Review

Run a thorough code review on the current changes.

## Instructions

1. Check for security vulnerabilities (SQL injection, XSS, CSRF, secrets in code)
2. Verify TypeScript types are correct and complete
3. Confirm tests cover the changed code paths
4. Check for performance issues (N+1 queries, missing indexes, large bundle imports)
5. Verify error handling is present and meaningful
6. Check naming conventions match the project style guide in ${p.memoryFile}
7. Confirm no \`console.log\` or debug code remains

## Output Format

Provide a structured review with:
- **Summary**: one-sentence verdict
- **Critical**: must-fix before merge
- **Suggestions**: nice-to-have improvements
- **Approved**: yes/no
`,
    "deploy.md": `# /deploy — Deployment Checklist

Walk through the deployment checklist for ${projectName}.

## Pre-deploy

1. All tests pass (\`npm test\`)
2. Lint clean (\`npm run lint\`)
3. Environment variables documented in .env.example
4. Database migrations are backward-compatible
5. Feature flags set correctly for production

## Deploy Steps

1. Merge PR to \`main\`
2. CI/CD pipeline triggers automatically
3. Monitor error rates for 15 minutes post-deploy
4. Verify key user flows in production

## Rollback

If error rate spikes: revert the merge commit and redeploy previous tag.
`,
    "test-all.md": `# /test-all — Run Full Test Suite

Execute the complete test suite and report results.

## Steps

1. Run unit tests: \`npm run test:unit\`
2. Run integration tests: \`npm run test:integration\`
3. Run E2E tests: \`npm run test:e2e\`
4. Generate coverage report: \`npm run test:coverage\`

## Pass Criteria

- All tests green
- Coverage ≥ 80% on services and utils
- No new snapshot failures
`,
    "bootstrap.md": `# /bootstrap — Project Setup

Set up the development environment from scratch.

## Steps

1. \`npm install\`
2. Copy \`.env.example\` to \`.env\` and fill in values
3. Run database migrations: \`npm run db:migrate\`
4. Seed development data: \`npm run db:seed\`
5. Start dev server: \`npm run dev\`

## Verify

- App loads at http://localhost:3000
- Database connection healthy
- All environment variables resolved
`,
  };
  return commands[name] ?? `# /${name.replace(".md", "")}\n\nCustom command for ${projectName}.\n`;
}

function genAgentYaml(role: string, projectName: string, p: ProviderProfile): string {
  const roles: Record<string, { description: string; responsibilities: string[]; tools: string[] }> = {
    "code-reviewer": {
      description: "Reviews code for quality, security, and style compliance",
      responsibilities: [
        "Check TypeScript types and interfaces",
        "Identify security vulnerabilities",
        "Verify test coverage",
        "Enforce naming conventions from " + p.memoryFile,
      ],
      tools: ["Read", "Bash(npm run lint)", "Bash(npm test)"],
    },
    "test-writer": {
      description: "Writes comprehensive unit and integration tests",
      responsibilities: [
        "Write unit tests for all service functions",
        "Write integration tests for API endpoints",
        "Maintain ≥80% coverage on business logic",
        "Use project testing patterns from " + p.memoryFile,
      ],
      tools: ["Read", "Write(src/tests/**)", "Bash(npm test)"],
    },
    "security-auditor": {
      description: "Audits code and config for security issues",
      responsibilities: [
        "Scan for hardcoded secrets",
        "Check SQL injection vectors",
        "Verify input validation at API boundaries",
        "Review dependency vulnerabilities",
      ],
      tools: ["Read", "Bash(npm audit)", "Bash(grep -r *)"],
    },
    "devops-sre": {
      description: "Manages deployment, CI/CD, and infrastructure",
      responsibilities: [
        "Maintain CI/CD pipeline configuration",
        "Monitor error rates post-deploy",
        "Manage environment variables and secrets",
        "Write deployment runbooks",
      ],
      tools: ["Read", "Write(.github/**)", "Bash(git *)"],
    },
  };

  const def = roles[role] ?? {
    description: `${role} agent for ${projectName}`,
    responsibilities: ["See " + p.memoryFile + " for details"],
    tools: ["Read", "Write(src/**)"],
  };

  return `# ${role} Agent
# Generated by Sandwich Agentic Forge for ${projectName}
# Provider: ${p.displayName}

name: ${role}
description: "${def.description}"
provider: ${p.displayName}

responsibilities:
${def.responsibilities.map((r) => `  - ${r}`).join("\n")}

allowed_tools:
${def.tools.map((t) => `  - "${t}"`).join("\n")}

memory_file: ${p.memoryFile}
config_dir: ${p.configDir}/

# Peer review: this agent's output should be reviewed by code-reviewer
peer_review: ${role !== "code-reviewer" ? "code-reviewer" : "security-auditor"}
`;
}

function genSkillMd(skillName: string, projectName: string, p: ProviderProfile): string {
  return `# ${skillName} Skill

Auto-activated skill for ${projectName}.
Provider: ${p.displayName}

## Purpose

${skillName.replace(/-/g, " ")} capability for the ${projectName} project.

## When to Activate

This skill activates automatically when the task matches: **${skillName}**

## Instructions

1. Read \`${p.memoryFile}\` for project conventions before starting
2. Follow the testing requirements in \`${p.memoryFile}\`
3. Use tools listed in the agent YAML under \`agents/${skillName}.yml\`

## References

- \`${p.configDir}/${p.settingsFile}\` — permissions and hooks
- \`${p.configDir}/${p.commandsDir}/review.md\` — review checklist
- \`agents/${skillName}.yml\` — agent definition

## Assets

Place skill-specific templates in \`skills/${skillName}/assets/\`
`;
}

function genDocStub(docName: string, projectName: string, stack: Record<string, string>): string {
  const docs: Record<string, string> = {
    "architecture.md": `# ${projectName} — Codebase Orientation Map

<!-- Generated by Sandwich Agentic Forge — Codebase Onboarding Engineer pattern -->
<!-- Update this file as the codebase evolves. Facts only — no inference. -->

## 1-Line Summary

${projectName} is a ${stack["framework"] || "web"} application using ${Object.values(stack).filter(Boolean).slice(0, 4).join(", ")}.

## 5-Minute Explanation

**Primary tasks in code**: *update this with your project's primary responsibilities*

**Primary inputs**: HTTP requests from browser clients, tRPC procedure calls, OAuth callbacks, file uploads

**Primary outputs**: JSON API responses, rendered React components, database writes, S3 file storage, owner notifications

**Key files**:
| File | Responsibility |
|------|----------------|
| \`server/_core/index.ts\` | Server startup, middleware registration, port binding |
| \`server/routers.ts\` | tRPC router — all API procedures defined here |
| \`drizzle/schema.ts\` | Database schema — source of truth for all tables |
| \`client/src/App.tsx\` | React router — all page routes registered here |
| \`client/src/lib/trpc.ts\` | tRPC client binding — connects React to the server |

**Main code paths**:
1. Browser request → \`server/_core/index.ts\` (Express) → \`/api/trpc\` → \`server/routers.ts\` (procedure) → \`server/db.ts\` (query) → database
2. React component → \`trpc.*.useQuery()\` → \`client/src/lib/trpc.ts\` → HTTP POST \`/api/trpc\` → server procedure
3. OAuth login → \`/api/oauth/callback\` → \`server/_core/oauth.ts\` → session cookie → \`ctx.user\` in all procedures

## Deep Dive

**Type**: Full-stack web application (React SPA + Express API)

**Primary runtime**: Node.js ${stack["runtime"] ? "(" + stack["runtime"] + ")" : ""}

**Entry points**:
| Path | Why it matters |
|------|----------------|
| \`server/_core/index.ts\` | Process entry point — starts Express, registers middleware, serves Vite in dev |
| \`client/src/main.tsx\` | React entry point — mounts root component, wraps in providers |
| \`drizzle/schema.ts\` | Schema entry point — all table definitions, enums, and relations |

## Top-Level Structure

| Path | Purpose | Notes |
|------|---------|-------|
| \`server/\` | Express API + tRPC procedures | Touch \`routers.ts\` and \`db.ts\` for features |
| \`server/_core/\` | Framework plumbing | OAuth, context, LLM, storage — avoid editing |
| \`client/src/pages/\` | Page-level React components | One file per route |
| \`client/src/components/\` | Reusable UI components | shadcn/ui + custom |
| \`drizzle/\` | DB schema + migrations | Edit schema, run \`pnpm drizzle-kit generate\` |
| \`shared/\` | Types and constants shared between client and server | |

## Key Boundaries

**Presentation**: \`client/src/pages/\`, \`client/src/components/\`

**Application/Domain**: \`server/routers.ts\`, \`server/db.ts\`

**Persistence/External I/O**: \`drizzle/schema.ts\`, \`server/storage.ts\`, \`server/_core/llm.ts\`

**Cross-cutting concerns**: \`server/_core/context.ts\` (auth), \`server/_core/env.ts\` (config), \`server/_core/notification.ts\` (alerts)

## Detailed Code Flows

### Authenticated API Call
1. React component calls \`trpc.feature.action.useMutation()\`
2. tRPC client in \`client/src/lib/trpc.ts\` sends POST to \`/api/trpc/feature.action\`
3. Express routes to tRPC handler in \`server/_core/index.ts\`
4. \`server/_core/context.ts\` reads session cookie, resolves \`ctx.user\`
5. \`protectedProcedure\` in \`server/routers.ts\` validates auth, runs handler
6. Handler calls query helper in \`server/db.ts\`, returns typed result

### Database Schema Change
1. Edit table in \`drizzle/schema.ts\`
2. Run \`pnpm drizzle-kit generate\` to produce migration SQL
3. Read the generated \`.sql\` file and apply via \`webdev_execute_sql\` or \`pnpm drizzle-kit push\`
4. Update query helpers in \`server/db.ts\`
5. Add/update tRPC procedure in \`server/routers.ts\`

## ADRs (Architecture Decision Records)

*Add ADRs here as architectural decisions are made. Format:*

\`\`\`
ADR-001: [Title]
Status: Proposed | Accepted | Deprecated
Context: [What problem are we solving?]
Decision: [What did we choose?]
Consequences: [What becomes easier? What becomes harder?]
\`\`\`

## Files Inspected at Generation Time

\`server/_core/index.ts\`, \`server/routers.ts\`, \`drizzle/schema.ts\`, \`client/src/App.tsx\`, \`client/src/lib/trpc.ts\`, \`client/src/main.tsx\`, \`server/db.ts\`, \`server/storage.ts\`
`,
    "api-reference.md": `# ${projectName} — API Reference

## Authentication

All protected endpoints require a valid session cookie or Bearer token.

## Endpoints

*Auto-generate this from your OpenAPI spec or tRPC router types.*

## Error Codes

| Code | Meaning |
|------|---------|
| 400  | Bad request — invalid input |
| 401  | Unauthorized — missing or invalid auth |
| 403  | Forbidden — insufficient permissions |
| 404  | Not found |
| 500  | Internal server error |
`,
    "onboarding.md": `# ${projectName} — Developer Onboarding

## Prerequisites

- Node.js 18+
- npm 9+
- Git

## Setup

\`\`\`bash
git clone <repo-url>
cd ${projectName.toLowerCase().replace(/\s+/g, "-")}
npm install
cp .env.example .env
# Fill in .env values
npm run db:migrate
npm run dev
\`\`\`

## First Steps

1. Read \`AGENTS.md\` (or \`CLAUDE.md\`) for project conventions
2. Run the test suite: \`npm test\`
3. Pick up a \`good-first-issue\` ticket
4. Branch from \`develop\`, open a PR when ready

## Getting Help

- Check \`docs/architecture.md\` for system overview
- Check \`docs/api-reference.md\` for endpoint docs
- Ask in the team Slack channel
`,
  };
  return docs[docName] ?? `# ${docName}\n\n*Documentation for ${projectName}.*\n`;
}

function genScript(scriptName: string, projectName: string): string {
  const scripts: Record<string, string> = {
    "setup.sh": `#!/usr/bin/env bash
# setup.sh — ${projectName} development environment setup
set -euo pipefail

echo "🥪 Setting up ${projectName}..."

# Install dependencies
npm install

# Copy env template if .env doesn't exist
if [ ! -f .env ]; then
  cp .env.example .env
  echo "✅ Created .env from .env.example — fill in your values"
fi

# Run migrations
npm run db:migrate 2>/dev/null || echo "⚠️  No db:migrate script found — skipping"

echo "✅ Setup complete. Run: npm run dev"
`,
    "deploy.sh": `#!/usr/bin/env bash
# deploy.sh — ${projectName} deployment script
set -euo pipefail

echo "🚀 Deploying ${projectName}..."

# Run tests
npm test

# Build
npm run build

# Run migrations
npm run db:migrate 2>/dev/null || true

echo "✅ Deploy complete"
`,
    "seed.db.sh": `#!/usr/bin/env bash
# seed.db.sh — Seed development database for ${projectName}
set -euo pipefail

echo "🌱 Seeding database..."
npm run db:seed 2>/dev/null || echo "⚠️  No db:seed script found — add one to package.json"
echo "✅ Database seeded"
`,
  };
  return scripts[scriptName] ?? `#!/usr/bin/env bash\n# ${scriptName} for ${projectName}\necho "TODO: implement ${scriptName}"\n`;
}

// ── Main generator ────────────────────────────────────────────────────────────

export function generateAgentScaffold(input: ScaffoldInput): FileEntry[] {
  const p = getProfile(input.providerKey);
  const files: FileEntry[] = [];

  // 1. Primary memory file (CLAUDE.md / AGENTS.md / GEMINI.md etc.)
  files.push({ path: p.memoryFile, content: genMemoryFile(input, p) });

  // 2. Config directory — settings.json
  files.push({
    path: `${p.configDir}/${p.settingsFile}`,
    content: genSettingsJson(input, p),
  });

  // 3. Config directory — settings.local.json (gitignored template)
  files.push({
    path: `${p.configDir}/${p.settingsLocalFile}`,
    content: genSettingsLocalJson(p),
  });

  // 4. Slash commands / prompts
  for (const cmd of ["review.md", "deploy.md", "test-all.md", "bootstrap.md"]) {
    files.push({
      path: `${p.configDir}/${p.commandsDir}/${cmd}`,
      content: genCommand(cmd, input.projectName, p),
    });
  }

  // 5. Agent definition YAMLs
  // Always generate the 4 core specialist agents regardless of wizard agent config
  // (wizard agents are orchestration roles; these are the developer-facing skill agents)
  const coreAgents = ["code-reviewer", "test-writer", "security-auditor", "devops-sre"];

  // Also generate YAMLs for any wizard-configured agents that aren't already in the core list
  const wizardAgents = Object.entries(input.agents)
    .filter(([, enabled]) => enabled)
    .map(([name]) => name)
    .filter((name) => !coreAgents.includes(name));

  const agentList = [...coreAgents, ...wizardAgents];

  for (const agent of agentList) {
    files.push({
      path: `agents/${agent}.yml`,
      content: genAgentYaml(agent, input.projectName, p),
    });
  }

  // 6. Skills — SKILL.md stubs
  const skills = ["code-review", "text-writer", "security-audit", "refactor"];
  for (const skill of skills) {
    files.push({
      path: `skills/${skill}/SKILL.md`,
      content: genSkillMd(skill, input.projectName, p),
    });
    // .gitkeep for scripts/, references/, assets/ subdirs
    for (const sub of ["scripts", "references", "assets"]) {
      files.push({ path: `skills/${skill}/${sub}/.gitkeep`, content: "" });
    }
  }

  // 7. .mcp.json (top-level, always generated)
  if (input.mcpServers.length > 0 || true) {
    files.push({ path: ".mcp.json", content: genMcpJson(input) });
  }

  // 8. Arc directory structure stubs
  for (const dir of ["components/auth", "components/dashboard", "components/search", "services", "utils", "types", "tests/unit", "tests/integration", "tests/e2e"]) {
    files.push({ path: `arc/${dir}/.gitkeep`, content: "" });
  }

  // 9. Docs
  for (const doc of ["architecture.md", "api-reference.md", "onboarding.md"]) {
    files.push({ path: `docs/${doc}`, content: genDocStub(doc, input.projectName, input.stack) });
  }

  // 10. Scripts
  for (const script of ["setup.sh", "deploy.sh", "seed.db.sh"]) {
    files.push({ path: `scripts/${script}`, content: genScript(script, input.projectName) });
  }

  // 11. .gitignore — include agent scaffold entries so local override files are never committed
  const gitignoreEntries = [
    `# Agent scaffold — local override files (never commit these)`,
    `${p.configDir}/${p.settingsLocalFile}`,
    `*.local.json`,
    `# Environment variables`,
    `.env`,
    `.env.local`,
    `.env.*.local`,
    `# OS and editor`,
    `.DS_Store`,
    `Thumbs.db`,
    `.vscode/settings.json`,
    `# Build output`,
    `dist/`,
    `build/`,
    `.next/`,
    `node_modules/`,
  ].join("\n");

  // Generate a .gitignore if one isn't already in the file list; otherwise append scaffold entries
  files.push({
    path: ".gitignore",
    content: gitignoreEntries + "\n",
  });

  // 12. plugins/manifest.json stub
  files.push({
    path: "plugins/manifest.json",
    content: JSON.stringify(
      {
        name: input.projectName,
        version: "1.0.0",
        description: `Plugins for ${input.projectName}`,
        plugins: [],
      },
      null,
      2
    ),
  });

  return files;
}

// ── .env.example generator ────────────────────────────────────────────────────
export interface EnvExampleInput {
  projectName: string;
  providerKey: string;
  providerName: string;
  /** envVars from backend agent output — format: "ENV_VAR_NAME=description" */
  backendEnvVars?: string[];
  /** MCP servers from build config */
  mcpServers?: string[];
  /** Stack from build config */
  stack?: Record<string, string>;
}

/**
 * Generates a well-commented .env.example file from:
 *  1. Backend agent envVars output
 *  2. Known scaffold env vars (GitHub, database, auth)
 *  3. Provider-specific LLM env vars
 *  4. MCP server env vars
 */
export function generateEnvExample(input: EnvExampleInput): string {
  const lines: string[] = [];

  const section = (title: string) => {
    lines.push("");
    lines.push(`# ${"─".repeat(60)}`);
    lines.push(`# ${title}`);
    lines.push(`# ${"─".repeat(60)}`);
  };

  lines.push(`# .env.example — ${input.projectName}`);
  lines.push(`# Generated by Sandwich Agentic Forge`);
  lines.push(`# Copy this file to .env and fill in the values.`);
  lines.push(`# NEVER commit .env to version control.`);

  // ── App ──────────────────────────────────────────────────────────────────────
  section("App");
  lines.push(`NODE_ENV=development`);
  lines.push(`PORT=3000`);
  lines.push(`APP_URL=http://localhost:3000`);

  // ── Database ─────────────────────────────────────────────────────────────────
  const dbStack = input.stack?.db ?? input.stack?.database ?? "";
  const dbLabel = dbStack ? `${dbStack} connection string` : "Database connection string";
  section("Database");
  lines.push(`DATABASE_URL=           # ${dbLabel}`);
  if (dbStack.toLowerCase().includes("redis")) {
    lines.push(`REDIS_URL=              # Redis connection string`);
  }

  // ── Auth ─────────────────────────────────────────────────────────────────────
  section("Auth");
  lines.push(`JWT_SECRET=             # Secret used to sign session tokens — use a long random string`);
  lines.push(`SESSION_SECRET=         # Express session secret`);
  const authStack = input.stack?.auth ?? "";
  if (authStack.toLowerCase().includes("oauth") || authStack.toLowerCase().includes("github")) {
    lines.push(`GITHUB_CLIENT_ID=       # GitHub OAuth app client ID`);
    lines.push(`GITHUB_CLIENT_SECRET=   # GitHub OAuth app client secret`);
  }
  if (authStack.toLowerCase().includes("google")) {
    lines.push(`GOOGLE_CLIENT_ID=       # Google OAuth client ID`);
    lines.push(`GOOGLE_CLIENT_SECRET=   # Google OAuth client secret`);
  }

  // ── LLM Provider ─────────────────────────────────────────────────────────────
  section(`LLM Provider — ${input.providerName}`);
  const providerEnvMap: Record<string, Array<[string, string]>> = {
    anthropic: [
      ["ANTHROPIC_API_KEY=", "Your Anthropic API key from console.anthropic.com"],
      ["MAX_THINKING_TOKENS=10000", "Token budget for extended thinking (optional)"],
      ["CLAUDE_AUTOCOMPACT_PCT_OVERRIDE=50", "Context compaction threshold (optional)"],
    ],
    openai: [
      ["OPENAI_API_KEY=", "Your OpenAI API key from platform.openai.com"],
      ["OPENAI_MODEL=gpt-4o", "Model to use (gpt-4o, gpt-4-turbo, etc.)"],
      ["OPENAI_ORG_ID=", "Your OpenAI organisation ID (optional)"],
    ],
    gemini: [
      ["GOOGLE_AI_API_KEY=", "Your Google AI Studio API key"],
      ["GEMINI_MODEL=gemini-2.5-flash", "Gemini model to use"],
    ],
    cursor: [
      ["CURSOR_API_KEY=", "Cursor API key (if using Cursor background agents)"],
    ],
    ollama: [
      ["OLLAMA_BASE_URL=http://localhost:11434", "Ollama server base URL"],
      ["OLLAMA_MODEL=llama3.2", "Model to use"],
    ],
  };
  const providerVars = providerEnvMap[input.providerKey] ?? [
    ["LLM_API_KEY=", `API key for ${input.providerName}`],
    ["LLM_BASE_URL=", `Base URL for ${input.providerName} API`],
  ];
  for (const [key, desc] of providerVars) {
    lines.push(`${key.padEnd(40)}# ${desc}`);
  }

  // ── GitHub ───────────────────────────────────────────────────────────────────
  section("GitHub");
  lines.push(`GITHUB_TOKEN=           # Personal Access Token with repo scope (for Sandwich repo push)`);

  // ── MCP Servers ──────────────────────────────────────────────────────────────
  if (input.mcpServers && input.mcpServers.length > 0) {
    section("MCP Servers");
    const mcpEnvMap: Record<string, Array<[string, string]>> = {
      github: [["GITHUB_TOKEN=", "Already defined above — reused by MCP GitHub server"]],
      postgres: [["DATABASE_URL=", "Already defined above — reused by MCP Postgres server"]],
      slack: [
        ["SLACK_BOT_TOKEN=", "Slack bot token (xoxb-...)"],
        ["SLACK_TEAM_ID=", "Slack workspace team ID"],
      ],
      jira: [
        ["JIRA_URL=", "Your Jira instance URL"],
        ["JIRA_API_TOKEN=", "Jira API token"],
        ["JIRA_EMAIL=", "Email associated with the Jira API token"],
      ],
      playwright: [],
      filesystem: [],
    };
    const seen = new Set<string>();
    for (const server of input.mcpServers) {
      const serverVars = mcpEnvMap[server.toLowerCase()];
      if (serverVars && serverVars.length > 0) {
        lines.push(`# MCP: ${server}`);
        for (const [key, desc] of serverVars) {
          const varName = key.split("=")[0];
          if (!seen.has(varName)) {
            seen.add(varName);
            lines.push(`${key.padEnd(40)}# ${desc}`);
          }
        }
      }
    }
  }

  // ── Backend Agent envVars ─────────────────────────────────────────────────────
  if (input.backendEnvVars && input.backendEnvVars.length > 0) {
    section("Project-specific (from build)");
    for (const entry of input.backendEnvVars) {
      // Format: "ENV_VAR_NAME=description" or "ENV_VAR_NAME"
      const eqIdx = entry.indexOf("=");
      if (eqIdx === -1) {
        lines.push(`${entry}=`);
      } else {
        const varName = entry.slice(0, eqIdx).trim();
        const desc = entry.slice(eqIdx + 1).trim();
        // Skip vars already covered above
        const alreadyCovered = ["DATABASE_URL", "REDIS_URL", "JWT_SECRET", "SESSION_SECRET",
          "GITHUB_TOKEN", "ANTHROPIC_API_KEY", "OPENAI_API_KEY", "GOOGLE_AI_API_KEY",
          "OLLAMA_BASE_URL", "NODE_ENV", "PORT"].includes(varName);
        if (!alreadyCovered) {
          lines.push(`${(varName + "=").padEnd(40)}# ${desc}`);
        }
      }
    }
  }

  lines.push("");
  return lines.join("\n");
}
