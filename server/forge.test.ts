import { describe, expect, it, vi, beforeEach } from "vitest";

// All vi.mock calls must be at the top level with no external variable references
vi.mock("./_core/llm", () => ({
  invokeLLM: vi.fn().mockResolvedValue({
    choices: [
      {
        message: {
          content: JSON.stringify({
            fileTree: ["src/index.ts", "src/app.ts", "package.json"],
            stackSummary: { frontend: "React", backend: "Node.js", database: "PostgreSQL" },
            featuresSummary: ["auth", "i18n"],
            architectureNotes: "Clean layered architecture.",
            estimatedComplexity: "medium",
          }),
        },
      },
    ],
  }),
}));

vi.mock("./_core/notification", () => ({
  notifyOwner: vi.fn().mockResolvedValue(true),
}));

vi.mock("./db", () => ({
  getDb: vi.fn().mockResolvedValue({
    insert: vi.fn().mockReturnValue({
      values: vi.fn().mockResolvedValue([{ insertId: 42 }]),
    }),
    select: vi.fn().mockReturnValue({
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          limit: vi.fn().mockResolvedValue([
            {
              id: 42,
              projectName: "test-project",
              mode: "fresh",
              status: "human-gate",
              createdAt: new Date(),
              completedAt: new Date(),
              stackSummary: { frontend: "React" },
              featuresSummary: ["auth"],
              securityReport: null,
              estimatedCostCents: 500,
              config: "{}",
              outputFileTree: ["src/index.ts"],
              outputGeneratedFiles: {},
              crewSummary: {},
              hitlApproved: false,
              hitlApprovedAt: null,
              hitlApprovedBy: null,
              userId: 1,
              errorMessage: null,
            },
          ]),
          // Both approveHITL (.where().orderBy()) and history (.where().orderBy().limit()) use this path
          orderBy: vi.fn().mockImplementation(() => {
            const result = Promise.resolve([]);
            (result as Promise<unknown[]> & { limit: unknown }).limit = vi.fn().mockResolvedValue([]);
            return result;
          })
        }),
        orderBy: vi.fn().mockReturnValue({
          limit: vi.fn().mockResolvedValue([
            {
              id: 1,
              projectName: "test",
              mode: "fresh",
              status: "done",
              createdAt: new Date(),
              completedAt: new Date(),
              stackSummary: {},
              featuresSummary: [],
              securityReport: null,
              estimatedCostCents: 0,
            },
          ]),
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([]),
          }),
        }),
      }),
    }),
    update: vi.fn().mockReturnValue({
      set: vi.fn().mockReturnValue({
        where: vi.fn().mockResolvedValue(undefined),
      }),
    }),
  }),
  upsertUser: vi.fn(),
  getUserByOpenId: vi.fn(),
}));

// Import after mocks are set up
import { appRouter, hasNonEmptyArtifacts } from "./routers";
import type { TrpcContext } from "./_core/context";

function createAuthContext(): TrpcContext {
  return {
    user: {
      id: 1,
      openId: "test-user-open-id",
      email: "test@example.com",
      name: "Test User",
      loginMethod: "manus",
      role: "user" as const,
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    },
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: {
      clearCookie: vi.fn(),
    } as unknown as TrpcContext["res"],
  };
}

const VALID_WIZARD_CONFIG = {
  projectName: "test-project",
  mode: "fresh" as const,
  stack: {
    language: "typescript",
    frontend: "react",
    backend: "express",
    database: "postgres",
  },
  features: ["auth", "i18n"],
  packages: [],
  mcpServers: [],
  scanPolicy: 1 as const,
  agents: {
    architect: true,
    frontend: true,
    backend: true,
    qa: true,
    security: true,
  },
  stubDepth: 2 as const,
  claimedLayers: [],
  defaultLocales: ["en"],
  existingRepoUrl: "",
};

describe("artifact invariants", () => {
  it("rejects an empty or recovery-only artifact map", () => {
    expect(hasNonEmptyArtifacts({})).toBe(false);
    expect(hasNonEmptyArtifacts({ _recovery_report: "{}" })).toBe(false);
    expect(hasNonEmptyArtifacts({ "CLAUDE.md": "   " })).toBe(false);
  });

  it("accepts at least one non-empty generated artifact", () => {
    expect(hasNonEmptyArtifacts({ _recovery_report: "{}", "src/index.ts": "export {};" })).toBe(true);
  });
});

describe("forge.start", () => {
  it("creates a build and returns a buildId", async () => {
    const ctx = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.forge.start({ config: VALID_WIZARD_CONFIG });
    expect(result).toHaveProperty("buildId");
    expect(typeof result.buildId).toBe("number");
  });
});

describe("forge.get", () => {
  it("returns build data for a valid buildId", async () => {
    const ctx = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.forge.get({ buildId: 42 });
    expect(result).toHaveProperty("build");
    expect(result).toHaveProperty("logs");
    expect(result.build).toBeTruthy();
  });
});

describe("forge.history", () => {
  it("returns a list of builds", async () => {
    const ctx = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.forge.history({ limit: 10 });
    expect(Array.isArray(result)).toBe(true);
  });
});

describe("forge.approveHITL", () => {
  it("approves a HITL gate for a build", async () => {
    const ctx = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.forge.approveHITL({ buildId: 42 });
    expect(result).toHaveProperty("success");
    expect(result.success).toBe(true);
  });
});

describe("auth.logout", () => {
  it("clears the session cookie on logout", async () => {
    const ctx = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.auth.logout();
    expect(result).toEqual({ success: true });
  });
});

describe("wizard config validation", () => {
  it("rejects a start call with an empty project name", async () => {
    const ctx = createAuthContext();
    const caller = appRouter.createCaller(ctx);
    await expect(
      caller.forge.start({
        config: { ...VALID_WIZARD_CONFIG, projectName: "" },
      })
    ).rejects.toThrow();
  });
});
