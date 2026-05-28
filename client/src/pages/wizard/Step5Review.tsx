import { useState } from "react";
import { useWizard } from "@/contexts/WizardContext";
import { useBilingual, BL } from "@/contexts/BilingualContext";
import {
  STACK,
  FEATURES,
  AGENTS,
  estimateMonthlyCost,
  type StackLayer,
} from "@/lib/wizardData";
import { trpc } from "@/lib/trpc";
import { ArrowLeftIcon, SparklesIcon, FolderIcon, FileIcon } from "lucide-react";
import { toast } from "sonner";

// Generate a file tree from wizard config
function buildFileTree(config: ReturnType<typeof useWizard>["config"]): TreeNode[] {
  const tree: TreeNode[] = [
    {
      name: "CLAUDE.md",
      type: "file",
      cls: "file-claude",
      desc: "Project memory for agents",
    },
    {
      name: "AGENTS.md",
      type: "file",
      cls: "file-agent",
      desc: "Cross-tool agent context",
    },
    {
      name: ".mcp.json",
      type: "file",
      cls: "file-config",
      desc: `${config.mcpServers.size} MCP servers`,
    },
    {
      name: "agents/",
      type: "dir",
      children: AGENTS.filter((a) => config.agents[a.id]).map((a) => ({
        name: `${a.id}.agent.ts`,
        type: "file" as const,
        cls: "file-agent",
      })),
    },
    {
      name: ".claude/",
      type: "dir",
      children: [
        { name: "settings.json", type: "file" as const, cls: "file-config" },
        { name: "commands/", type: "dir" as const, children: [] },
      ],
    },
    {
      name: "src/",
      type: "dir",
      children: [
        {
          name: "app/",
          type: "dir",
          children: [
            { name: "layout.tsx", type: "file" as const, cls: "file-gen" },
            { name: "page.tsx", type: "file" as const, cls: "file-gen" },
            {
              name: "dashboard/",
              type: "dir" as const,
              children: [
                { name: "human/page.tsx", type: "file" as const, cls: "file-gen" },
                { name: "ai/page.tsx", type: "file" as const, cls: "file-gen" },
              ],
            },
          ],
        },
        {
          name: "server/",
          type: "dir",
          children: [
            { name: "db.ts", type: "file" as const, cls: "file-gen" },
            { name: "auth.ts", type: "file" as const, cls: "file-gen" },
            { name: "routers.ts", type: "file" as const, cls: "file-gen" },
          ],
        },
        {
          name: "i18n/",
          type: "dir",
          children: config.defaultLocales.map((locale) => ({
            name: `${locale}.json`,
            type: "file" as const,
            cls: "file-gen",
          })),
        },
      ],
    },
    {
      name: "drizzle/",
      type: "dir",
      children: [
        { name: "schema.ts", type: "file" as const, cls: "file-gen" },
        { name: "migrations/", type: "dir" as const, children: [] },
      ],
    },
    {
      name: "tests/",
      type: "dir",
      children: [
        { name: "unit/", type: "dir" as const, children: [] },
        { name: "e2e/", type: "dir" as const, children: [] },
      ],
    },
  ];
  return tree;
}

interface TreeNode {
  name: string;
  type: "file" | "dir";
  cls?: string;
  desc?: string;
  children?: TreeNode[];
}

function TreeLine({
  node,
  depth = 0,
}: {
  node: TreeNode;
  depth?: number;
}) {
  const [open, setOpen] = useState(depth < 2);
  const indent = depth * 16;

  if (node.type === "dir") {
    return (
      <div>
        <div
          className="flex items-center gap-1.5 cursor-pointer hover:opacity-80"
          style={{ paddingLeft: indent }}
          onClick={() => setOpen((o) => !o)}
        >
          <FolderIcon
            size={11}
            style={{ color: "var(--acid)", flexShrink: 0 }}
          />
          <span className="dir">{node.name}</span>
          <span style={{ color: "var(--ink-faint)", fontSize: "9px" }}>
            {open ? "▾" : "▸"}
          </span>
        </div>
        {open &&
          node.children?.map((child, i) => (
            <TreeLine key={i} node={child} depth={depth + 1} />
          ))}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1.5" style={{ paddingLeft: indent }}>
      <FileIcon size={10} style={{ color: "var(--ink-faint)", flexShrink: 0 }} />
      <span className={node.cls ?? "file-gen"}>{node.name}</span>
      {node.desc && (
        <span style={{ color: "var(--ink-faint)", fontSize: "9px" }}>
          — {node.desc}
        </span>
      )}
    </div>
  );
}

export default function Step5Review() {
  const { config, next, back, setProjectName, setDefaultLocales, setActiveBuildId } = useWizard();
  const { mode: biMode } = useBilingual();
  const { total, breakdown } = estimateMonthlyCost(config);
  const tree = buildFileTree(config);

  const startBuild = trpc.forge.start.useMutation({
    onSuccess: (data) => {
      setActiveBuildId(data.buildId);
      next();
    },
    onError: (err) => {
      toast.error(`Failed to start build: ${err.message}`);
    },
  });

  const handleStart = () => {
    // Serialize config (Sets → arrays)
    const serialized = {
      mode: config.mode,
      projectName: config.projectName,
      defaultLocales: config.defaultLocales,
      stack: config.stack,
      features: Array.from(config.features),
      packages: Array.from(config.packages),
      mcpServers: Array.from(config.mcpServers),
      scanPolicy: config.scanPolicy,
      agents: config.agents,
      stubDepth: config.stubDepth,
      claimedLayers: Array.from(config.claimedLayers),
      existingRepoUrl: config.existingRepoUrl,
    };
    startBuild.mutate({ config: serialized });
  };

  return (
    <div className="animate-fade-in py-4">
      <div className="mb-6">
        <h2
          className="text-3xl font-bold tracking-tight mb-2"
          style={{ letterSpacing: "-0.03em" }}
        >
          <BL human="Review your blueprint" ai="REVIEW_BUILD_BLUEPRINT" />
        </h2>
        <p style={{ color: "var(--ink-dim)", fontSize: "14px", lineHeight: 1.6 }}>
          <BL
            human="Everything looks right? Name your project and hit the button."
            ai="VALIDATE_CONFIG | SET_PROJECT_NAME | TRIGGER_BUILD"
          />
        </p>
      </div>

      {/* Project name + locale */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider mb-1.5" style={{ color: "var(--ink-faint)" }}>
            <BL human="Project name" ai="project_name" />
          </label>
          <input
            type="text"
            className="input-field"
            value={config.projectName}
            onChange={(e) => setProjectName(e.target.value)}
            placeholder="my-app"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider mb-1.5" style={{ color: "var(--ink-faint)" }}>
            <BL human="Default locales" ai="default_locales" />
          </label>
          <input
            type="text"
            className="input-field"
            value={config.defaultLocales.join(", ")}
            onChange={(e) =>
              setDefaultLocales(
                e.target.value
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean)
              )
            }
            placeholder="en, fr, de"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5">
        {/* Stack summary */}
        <div className="card">
          <h3 className="font-bold text-sm mb-3 flex items-center gap-2">
            <span>🥞</span>
            <BL human="Stack" ai="stack_summary" />
          </h3>
          <div className="space-y-1.5">
            {(Object.keys(STACK) as StackLayer[]).map((layer) => {
              const sel = config.stack[layer];
              const opt = STACK[layer].options.find((o) => o.id === sel);
              if (!opt) return null;
              return (
                <div key={layer} className="flex items-center justify-between text-xs">
                  <span style={{ color: "var(--ink-faint)" }}>
                    {biMode === "ai" ? STACK[layer].labelAI : STACK[layer].label}
                  </span>
                  <span className="font-semibold">{opt.name}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Cost breakdown */}
        <div className="card">
          <h3 className="font-bold text-sm mb-3 flex items-center gap-2">
            <span>💰</span>
            <BL human="Cost estimate" ai="cost_estimate_usd" />
          </h3>
          {breakdown.length === 0 ? (
            <div className="text-center py-4">
              <div
                className="text-3xl font-bold"
                style={{ fontFamily: "DM Mono, monospace" }}
              >
                $0
              </div>
              <div className="text-xs mt-1" style={{ color: "var(--success)" }}>
                <BL human="Free tier stack" ai="cost=0 | all_free_tier" />
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-1.5 mb-3">
                {breakdown.map((b, i) => (
                  <div key={i} className="flex items-center justify-between text-xs">
                    <span style={{ color: "var(--ink-faint)" }}>{b.label}</span>
                    <span
                      className="font-semibold"
                      style={{ fontFamily: "DM Mono, monospace" }}
                    >
                      ${(b.cost / 100).toFixed(0)}/mo
                    </span>
                  </div>
                ))}
              </div>
              <div
                className="flex items-center justify-between text-sm font-bold pt-2"
                style={{ borderTop: "1px solid var(--line)" }}
              >
                <span>
                  <BL human="Total" ai="total_monthly_usd" />
                </span>
                <span style={{ fontFamily: "DM Mono, monospace" }}>
                  ${(total / 100).toFixed(0)}/mo
                </span>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Features + Crew */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5">
        <div className="card">
          <h3 className="font-bold text-sm mb-3 flex items-center gap-2">
            <span>⚡</span>
            <BL human="Features" ai="feature_flags_summary" />
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {FEATURES.flatMap((mod) =>
              mod.subFeatures
                .filter((sf) => config.features.has(sf.id))
                .map((sf) => (
                  <span
                    key={sf.id}
                    className="text-[10px] font-semibold rounded-full px-2 py-0.5"
                    style={{
                      background: "var(--panel-2)",
                      border: "1px solid var(--line)",
                      color: "var(--ink-dim)",
                      fontFamily: biMode === "ai" ? "DM Mono, monospace" : "inherit",
                    }}
                  >
                    {biMode === "ai" ? sf.labelAI : sf.label}
                  </span>
                ))
            )}
          </div>
        </div>

        <div className="card">
          <h3 className="font-bold text-sm mb-3 flex items-center gap-2">
            <span>🤖</span>
            <BL human="Crew" ai="agent_crew_summary" />
          </h3>
          <div className="space-y-2">
            {AGENTS.filter((a) => config.agents[a.id]).map((a) => (
              <div key={a.id} className="flex items-center gap-2 text-xs">
                <span>{a.em}</span>
                <span className="font-semibold">
                  <BL human={a.name} ai={a.nameAI} />
                </span>
                <span style={{ color: "var(--ink-faint)" }}>—</span>
                <span style={{ color: "var(--ink-faint)" }}>
                  {biMode === "ai" ? a.roleAI : a.role}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* File tree preview */}
      <div className="mb-5">
        <h3 className="font-bold text-sm mb-2 flex items-center gap-2">
          <FolderIcon size={14} />
          <BL human="Generated file tree preview" ai="output_file_tree_preview" />
        </h3>
        <div className="terminal file-tree p-4">
          <div className="dir mb-1">{config.projectName}/</div>
          {tree.map((node, i) => (
            <TreeLine key={i} node={node} depth={1} />
          ))}
        </div>
      </div>

      {/* CTA */}
      <div className="mt-8 flex items-center justify-between">
        <button onClick={back} className="btn-secondary flex items-center gap-2">
          <ArrowLeftIcon size={14} />
          <BL human="Back" ai="back" />
        </button>
        <button
          onClick={handleStart}
          disabled={startBuild.isPending}
          className="btn-yellow flex items-center gap-2 text-base px-8 py-4 pulse-acid disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <SparklesIcon size={18} />
          <BL
            human={startBuild.isPending ? "Starting…" : "Make the Sandwich 🥪"}
            ai={startBuild.isPending ? "initializing_build" : "TRIGGER_BUILD_SEQUENCE"}
          />
        </button>
      </div>
    </div>
  );
}
