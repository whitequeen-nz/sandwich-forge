import { useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import { BL } from "@/contexts/BilingualContext";
import { toast } from "sonner";
import {
  loadGitHubAccounts,
  saveGitHubAccounts,
  looksLikeGithubPat,
  maskToken,
  type GitHubAccount,
} from "@/lib/githubAccounts";

function newRow(): GitHubAccount {
  return { id: crypto.randomUUID(), owner: "", token: "" };
}

export default function GitHubSettings() {
  const [accounts, setAccounts] = useState<GitHubAccount[]>(() => {
    const loaded = loadGitHubAccounts();
    return loaded.length ? loaded : [newRow()];
  });

  const persist = (next: GitHubAccount[]) => {
    setAccounts(next);
    saveGitHubAccounts(next.filter((a) => a.owner.trim() || a.token.trim()));
  };

  const update = (id: string, patch: Partial<GitHubAccount>) => {
    persist(accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  };

  return (
    <div className="min-h-screen" style={{ background: "var(--bg)", color: "var(--ink)", paddingBottom: 80 }}>
      <div
        style={{
          borderBottom: "1px solid var(--line)",
          background: "var(--surface)",
          padding: "16px 24px",
          display: "flex",
          alignItems: "center",
          gap: 16,
          position: "sticky",
          top: 0,
          zIndex: 40,
        }}
      >
        <Link href="/">
          <button
            type="button"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              color: "var(--ink-faint)",
              fontSize: 13,
              background: "none",
              border: "none",
              cursor: "pointer",
              padding: "4px 8px",
            }}
          >
            <ArrowLeft size={14} />
            <BL human="Back to Sandwich" ai="← back" />
          </button>
        </Link>
        <div>
          <h1 style={{ fontWeight: 700, fontSize: 16 }}>
            <BL human="GitHub accounts" ai="GITHUB_ACCOUNTS" />
          </h1>
          <p style={{ fontSize: 12, color: "var(--ink-faint)" }}>
            <BL
              human="Private repos only. Public GitHub URLs scan with no token."
              ai="pat=private_repos_only | public=unauthenticated"
            />
          </p>
        </div>
      </div>

      <div className="max-w-xl mx-auto px-4 py-6 space-y-4">
        <p className="text-sm" style={{ color: "var(--ink-dim)" }}>
          <BL
            human="Add one PAT per GitHub user (WQ, peach, URLy…). Existing App matches github.com/{owner}/ to the owner field. Tokens stay in this browser — never git, never the Sandwich database."
            ai="one_pat_per_owner | localStorage_only | never_git"
          />
        </p>

        {accounts.map((row) => {
          const tokenOk = looksLikeGithubPat(row.token);
          return (
            <div
              key={row.id}
              className="rounded-2xl p-4 space-y-3"
              style={{ background: "var(--panel)", border: "1px solid var(--line)" }}
            >
              <label className="block text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--ink-dim)" }}>
                <BL human="GitHub owner" ai="github_login" />
              </label>
              <input
                value={row.owner}
                onChange={(e) => update(row.id, { owner: e.target.value.trimStart() })}
                placeholder="melbazpeach-source"
                className="w-full rounded-xl px-3 py-2 text-sm"
                style={{ background: "var(--panel-2)", border: "1px solid var(--line)", color: "var(--ink)" }}
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
              />
              <label className="block text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--ink-dim)" }}>
                <BL human="PAT (Contents: Read)" ai="github_pat" />
              </label>
              <input
                type="password"
                value={row.token}
                onChange={(e) => update(row.id, { token: e.target.value })}
                placeholder="github_pat_… or ghp_…"
                className="w-full rounded-xl px-3 py-2 text-sm"
                style={{
                  background: "var(--panel-2)",
                  border: `1px solid ${row.token && !tokenOk ? "var(--coral)" : "var(--line)"}`,
                  color: "var(--ink)",
                }}
                autoComplete="off"
              />
              {row.token && tokenOk && (
                <p className="text-[11px]" style={{ color: "var(--ink-faint)" }}>
                  {maskToken(row.token)}
                </p>
              )}
              {row.token && !tokenOk && (
                <p className="text-[11px]" style={{ color: "var(--coral)" }}>
                  <BL human="Needs ghp_ / github_pat_ / gho_ prefix" ai="token_prefix_invalid" />
                </p>
              )}
              <button
                type="button"
                className="text-xs flex items-center gap-1"
                style={{ color: "var(--coral)" }}
                onClick={() => {
                  const next = accounts.filter((a) => a.id !== row.id);
                  persist(next.length ? next : [newRow()]);
                  toast("Account removed");
                }}
              >
                <Trash2 size={12} />
                <BL human="Remove" ai="delete_row" />
              </button>
            </div>
          );
        })}

        <button
          type="button"
          className="w-full rounded-2xl py-3 text-sm font-semibold flex items-center justify-center gap-2"
          style={{ background: "var(--acid)", color: "var(--ink)" }}
          onClick={() => persist([...accounts, newRow()])}
        >
          <Plus size={16} />
          <BL human="Add account" ai="add_github_account" />
        </button>
      </div>
    </div>
  );
}
