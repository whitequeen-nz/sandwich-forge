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

export function buildRecordToMarkdown(build: {
  projectName: string;
  mode: string;
  status: string;
  createdAt: Date | string;
  stackSummary: Record<string, string> | null;
  featuresSummary: string[] | null;
  outputFileTree: string[] | null;
}): string {
  const lines: string[] = [];
  lines.push(`# ${build.projectName}`);
  lines.push("");
  lines.push(`Status: ${build.status}`);
  lines.push(`Mode: ${build.mode}`);
  lines.push(`Created: ${new Date(build.createdAt).toISOString()}`);
  lines.push("");
  lines.push("## Stack");
  if (build.stackSummary && Object.keys(build.stackSummary).length) {
    Object.entries(build.stackSummary).forEach(([k, v]) => lines.push(`- **${k}:** ${v}`));
  } else {
    lines.push("- (not recorded)");
  }
  lines.push("");
  lines.push("## Features");
  if (build.featuresSummary?.length) build.featuresSummary.forEach((f) => lines.push(`- ${f}`));
  else lines.push("- (not recorded)");
  lines.push("");
  if (build.outputFileTree?.length) {
    lines.push("## File tree");
    build.outputFileTree.forEach((f) => lines.push(`- ${f}`));
    lines.push("");
  }
  return lines.join("\n");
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
