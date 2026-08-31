import { STACK, FEATURES, AGENTS, type StackLayer, type WizardConfig } from "@/lib/wizardData";

export type SummarySnapshot = {
  id: string;
  projectName: string;
  savedAt: string;
  markdown: string;
};

const SNAPSHOTS_KEY = "sandwich-summary-snapshots";

export function wizardConfigToMarkdown(config: WizardConfig): string {
  const lines: string[] = [];
  lines.push(`# ${config.projectName || "untitled"}`);
  lines.push("");
  lines.push(`Saved: ${new Date().toISOString()}`);
  lines.push(`Mode: ${config.mode}`);
  if (config.existingRepoUrl) lines.push(`Existing repo: ${config.existingRepoUrl}`);
  lines.push("");

  lines.push("## Stack");
  (Object.keys(STACK) as StackLayer[]).forEach((layer) => {
    const sel = config.stack[layer];
    const opt = STACK[layer].options.find((o) => o.id === sel);
    if (opt) lines.push(`- **${STACK[layer].label}:** ${opt.name}`);
  });
  lines.push("");

  lines.push("## Features");
  const feats = FEATURES.flatMap((mod) =>
    mod.subFeatures.filter((sf) => config.features.has(sf.id)).map((sf) => sf.label)
  );
  if (feats.length === 0) lines.push("- (none)");
  else feats.forEach((f) => lines.push(`- ${f}`));
  lines.push("");

  lines.push("## Crew");
  AGENTS.filter((a) => config.agents[a.id]).forEach((a) => {
    lines.push(`- ${a.name} — ${a.role}`);
  });
  lines.push("");

  lines.push("## Packages");
  const pkgs = Array.from(config.packages);
  lines.push(pkgs.length ? pkgs.map((p) => `- ${p}`).join("\n") : "- (none)");
  lines.push("");

  lines.push("## MCP servers");
  const mcps = Array.from(config.mcpServers);
  lines.push(mcps.length ? mcps.map((p) => `- ${p}`).join("\n") : "- (none)");
  lines.push("");

  return lines.join("\n");
}

function safeIso(value: unknown): string {
  try {
    const d = value instanceof Date ? value : new Date(String(value ?? ""));
    if (Number.isNaN(d.getTime())) return String(value ?? "");
    return d.toISOString();
  } catch {
    return String(value ?? "");
  }
}

function asRecord(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = v == null ? "" : String(v);
  }
  return out;
}

function asStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((v) => String(v));
}

export function buildRecordToMarkdown(build: {
  projectName?: string | null;
  mode?: string | null;
  status?: string | null;
  createdAt?: Date | string | null;
  stackSummary?: unknown;
  featuresSummary?: unknown;
  outputFileTree?: unknown;
} | null | undefined): string {
  try {
    if (!build) return "# (no build)\n";
    const lines: string[] = [];
    lines.push(`# ${build.projectName || "untitled"}`);
    lines.push("");
    lines.push(`Status: ${build.status ?? "unknown"}`);
    lines.push(`Mode: ${build.mode ?? "unknown"}`);
    lines.push(`Created: ${safeIso(build.createdAt)}`);
    lines.push("");
    lines.push("## Stack");
    const stack = asRecord(build.stackSummary);
    const stackKeys = Object.keys(stack);
    if (stackKeys.length) stackKeys.forEach((k) => lines.push(`- **${k}:** ${stack[k]}`));
    else lines.push("- (not recorded)");
    lines.push("");
    lines.push("## Features");
    const feats = asStringList(build.featuresSummary);
    if (feats.length) feats.forEach((f) => lines.push(`- ${f}`));
    else lines.push("- (not recorded)");
    lines.push("");
    const tree = asStringList(build.outputFileTree);
    if (tree.length) {
      lines.push("## File tree");
      tree.forEach((f) => lines.push(`- ${f}`));
      lines.push("");
    }
    return lines.join("\n");
  } catch {
    return `# ${build?.projectName || "untitled"}\n\n(Could not format this summary.)\n`;
  }
}

export function downloadMarkdown(filename: string, markdown: string) {
  const safe = filename.replace(/[^a-z0-9-_]+/gi, "-").replace(/-+/g, "-") || "recipe-summary";
  const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${safe}.md`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function loadSummarySnapshots(): SummarySnapshot[] {
  try {
    const raw = localStorage.getItem(SNAPSHOTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSummarySnapshot(projectName: string, markdown: string): SummarySnapshot {
  const snap: SummarySnapshot = {
    id: `${Date.now()}`,
    projectName: projectName || "untitled",
    savedAt: new Date().toISOString(),
    markdown,
  };
  const all = loadSummarySnapshots();
  all.unshift(snap);
  localStorage.setItem(SNAPSHOTS_KEY, JSON.stringify(all.slice(0, 50)));
  return snap;
}
