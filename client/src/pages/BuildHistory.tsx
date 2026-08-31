import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { useBilingual, BL } from "@/contexts/BilingualContext";
import { useWizard } from "@/contexts/WizardContext";
import BilingualToggle from "@/components/BilingualToggle";
import { Link, useLocation } from "wouter";
import {
  RefreshCwIcon,
  ChevronRightIcon,
  CheckCircleIcon,
  XCircleIcon,
  ClockIcon,
  AlertTriangleIcon,
  ArrowLeftIcon,
  GitCompareIcon,
  FolderIcon,
  FileIcon,
  PlusCircleIcon,
  MinusCircleIcon,
  DownloadIcon,
} from "lucide-react";
import { toast } from "sonner";
import { loadSummarySnapshots, downloadMarkdown, buildRecordToMarkdown, type SummarySnapshot } from "@/lib/recipeSummary";

type Build = {
  id: number;
  projectName: string;
  mode: string;
  status: string;
  createdAt: Date;
  completedAt: Date | null;
  stackSummary: Record<string, string> | null;
  featuresSummary: string[] | null;
  securityReport: Record<string, unknown> | null;
  estimatedCostCents: number;
  outputFileTree: string[] | null;
};

const STATUS_ICON: Record<string, React.ReactNode> = {
  done: <CheckCircleIcon size={14} style={{ color: "var(--success)" }} />,
  failed: <XCircleIcon size={14} style={{ color: "var(--coral-dark)" }} />,
  "human-gate": <ClockIcon size={14} style={{ color: "var(--amber)" }} />,
  queued: <ClockIcon size={14} style={{ color: "var(--ink-faint)" }} />,
  planning: <span className="cursor-blink text-xs">▌</span>,
  scaffolding: <span className="cursor-blink text-xs">▌</span>,
  securing: <span className="cursor-blink text-xs">▌</span>,
  backend: <span className="cursor-blink text-xs">▌</span>,
  frontend: <span className="cursor-blink text-xs">▌</span>,
  verifying: <span className="cursor-blink text-xs">▌</span>,
  finalizing: <span className="cursor-blink text-xs">▌</span>,
};

const STATUS_COLOR: Record<string, string> = {
  done: "var(--success)",
  failed: "var(--coral-dark)",
  "human-gate": "var(--amber)",
};

function BuildCard({
  build,
  selected,
  onSelect,
  onRerun,
  isRerunning,
}: {
  build: Build;
  selected: boolean;
  onSelect: () => void;
  onRerun: () => void;
  isRerunning: boolean;
}) {
  const { mode: biMode } = useBilingual();
  const secReport = build.securityReport as Record<string, unknown> | null;
  const report = secReport?.report as Record<string, string> | null;

  return (
    <div
      className={`card cursor-pointer transition-all ${selected ? "ring-2" : ""}`}
      style={selected ? { outline: "2px solid var(--acid)", borderColor: "var(--acid)" } : {}}
      onClick={onSelect}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="flex items-center gap-2 flex-1 min-w-0">
          {STATUS_ICON[build.status] ?? <ClockIcon size={14} />}
          <span className="font-bold text-sm truncate">{build.projectName}</span>
          {selected && (
            <span
              className="pill text-xs flex-none"
              style={{ background: "var(--acid)", color: "var(--ink)" }}
            >
              <BL human="selected" ai="selected=true" />
            </span>
          )}
        </div>
        <span
          className="text-xs font-semibold flex-none"
          style={{ color: STATUS_COLOR[build.status] ?? "var(--ink-faint)" }}
        >
          {biMode === "ai" ? `status=${build.status}` : build.status}
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5 mb-3">
        <span className="pill text-xs">{biMode === "ai" ? `mode=${build.mode}` : build.mode}</span>
        {build.stackSummary &&
          Object.entries(build.stackSummary)
            .slice(0, 3)
            .map(([k, v]) => (
              <span key={k} className="pill text-xs">
                {biMode === "ai" ? `${k}=${v}` : v}
              </span>
            ))}
        {report?.riskLevel && (
          <span
            className="pill text-xs"
            style={{
              color: report.riskLevel === "low" ? "var(--success)" : "var(--amber)",
              borderColor: report.riskLevel === "low" ? "rgba(0,230,118,0.3)" : "rgba(255,180,84,0.3)",
            }}
          >
            {biMode === "ai" ? `risk=${report.riskLevel}` : `🛡 ${report.riskLevel} risk`}
          </span>
        )}
      </div>

      <div className="flex items-center justify-between">
        <span className="text-xs" style={{ color: "var(--ink-faint)" }}>
          {new Date(build.createdAt).toLocaleDateString()}
        </span>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onRerun();
          }}
          disabled={isRerunning}
          className="btn-secondary flex items-center gap-1 text-xs px-2 py-1 disabled:opacity-60"
        >
          <RefreshCwIcon size={10} />
          <BL human="Re-run" ai="action=rerun" />
        </button>
      </div>
    </div>
  );
}


function FileTreeDiff({ treeA, treeB, nameA, nameB }: {
  treeA: string[];
  treeB: string[];
  nameA: string;
  nameB: string;
}) {
  const { mode: biMode } = useBilingual();
  const setA = new Set(treeA);
  const setB = new Set(treeB);
  const allFiles = Array.from(new Set([...treeA, ...treeB])).sort();

  const onlyInA = allFiles.filter((f) => setA.has(f) && !setB.has(f));
  const onlyInB = allFiles.filter((f) => !setA.has(f) && setB.has(f));
  const inBoth = allFiles.filter((f) => setA.has(f) && setB.has(f));

  return (
    <div className="space-y-3 text-xs">
      <div className="grid grid-cols-3 gap-2 font-semibold text-[10px] uppercase tracking-wider" style={{ color: "var(--ink-faint)" }}>
        <div><BL human="File" ai="file_path" /></div>
        <div className="text-center">{nameA}</div>
        <div className="text-center">{nameB}</div>
      </div>

      {onlyInA.map((f) => (
        <div key={`a-${f}`} className="grid grid-cols-3 gap-2 items-center font-mono" style={{ color: "var(--coral-dark, #ff6b6b)" }}>
          <div className="flex items-center gap-1 truncate">
            <FileIcon size={10} />
            <span className="truncate">{f}</span>
          </div>
          <div className="text-center"><PlusCircleIcon size={12} style={{ color: "var(--success)", margin: "0 auto" }} /></div>
          <div className="text-center" style={{ color: "var(--ink-faint)" }}>—</div>
        </div>
      ))}

      {onlyInB.map((f) => (
        <div key={`b-${f}`} className="grid grid-cols-3 gap-2 items-center font-mono" style={{ color: "var(--acid)" }}>
          <div className="flex items-center gap-1 truncate">
            <FileIcon size={10} />
            <span className="truncate">{f}</span>
          </div>
          <div className="text-center" style={{ color: "var(--ink-faint)" }}>—</div>
          <div className="text-center"><PlusCircleIcon size={12} style={{ color: "var(--success)", margin: "0 auto" }} /></div>
        </div>
      ))}

      {inBoth.length > 0 && (
        <details>
          <summary className="cursor-pointer text-xs" style={{ color: "var(--ink-faint)" }}>
            <BL human={`${inBoth.length} files in both builds`} ai={`shared_files=${inBoth.length}`} />
          </summary>
          <div className="mt-2 space-y-1 pl-2" style={{ borderLeft: "2px solid var(--line)" }}>
            {inBoth.map((f) => (
              <div key={`both-${f}`} className="grid grid-cols-3 gap-2 items-center font-mono text-[11px]" style={{ color: "var(--ink-dim)" }}>
                <div className="flex items-center gap-1 truncate">
                  <FileIcon size={9} />
                  <span className="truncate">{f}</span>
                </div>
                <div className="text-center" style={{ color: "var(--success)" }}>✓</div>
                <div className="text-center" style={{ color: "var(--success)" }}>✓</div>
              </div>
            ))}
          </div>
        </details>
      )}

      {onlyInA.length === 0 && onlyInB.length === 0 && (
        <div className="text-center py-2" style={{ color: "var(--ink-faint)" }}>
          <BL human="Identical file trees" ai="file_tree_diff=none" />
        </div>
      )}
    </div>
  );
}

function ComparePanel({ buildA, buildB }: { buildA: Build; buildB: Build }) {
  const { mode: biMode } = useBilingual();

  const stackA = buildA.stackSummary ?? {};
  const stackB = buildB.stackSummary ?? {};
  const allLayers = Array.from(new Set([...Object.keys(stackA), ...Object.keys(stackB)]));

  const featAArr = buildA.featuresSummary ?? [];
  const featBArr = buildB.featuresSummary ?? [];
  const featA = new Set(featAArr);
  const featB = new Set(featBArr);
  const allFeats = Array.from(new Set([...featAArr, ...featBArr]));

  return (
    <div className="card">
      <div className="flex items-center gap-2 mb-4 font-bold text-sm">
        <GitCompareIcon size={14} />
        <BL human="Build comparison" ai="BUILD_DIFF" />
      </div>

      <div className="grid grid-cols-3 gap-2 text-xs mb-4">
        <div />
        <div
          className="font-bold text-center py-1 rounded-lg"
          style={{ background: "var(--panel-2)" }}
        >
          {buildA.projectName}
        </div>
        <div
          className="font-bold text-center py-1 rounded-lg"
          style={{ background: "var(--panel-2)" }}
        >
          {buildB.projectName}
        </div>
      </div>

      <div className="space-y-1 text-xs mb-4">
        <div className="font-semibold uppercase tracking-wider text-[10px] mb-1" style={{ color: "var(--ink-faint)" }}>
          <BL human="Status" ai="status" />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div style={{ color: "var(--ink-faint)" }}>
            <BL human="Status" ai="status" />
          </div>
          <div
            className="text-center font-semibold"
            style={{ color: STATUS_COLOR[buildA.status] ?? "var(--ink)" }}
          >
            {buildA.status}
          </div>
          <div
            className="text-center font-semibold"
            style={{ color: STATUS_COLOR[buildB.status] ?? "var(--ink)" }}
          >
            {buildB.status}
          </div>
        </div>
      </div>

      <div className="space-y-1 text-xs mb-4">
        <div className="font-semibold uppercase tracking-wider text-[10px] mb-1" style={{ color: "var(--ink-faint)" }}>
          <BL human="Stack" ai="stack_diff" />
        </div>
        {allLayers.map((layer) => {
          const same = stackA[layer] === stackB[layer];
          return (
            <div key={layer} className="grid grid-cols-3 gap-2 items-center">
              <div style={{ color: "var(--ink-faint)" }}>{layer}</div>
              <div
                className="text-center px-1 py-0.5 rounded"
                style={{
                  background: !same ? "rgba(255,208,47,0.15)" : "transparent",
                  fontWeight: !same ? 700 : 400,
                }}
              >
                {stackA[layer] ?? "—"}
              </div>
              <div
                className="text-center px-1 py-0.5 rounded"
                style={{
                  background: !same ? "rgba(255,208,47,0.15)" : "transparent",
                  fontWeight: !same ? 700 : 400,
                }}
              >
                {stackB[layer] ?? "—"}
              </div>
            </div>
          );
        })}
      </div>

      <div className="space-y-1 text-xs mb-4">
        <div className="font-semibold uppercase tracking-wider text-[10px] mb-1" style={{ color: "var(--ink-faint)" }}>
          <BL human="Features" ai="feature_diff" />
        </div>
        {allFeats.map((feat) => {
          const inA = featA.has(feat);
          const inB = featB.has(feat);
          const diff = inA !== inB;
          return (
            <div key={feat} className="grid grid-cols-3 gap-2 items-center">
              <div style={{ color: "var(--ink-faint)" }}>{feat}</div>
              <div
                className="text-center"
                style={{ color: inA ? "var(--success)" : "var(--ink-faint)", fontWeight: diff ? 700 : 400 }}
              >
                {inA ? "✓" : "—"}
              </div>
              <div
                className="text-center"
                style={{ color: inB ? "var(--success)" : "var(--ink-faint)", fontWeight: diff ? 700 : 400 }}
              >
                {inB ? "✓" : "—"}
              </div>
            </div>
          );
        })}
      </div>

      {(buildA.outputFileTree || buildB.outputFileTree) && (
        <div className="space-y-2 text-xs">
          <div className="font-semibold uppercase tracking-wider text-[10px] mb-1" style={{ color: "var(--ink-faint)" }}>
            <BL human="File tree diff" ai="file_tree_diff" />
          </div>
          <FileTreeDiff
            treeA={buildA.outputFileTree ?? []}
            treeB={buildB.outputFileTree ?? []}
            nameA={buildA.projectName}
            nameB={buildB.projectName}
          />
        </div>
      )}
    </div>
  );
}

export default function BuildHistory() {
  const { mode: biMode } = useBilingual();
  const { loadConfig } = useWizard();
  const [, navigate] = useLocation();
  const [selected, setSelected] = useState<number[]>([]);
  const [snapshots] = useState<SummarySnapshot[]>(() => loadSummarySnapshots());
  const [openSnap, setOpenSnap] = useState<SummarySnapshot | null>(null);

  const historyQuery = trpc.forge.history.useQuery({ limit: 50 });

  const rerunMutation = trpc.forge.rerun.useMutation({
    onSuccess: (data) => {
      toast.success("Re-run started");
      navigate(`/`);
    },
    onError: (e) => toast.error(`Re-run failed: ${e.message}`),
  });

  const builds = (historyQuery.data ?? []) as Build[];

  const toggleSelect = (id: number) => {
    setOpenSnap(null);
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1]!, id];
      return [...prev, id];
    });
  };

  const buildA = builds.find((b) => b.id === selected[0]);
  const buildB = builds.find((b) => b.id === selected[1]);

  return (
    <div className="min-h-screen pb-32 animate-fade-in">
      {/* Header */}
      <header
        className="sticky top-0 z-30 px-4 py-4"
        style={{ background: "linear-gradient(180deg, var(--bg) 65%, transparent)" }}
      >
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/">
              <button className="btn-secondary flex items-center gap-1.5 text-xs">
                <ArrowLeftIcon size={12} />
                <BL human="Back" ai="nav=back" />
              </button>
            </Link>
            <div>
              <h1 className="font-bold text-lg tracking-tight">
                <BL human="Build History" ai="BUILD_HISTORY" />
              </h1>
              <p className="text-xs" style={{ color: "var(--ink-faint)" }}>
                <BL
                  human="Select up to 2 builds to compare"
                  ai="ACTION=select_builds_to_compare | MAX=2"
                />
              </p>
            </div>
          </div>
          <Link href="/">
            <button className="btn-yellow text-sm">
              <BL human="New build" ai="action=new_build" />
            </button>
          </Link>
        </div>
      </header>

      <div className="max-w-4xl mx-auto px-4">
        {historyQuery.isLoading && (
          <div className="text-center py-16">
            <div className="text-3xl mb-2">🥪</div>
            <div className="text-sm" style={{ color: "var(--ink-faint)" }}>
              <BL human="Loading history…" ai="LOADING_BUILD_HISTORY" />
            </div>
          </div>
        )}

        {!historyQuery.isLoading && builds.length === 0 && snapshots.length === 0 && (
          <div className="text-center py-16">
            <div className="text-5xl mb-4">📭</div>
            <h2 className="font-bold text-xl mb-2">
              <BL human="No builds yet" ai="BUILD_HISTORY=empty" />
            </h2>
            <p className="text-sm mb-6" style={{ color: "var(--ink-faint)" }}>
              <BL
                human="Start your first build to see it here."
                ai="ACTION=start_first_build"
              />
            </p>
            <Link href="/">
              <button className="btn-yellow">
                <BL human="Make the first Sandwich 🥪" ai="action=start_build" />
              </button>
            </Link>
          </div>
        )}

        {(builds.length > 0 || snapshots.length > 0) && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Build list */}
            <div className="space-y-3">
              {selected.length > 0 && (
                <div
                  className="rounded-xl px-3 py-2 text-xs flex items-center justify-between"
                  style={{ background: "rgba(255,208,47,0.1)", border: "1px solid rgba(255,208,47,0.3)" }}
                >
                  <span>
                    <BL
                      human={`${selected.length}/2 selected for comparison`}
                      ai={`compare_selected=${selected.length}/2`}
                    />
                  </span>
                  <button
                    onClick={() => setSelected([])}
                    className="text-xs"
                    style={{ color: "var(--ink-faint)" }}
                  >
                    <BL human="Clear" ai="action=clear_selection" />
                  </button>
                </div>
              )}
              {snapshots.length > 0 && (
                <div className="mb-4">
                  <div className="text-[10px] font-bold uppercase tracking-wider mb-2" style={{ color: "var(--ink-faint)" }}>
                    Saved summaries
                  </div>
                  <div className="space-y-2">
                    {snapshots.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        className="card w-full text-left"
                        style={openSnap?.id === s.id ? { outline: "2px solid var(--acid)", borderColor: "var(--acid)" } : {}}
                        onClick={() => {
                          setOpenSnap(s);
                          setSelected([]);
                        }}
                      >
                        <div className="font-bold text-sm truncate">{s.projectName}</div>
                        <div className="text-[11px]" style={{ color: "var(--ink-faint)" }}>
                          {s.savedAt ? new Date(s.savedAt).toLocaleString() : ""}
                        </div>
                      </button>
                    ))}
                  </div>
                  {openSnap && (
                    <div className="card mt-2 lg:hidden">
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <div className="font-bold text-sm truncate">{openSnap.projectName}</div>
                        <button
                          className="btn-secondary flex items-center gap-1 text-xs px-2 py-1"
                          onClick={() => downloadMarkdown(openSnap.projectName, openSnap.markdown)}
                        >
                          <DownloadIcon size={12} />
                          <BL human="Download .md" ai="action=download_md" />
                        </button>
                      </div>
                      <pre className="text-xs whitespace-pre-wrap overflow-auto max-h-[50vh]" style={{ fontFamily: "DM Mono, monospace" }}>
                        {openSnap.markdown}
                      </pre>
                    </div>
                  )}
                </div>
              )}
              {builds.map((build) => (
                <BuildCard
                  key={build.id}
                  build={build}
                  selected={selected.includes(build.id)}
                  onSelect={() => toggleSelect(build.id)}
                  onRerun={() => rerunMutation.mutate({ buildId: build.id })}
                  isRerunning={rerunMutation.isPending}
                />
              ))}
            </div>

            {/* Compare / snapshot panel */}
            <div className="lg:sticky lg:top-24 self-start">
              {openSnap ? (
                <div className="card">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="font-bold text-sm truncate">{openSnap.projectName}</div>
                    <button
                      className="btn-secondary flex items-center gap-1 text-xs px-2 py-1"
                      onClick={() => downloadMarkdown(openSnap.projectName, openSnap.markdown)}
                    >
                      <DownloadIcon size={12} />
                      <BL human="Download .md" ai="action=download_md" />
                    </button>
                  </div>
                  <pre className="text-xs whitespace-pre-wrap overflow-auto max-h-[60vh]" style={{ fontFamily: "DM Mono, monospace" }}>
                    {openSnap.markdown}
                  </pre>
                </div>
              ) : buildA && buildB ? (
                <ComparePanel buildA={buildA} buildB={buildB} />
              ) : buildA && selected.length === 1 ? (
                <div className="card">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="font-bold text-sm truncate">{buildA.projectName}</div>
                    <button
                      className="btn-secondary flex items-center gap-1 text-xs px-2 py-1"
                      onClick={() =>
                        downloadMarkdown(
                          buildA.projectName,
                          buildRecordToMarkdown(buildA)
                        )
                      }
                    >
                      <DownloadIcon size={12} />
                      <BL human="Download .md" ai="action=download_md" />
                    </button>
                  </div>
                  <div className="text-xs space-y-1 mb-3" style={{ color: "var(--ink-dim)" }}>
                    <div>Status: {buildA.status}</div>
                    <div>Mode: {buildA.mode}</div>
                  </div>
                  <div className="text-[10px] uppercase tracking-wider mb-1" style={{ color: "var(--ink-faint)" }}>
                    Stack
                  </div>
                  <div className="flex flex-wrap gap-1 mb-3">
                    {buildA.stackSummary && typeof buildA.stackSummary === "object" && !Array.isArray(buildA.stackSummary)
                      ? Object.entries(buildA.stackSummary as Record<string, string>).map(([k, v]) => (
                          <span key={k} className="pill text-xs">{v}</span>
                        ))
                      : <span className="text-xs" style={{ color: "var(--ink-faint)" }}>Not recorded</span>}
                  </div>
                  <pre className="text-[11px] whitespace-pre-wrap overflow-auto max-h-48" style={{ fontFamily: "DM Mono, monospace" }}>
                    {buildRecordToMarkdown(buildA)}
                  </pre>
                </div>
              ) : (
                <div
                  className="rounded-2xl p-8 text-center"
                  style={{
                    border: "2px dashed var(--line)",
                    background: "var(--panel-2)",
                  }}
                >
                  <GitCompareIcon size={32} className="mx-auto mb-3" style={{ color: "var(--ink-faint)" }} />
                  <p className="text-sm font-semibold mb-1">
                    <BL human="Compare builds" ai="BUILD_COMPARE" />
                  </p>
                  <p className="text-xs" style={{ color: "var(--ink-faint)" }}>
                    <BL
                      human="Select 2 builds from the list to see a side-by-side diff of their stack, features, and security findings."
                      ai="SELECT_2_BUILDS | ACTION=diff_stack+features+security"
                    />
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <BilingualToggle />
    </div>
  );
}
