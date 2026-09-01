import { afterEach, describe, expect, it, vi } from "vitest";
import { parseGitHubRepoUrl, scanGitHubRepository } from "./repositoryScanner";
import { llmGateway } from "./adapters/llm";

const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
afterEach(() => vi.unstubAllGlobals());

describe("repository scanner", () => {
  it("validates canonical GitHub URLs", () => {
    expect(parseGitHubRepoUrl("https://github.com/acme/widget.git")).toEqual({ owner: "acme", repo: "widget", canonicalUrl: "https://github.com/acme/widget" });
    expect(() => parseGitHubRepoUrl("https://example.com/acme/widget")).toThrow("Only https://github.com");
  });

  it("detects stack layers from repository metadata without an LLM", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response({ full_name: "acme/widget", html_url: "https://github.com/acme/widget", default_branch: "main", private: false }))
      .mockResolvedValueOnce(response({ truncated: false, tree: [
        { path: "package.json", type: "blob" }, { path: "pnpm-lock.yaml", type: "blob" }, { path: "README.md", type: "blob" },
        { path: "prisma/schema.prisma", type: "blob" }, { path: ".github/workflows/ci.yml", type: "blob" },
      ] }))
      .mockResolvedValueOnce(response({ encoding: "base64", content: Buffer.from(JSON.stringify({ dependencies: { next: "^14", tailwindcss: "^3", "@trpc/server": "^11", "@prisma/client": "^5", "next-auth": "^4" }, scripts: { dev: "next dev", test: "vitest" } })).toString("base64"), size: 300 }))
      .mockImplementation(() => Promise.resolve(response({ encoding: "base64", content: "", size: 0 })));
    vi.stubGlobal("fetch", fetchMock);
    const llmSpy = vi.spyOn(llmGateway, "complete");
    const result = await scanGitHubRepository({ repoUrl: "https://github.com/acme/widget", deepAnalysis: false });
    expect(llmSpy).not.toHaveBeenCalled();
    expect(result.fullName).toBe("acme/widget");
    expect(result.packageManagers).toContain("pnpm");
    expect(result.scripts).toEqual(["dev", "test"]);
    expect(result.layers.find((l) => l.layer === "framework")?.detected).toBe("Next.js");
    expect(result.layers.find((l) => l.layer === "database")?.detected).toBe("Prisma");
    expect(result.layers.find((l) => l.layer === "auth")?.status).toBe("keep");
  });

  it("reports inaccessible repositories clearly", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({}, 404)));
    await expect(scanGitHubRepository({ repoUrl: "https://github.com/acme/missing", deepAnalysis: false })).rejects.toThrow("not found or not accessible");
  });
});
