const STORAGE_KEY = "sandwich-github-accounts";
const LEGACY_PAT_KEY = "sandwich_github_pat";

export type GitHubAccount = {
  id: string;
  owner: string;
  token: string;
};

function safeParse(raw: string | null): GitHubAccount[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((row) => row && typeof row === "object")
      .map((row) => {
        const r = row as Record<string, unknown>;
        return {
          id: String(r.id ?? crypto.randomUUID()),
          owner: String(r.owner ?? "").trim(),
          token: String(r.token ?? "").trim(),
        };
      });
  } catch {
    return [];
  }
}

export function loadGitHubAccounts(): GitHubAccount[] {
  try {
    const rows = safeParse(localStorage.getItem(STORAGE_KEY));
    if (rows.length) return rows;
    const legacy = sessionStorage.getItem(LEGACY_PAT_KEY)?.trim();
    if (legacy) {
      return [{ id: crypto.randomUUID(), owner: "", token: legacy }];
    }
  } catch {
    /* ignore */
  }
  return [];
}

export function saveGitHubAccounts(accounts: GitHubAccount[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(accounts));
  } catch {
    /* quota */
  }
}

export function githubOwnerFromRepoUrl(repoUrl: string): string | null {
  try {
    const url = new URL(repoUrl.trim());
    if (url.hostname.toLowerCase() !== "github.com") return null;
    const [owner] = url.pathname.split("/").filter(Boolean);
    return owner || null;
  } catch {
    return null;
  }
}

/** PAT for a private repo. Public scans work with no token. */
export function tokenForRepoUrl(repoUrl: string): string | undefined {
  const accounts = loadGitHubAccounts().filter((a) => a.token);
  if (!accounts.length) return undefined;
  const owner = githubOwnerFromRepoUrl(repoUrl);
  if (owner) {
    const hit = accounts.find((a) => a.owner.toLowerCase() === owner.toLowerCase());
    if (hit?.token) return hit.token;
  }
  if (accounts.length === 1) return accounts[0].token;
  return undefined;
}

export function maskToken(token: string): string {
  const t = token.trim();
  if (t.length < 8) return t ? "••••" : "";
  return `${t.slice(0, 10)}…${t.slice(-4)}`;
}

export function looksLikeGithubPat(token: string): boolean {
  const t = token.trim();
  if (!t) return true;
  return /^(ghp_|github_pat_|gho_)/.test(t);
}
