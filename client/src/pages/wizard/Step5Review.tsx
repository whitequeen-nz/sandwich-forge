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
import { ArrowLeftIcon, SparklesIcon, FolderIcon, FileIcon, BookmarkIcon, Loader2Icon, DownloadIcon } from "lucide-react";
import { toast } from "sonner";
import { wizardConfigToMarkdown, downloadMarkdown, saveSummarySnapshot } from "@/lib/recipeSummary";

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
  const { total } = estimateMonthlyCost(config);
  const tree = buildFileTree(config);
  const [showSaveRecipe, setShowSaveRecipe] = useState(false);
  const [recipeName, setRecipeName] = useState("");
  const [recipeEmoji, setRecipeEmoji] = useState("🥪");
  const [recipeTagline, setRecipeTagline] = useState("");
  const [recipeSaved, setRecipeSaved] = useState(false);

  const saveRecipe = trpc.recipes.save.useMutation({
    onSuccess: () => {
      setRecipeSaved(true);
      setShowSaveRecipe(false);
      toast.success("Recipe saved to your gallery!");
    },
    onError: (err) => {
      toast.error(`Failed to save recipe: ${err.message}`);
    },
  });

  const handleSaveRecipe = () => {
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
      repositoryScan: config.repositoryScan,
      peerReview: config.peerReview,
      compatibility: config.compatibility,
    };
    saveRecipe.mutate({
      name: recipeName || config.projectName,
      emoji: recipeEmoji,
      tagline: recipeTagline || undefined,
      tags: Array.from(config.features).slice(0, 5),
      difficulty: "mid",
      config: serialized,
      estimatedCostCents: Math.round(total * 100),
    });
    const md = wizardConfigToMarkdown(config);
    saveSummarySnapshot(recipeName || config.projectName, md);
  };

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
      repositoryScan: config.repositoryScan,
      peerReview: config.peerReview,
      compatibility: config.compatibility,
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

        {/* Cost — Phase 2: shopping-list receipt. Card is a placeholder until then. */}
        <div className="card">
          <h3 className="font-bold text-sm mb-3 flex items-center gap-2">
            <span>💰</span>
            <BL human="Est. 3rd-party software costs" ai="est_software_cost_usd" />
          </h3>
          <div className="text-center py-4">
            <div className="text-sm font-bold mb-1">
              <BL human="Coming soon" ai="cost_estimate=pending" />
            </div>
            <div className="text-xs" style={{ color: "var(--ink-faint)" }}>
              <BL
                human="We'll list each paid service like a till receipt — then a monthly total. Estimates only."
                ai="phase2 | line_items + total"
              />
            </div>
          </div>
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
          <button
            type="button"
            className="ml-auto btn-secondary flex items-center gap-1.5 text-xs px-2 py-1"
            onClick={() => {
              downloadMarkdown(config.projectName || "recipe-summary", wizardConfigToMarkdown(config));
              toast.success("Markdown downloaded");
            }}
          >
            <DownloadIcon size={12} />
            <BL human="Download .md" ai="action=download_md" />
          </button>
        </h3>
        <div className="terminal file-tree p-4">
          <div className="dir mb-1">{config.projectName}/</div>
          {tree.map((node, i) => (
            <TreeLine key={i} node={node} depth={1} />
          ))}
        </div>
      </div>

      {/* CTA */}
      <div className="mt-8 flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <button onClick={back} className="btn-secondary flex items-center gap-2 shrink-0">
            <ArrowLeftIcon size={14} />
            <BL human="Back" ai="back" />
          </button>
          <button
            onClick={() => setShowSaveRecipe(true)}
            disabled={recipeSaved}
            className="btn-secondary flex items-center gap-1.5 text-sm disabled:opacity-60 flex-1 justify-center min-w-0"
          >
            <BookmarkIcon size={14} />
            <BL human={recipeSaved ? "Saved ✓" : "Save as Recipe"} ai={recipeSaved ? "recipe_saved" : "action=save_recipe"} />
          </button>
          <button
            type="button"
            className="btn-secondary flex items-center gap-1.5 text-sm flex-1 justify-center min-w-0"
            onClick={() => {
              const md = wizardConfigToMarkdown(config);
              downloadMarkdown(config.projectName || "recipe-summary", md);
              saveSummarySnapshot(config.projectName, md);
              toast.success("Summary saved to History and downloaded");
            }}
          >
            <DownloadIcon size={14} />
            <BL human="Download .md" ai="action=download_md" />
          </button>
        </div>
        <button
          onClick={handleStart}
          disabled={startBuild.isPending}
          className="btn-yellow w-full flex items-center justify-center gap-2 text-base px-8 py-4 pulse-acid disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <SparklesIcon size={18} />
          <BL
            human={startBuild.isPending ? "Starting…" : "Make the Sandwich 🥪"}
            ai={startBuild.isPending ? "initializing_build" : "TRIGGER_BUILD_SEQUENCE"}
          />
        </button>
      </div>

      {/* Save Recipe Modal */}
      {showSaveRecipe && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "rgba(0,0,0,0.7)" }}
          onClick={() => setShowSaveRecipe(false)}
        >
          <div
            className="rounded-2xl w-full max-w-sm p-6 flex flex-col gap-4"
            style={{ background: "var(--panel)", border: "1px solid var(--line)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2">
              <BookmarkIcon size={18} style={{ color: "var(--acid)" }} />
              <h3 className="font-bold text-base">
                <BL human="Save as Recipe" ai="ACTION=save_wizard_config_as_recipe" />
              </h3>
            </div>
            <div className="flex gap-2">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold" style={{ color: "var(--ink-dim)" }}>Emoji</label>
                <input
                  className="w-14 rounded-lg px-2 py-2 text-center text-xl"
                  style={{ background: "var(--bg)", border: "1px solid var(--line)", color: "var(--ink)" }}
                  value={recipeEmoji}
                  onChange={(e) => setRecipeEmoji(e.target.value)}
                  maxLength={2}
                />
              </div>
              <div className="flex-1 flex flex-col gap-1.5">
                <label className="text-xs font-semibold" style={{ color: "var(--ink-dim)" }}>Recipe name</label>
                <input
                  className="w-full rounded-lg px-3 py-2 text-sm"
                  style={{ background: "var(--bg)", border: "1px solid var(--line)", color: "var(--ink)" }}
                  placeholder={config.projectName}
                  value={recipeName}
                  onChange={(e) => setRecipeName(e.target.value)}
                />
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold" style={{ color: "var(--ink-dim)" }}>Tagline (optional)</label>
              <input
                className="w-full rounded-lg px-3 py-2 text-sm"
                style={{ background: "var(--bg)", border: "1px solid var(--line)", color: "var(--ink)" }}
                placeholder="A short description of this recipe"
                value={recipeTagline}
                onChange={(e) => setRecipeTagline(e.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <button onClick={() => setShowSaveRecipe(false)} className="btn-secondary flex-1 text-sm">
                <BL human="Cancel" ai="action=cancel" />
              </button>
              <button
                onClick={handleSaveRecipe}
                disabled={saveRecipe.isPending}
                className="btn-yellow flex-1 text-sm flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                {saveRecipe.isPending ? <Loader2Icon size={14} className="animate-spin" /> : <BookmarkIcon size={14} />}
                <BL human="Save" ai="action=confirm_save_recipe" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
