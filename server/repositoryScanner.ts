import { z } from "zod";

const GITHUB_API = "https://api.github.com";
const MAX_TREE_ENTRIES = 600;
const MAX_INSPECTED_FILES = 24;
const MAX_FILE_BYTES = 180_000;
const REQUEST_TIMEOUT_MS = 12_000;

export const repositoryScanInputSchema = z.object({
  repoUrl: z.string().url().max(500),
  githubToken: z.string().trim().min(1).max(300).optional(),
});
export type RepositoryScanInput = z.infer<typeof repositoryScanInputSchema>;
export type RepositoryScanLayer = { layer: string; detected: string; confidence: number; evidencePaths: string[]; status: "keep" | "gap" };
export type RepositoryScanResult = {
  repoUrl: string; fullName: string; defaultBranch: string; private: boolean; scannedAt: string;
  filesScanned: number; truncated: boolean; packageManagers: string[]; languages: string[]; scripts: string[];
  layers: RepositoryScanLayer[]; missingCapabilities: string[]; topLevelPaths: string[]; evidence: Record<string, string>;
};
type Repo = { full_name: string; html_url: string; default_branch: string; private: boolean };
type TreeEntry = { path?: string; type?: string };
type Content = { content?: string; encoding?: string; size?: number };

export function parseGitHubRepoUrl(repoUrl: string) {
  let url: URL;
  try { url = new URL(repoUrl); } catch { throw new Error("Enter a valid GitHub repository URL."); }
  if (url.protocol !== "https:" || url.hostname.toLowerCase() !== "github.com") throw new Error("Only https://github.com/{owner}/{repo} URLs are supported for repository scanning.");
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts.length !== 2) throw new Error("Use a repository URL in the form https://github.com/owner/repository.");
  const owner = parts[0]; const repo = parts[1].replace(/\.git$/i, "");
  if (!/^[A-Za-z0-9_.-]+$/.test(owner) || !/^[A-Za-z0-9_.-]+$/.test(repo)) throw new Error("The repository owner or name contains unsupported characters.");
  return { owner, repo, canonicalUrl: `https://github.com/${owner}/${repo}` };
}

async function githubGet<T>(path: string, token?: string): Promise<T> {
  const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${GITHUB_API}${path}`, { signal: controller.signal, headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
    if (!response.ok) {
      const message = response.status === 404 ? "Repository not found or not accessible with the supplied credentials." : response.status === 401 || response.status === 403 ? "GitHub rejected the credentials or rate limit was reached." : `GitHub returned HTTP ${response.status}.`;
      throw new Error(message);
    }
    return await response.json() as T;
  } finally { clearTimeout(timer); }
}
function decode(content: Content) { return content.content && content.encoding === "base64" ? Buffer.from(content.content.replace(/\n/g, ""), "base64").toString("utf8") : ""; }
function dep(pkg: Record<string, unknown> | undefined, name: string) { const d = { ...(pkg?.dependencies as Record<string, string> | undefined), ...(pkg?.devDependencies as Record<string, string> | undefined) }; return typeof d[name] === "string"; }
function detect(paths: Set<string>, pkg?: Record<string, unknown>): { layers: RepositoryScanLayer[]; missingCapabilities: string[] } {
  const layers: RepositoryScanLayer[] = []; const missingCapabilities: string[] = [];
  const add = (layer: string, detected: string, confidence: number, evidencePaths: string[], status: "keep" | "gap" = "keep") => { layers.push({ layer, detected, confidence, evidencePaths, status }); if (status === "gap") missingCapabilities.push(layer); };
  const runtimeEvidence = ["package.json", "pnpm-lock.yaml", "yarn.lock", "package-lock.json", "bun.lockb", "deno.json", "deno.jsonc"].filter((p) => paths.has(p));
  if (pkg) add("runtime", dep(pkg, "@types/node") || paths.has("deno.json") ? "Node.js / TypeScript" : "JavaScript or TypeScript", 0.82, runtimeEvidence); else if (paths.has("pyproject.toml") || paths.has("requirements.txt")) add("runtime", "Python", 0.86, ["pyproject.toml", "requirements.txt"].filter((p) => paths.has(p))); else add("runtime", "Not detected", 0.2, [], "gap");
  const frameworks: Array<[string, string]> = [["next", "Next.js"], ["@remix-run/react", "Remix"], ["nuxt", "Nuxt"], ["@sveltejs/kit", "SvelteKit"], ["astro", "Astro"], ["express", "Express"], ["hono", "Hono"]]; const fw = frameworks.find(([n]) => dep(pkg, n));
  fw ? add("framework", fw[1], 0.94, ["package.json"]) : add("framework", "Not detected", 0.2, [], "gap");
  const styling: Array<[string, string]> = [["tailwindcss", "Tailwind CSS"], ["styled-components", "styled-components"], ["@emotion/react", "Emotion"], ["sass", "Sass"]]; const style = styling.find(([n]) => dep(pkg, n));
  style ? add("styling", style[1], 0.92, ["package.json"]) : add("styling", "No supported styling system detected", 0.48, [], "gap");
  const apis: Array<[string, string]> = [["@trpc/server", "tRPC"], ["graphql", "GraphQL"], ["express", "REST / Express"], ["fastify", "REST / Fastify"], ["hono", "REST / Hono"]]; const api = apis.find(([n]) => dep(pkg, n));
  api ? add("api", api[1], 0.9, ["package.json"]) : add("api", "API layer not detected", 0.25, [], "gap");
  const auths: Array<[string, string]> = [["better-auth", "Better Auth"], ["@clerk/nextjs", "Clerk"], ["next-auth", "Auth.js / NextAuth"], ["@auth0/nextjs-auth0", "Auth0"], ["passport", "Passport"]]; const auth = auths.find(([n]) => dep(pkg, n));
  auth ? add("auth", auth[1], 0.91, ["package.json"]) : add("auth", "Authentication not detected", 0.82, [], "gap");
  const dbs: Array<[string, string]> = [["drizzle-orm", "Drizzle ORM"], ["prisma", "Prisma"], ["@prisma/client", "Prisma"], ["typeorm", "TypeORM"], ["mongoose", "MongoDB / Mongoose"], ["pg", "PostgreSQL client"], ["mysql2", "MySQL client"]]; const database = dbs.find(([n]) => dep(pkg, n));
  database ? add("database", database[1], 0.9, ["package.json", ...["prisma/schema.prisma", "drizzle.config.ts", "drizzle.config.js"].filter((p) => paths.has(p))]) : add("database", "Database not detected", 0.82, [], "gap");
  return { layers, missingCapabilities };
}

export async function scanGitHubRepository(input: RepositoryScanInput): Promise<RepositoryScanResult> {
  const parsed = parseGitHubRepoUrl(input.repoUrl); const base = `/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}`;
  const repo = await githubGet<Repo>(base, input.githubToken); const treeResponse = await githubGet<{ tree?: TreeEntry[]; truncated?: boolean }>(`${base}/git/trees/${encodeURIComponent(repo.default_branch)}?recursive=1`, input.githubToken);
  const tree = (treeResponse.tree ?? []).filter((e) => e.type === "blob" && e.path).slice(0, MAX_TREE_ENTRIES); const paths = new Set(tree.map((e) => e.path!));
  const topLevelPaths = Array.from(new Set(tree.map((e) => e.path!.split("/")[0]))).sort().slice(0, 80);
  const priority = ["package.json", "pnpm-lock.yaml", "yarn.lock", "package-lock.json", "bun.lockb", "deno.json", "deno.jsonc", "pyproject.toml", "requirements.txt", "README.md", "tsconfig.json", "vite.config.ts", "next.config.js", "next.config.mjs", "next.config.ts", "tailwind.config.js", "tailwind.config.ts", "drizzle.config.ts", "prisma/schema.prisma", "Dockerfile", "docker-compose.yml", "fly.toml", "railway.json", "vercel.json", ".github/workflows/ci.yml", ".env.example"];
  const selected = Array.from(new Set([...priority.filter((p) => paths.has(p)), ...tree.map((e) => e.path!).filter((p) => /(^|\/)(package\.json|tsconfig\.json|README\.md|Dockerfile|\.env\.example)$/.test(p)).slice(0, MAX_INSPECTED_FILES)])).slice(0, MAX_INSPECTED_FILES); const files = new Map<string, string>();
  for (let i = 0; i < selected.length; i += 4) { const batch = selected.slice(i, i + 4); const contents = await Promise.all(batch.map(async (path) => { const c = await githubGet<Content>(`${base}/contents/${path.split("/").map(encodeURIComponent).join("/")}?ref=${encodeURIComponent(repo.default_branch)}`, input.githubToken); return [path, c.size && c.size > MAX_FILE_BYTES ? "" : decode(c)] as const; })); contents.forEach(([p, c]) => files.set(p, c)); }
  let pkg: Record<string, unknown> | undefined; try { const text = files.get("package.json"); if (text) pkg = JSON.parse(text) as Record<string, unknown>; } catch { /* path evidence still valid */ }
  const found = detect(paths, pkg); const packageManagers = [paths.has("pnpm-lock.yaml") ? "pnpm" : "", paths.has("yarn.lock") ? "yarn" : "", paths.has("package-lock.json") ? "npm" : "", paths.has("bun.lockb") ? "bun" : ""].filter(Boolean); if (!packageManagers.length && pkg) packageManagers.push("npm-compatible");
  const scripts = pkg?.scripts && typeof pkg.scripts === "object" ? Object.keys(pkg.scripts as Record<string, unknown>).slice(0, 80) : []; const languages = [paths.has("package.json") ? "JavaScript/TypeScript" : "", paths.has("pyproject.toml") || paths.has("requirements.txt") ? "Python" : "", paths.has("go.mod") ? "Go" : "", paths.has("Cargo.toml") ? "Rust" : ""].filter(Boolean); const evidence: Record<string, string> = {}; found.layers.forEach((l) => { evidence[l.layer] = l.evidencePaths.join(", ") || "No matching evidence files"; });
  return { repoUrl: repo.html_url || parsed.canonicalUrl, fullName: repo.full_name, defaultBranch: repo.default_branch, private: repo.private, scannedAt: new Date().toISOString(), filesScanned: files.size, truncated: Boolean(treeResponse.truncated) || tree.length >= MAX_TREE_ENTRIES, packageManagers, languages, scripts, layers: found.layers, missingCapabilities: found.missingCapabilities, topLevelPaths, evidence };
}
