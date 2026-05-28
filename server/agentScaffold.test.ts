import { describe, it, expect } from "vitest";
import { generateEnvExample, generateAgentScaffold } from "./agentScaffold";

describe("generateEnvExample", () => {
  it("includes standard sections for anthropic provider", () => {
    const result = generateEnvExample({
      projectName: "my-app",
      providerKey: "anthropic",
      providerName: "Claude (Anthropic)",
      backendEnvVars: [],
      mcpServers: [],
      stack: { db: "postgres" },
    });
    expect(result).toContain("ANTHROPIC_API_KEY=");
    expect(result).toContain("DATABASE_URL=");
    expect(result).toContain("JWT_SECRET=");
    expect(result).toContain("GITHUB_TOKEN=");
    expect(result).toContain("NODE_ENV=development");
    // .env.example should NOT itself contain .env exclusion rules
    expect(result).not.toContain(".env.local");
  });

  it("uses openai vars for openai provider", () => {
    const result = generateEnvExample({
      projectName: "my-app",
      providerKey: "openai",
      providerName: "OpenAI",
      backendEnvVars: [],
      mcpServers: [],
      stack: {},
    });
    expect(result).toContain("OPENAI_API_KEY=");
    expect(result).not.toContain("ANTHROPIC_API_KEY=");
  });

  it("includes backend envVars in project-specific section", () => {
    const result = generateEnvExample({
      projectName: "my-app",
      providerKey: "openai",
      providerName: "OpenAI",
      backendEnvVars: ["STRIPE_SECRET_KEY=Stripe secret key for payments", "SENDGRID_API_KEY=Email service key"],
      mcpServers: [],
      stack: {},
    });
    expect(result).toContain("STRIPE_SECRET_KEY=");
    expect(result).toContain("SENDGRID_API_KEY=");
  });

  it("deduplicates vars already covered in standard sections", () => {
    const result = generateEnvExample({
      projectName: "my-app",
      providerKey: "openai",
      providerName: "OpenAI",
      backendEnvVars: ["DATABASE_URL=Postgres connection string", "JWT_SECRET=Token signing secret"],
      mcpServers: [],
      stack: {},
    });
    // DATABASE_URL and JWT_SECRET appear in standard sections — should not be duplicated
    const databaseUrlCount = (result.match(/^DATABASE_URL=/gm) ?? []).length;
    expect(databaseUrlCount).toBe(1);
  });

  it("includes MCP server env vars for known servers", () => {
    const result = generateEnvExample({
      projectName: "my-app",
      providerKey: "anthropic",
      providerName: "Claude (Anthropic)",
      backendEnvVars: [],
      mcpServers: ["slack", "jira"],
      stack: {},
    });
    expect(result).toContain("SLACK_BOT_TOKEN=");
    expect(result).toContain("JIRA_URL=");
  });
});

describe("generateAgentScaffold .gitignore", () => {
  it("always includes .env in the generated .gitignore", () => {
    const files = generateAgentScaffold({
      projectName: "test",
      providerKey: "anthropic",
      providerName: "Claude",
      stack: {},
      features: [],
      packages: [],
      mcpServers: [],
      agents: {},
    });
    const gitignore = files.find((f) => f.path === ".gitignore");
    expect(gitignore).toBeDefined();
    expect(gitignore!.content).toContain(".env");
    expect(gitignore!.content).toContain(".env.local");
    // .env.example should NOT be in .gitignore
    expect(gitignore!.content).not.toContain(".env.example");
  });

  it("always generates the 4 core agent YAMLs", () => {
    const files = generateAgentScaffold({
      projectName: "test",
      providerKey: "openai",
      providerName: "OpenAI",
      stack: {},
      features: [],
      packages: [],
      mcpServers: [],
      agents: {},
    });
    const agentPaths = files.filter((f) => f.path.startsWith("agents/")).map((f) => f.path);
    expect(agentPaths).toContain("agents/code-reviewer.yml");
    expect(agentPaths).toContain("agents/test-writer.yml");
    expect(agentPaths).toContain("agents/security-auditor.yml");
    expect(agentPaths).toContain("agents/devops-sre.yml");
  });

  it("uses correct provider-specific paths for anthropic", () => {
    const files = generateAgentScaffold({
      projectName: "test",
      providerKey: "anthropic",
      providerName: "Claude",
      stack: {},
      features: [],
      packages: [],
      mcpServers: [],
      agents: {},
    });
    const paths = files.map((f) => f.path);
    expect(paths).toContain("CLAUDE.md");
    expect(paths.some((p) => p.startsWith(".claude/"))).toBe(true);
  });

  it("uses correct provider-specific paths for openai", () => {
    const files = generateAgentScaffold({
      projectName: "test",
      providerKey: "openai",
      providerName: "OpenAI",
      stack: {},
      features: [],
      packages: [],
      mcpServers: [],
      agents: {},
    });
    const paths = files.map((f) => f.path);
    expect(paths).toContain("AGENTS.md");
    expect(paths.some((p) => p.startsWith(".openai/"))).toBe(true);
  });
});
