import { useState } from "react";
import { useWizard } from "@/contexts/WizardContext";
import { useBilingual, BL } from "@/contexts/BilingualContext";
import { trpc } from "@/lib/trpc";
import BilingualToggle from "@/components/BilingualToggle";
import {
  CheckCircleIcon,
  ShieldCheckIcon,
  FileTextIcon,
  FolderIcon,
  UsersIcon,
  RefreshCwIcon,
  DownloadIcon,
  ExternalLinkIcon,
  ChevronDownIcon,
  ChevronRightIcon,
} from "lucide-react";
import { Link } from "wouter";

const AGENT_COLORS: Record<string, string> = {
  architect: "#ffd02f",
  security: "#ff9999",
  backend: "#0fbcb0",
  frontend: "#c9b8ff",
  qa: "#ffb454",
  orchestrator: "#a5a8b5",
  system: "#6b6f7e",
};

function FilePreviewModal({
  path,
  content,
  onClose,
}: {
  path: string;
  content: string;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.7)" }}
      onClick={onClose}
    >
      <div
        className="rounded-2xl w-full max-w-2xl max-h-[80vh] flex flex-col"
        style={{ background: "var(--panel)", border: "1px solid var(--line)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between px-4 py-3"
          style={{ borderBottom: "1px solid var(--line)" }}
        >
          <span className="font-mono text-sm font-semibold">{path}</span>
          <button onClick={onClose} className="btn-secondary text-xs px-2 py-1">
            ✕
          </button>
        </div>
        <div className="overflow-auto flex-1 p-4">
          <pre
            className="text-xs leading-relaxed whitespace-pre-wrap"
            style={{ color: "var(--ink-dim)", fontFamily: "DM Mono, monospace" }}
          >
            {content}
          </pre>
        </div>
      </div>
    </div>
  );
}

function HumanDashboard({
  build,
  logs,
}: {
  build: Record<string, unknown>;
  logs: Array<Record<string, unknown>>;
}) {
  const [previewFile, setPreviewFile] = useState<{ path: string; content: string } | null>(null);
  const [expandedSection, setExpandedSection] = useState<string | null>("files");

  const files = (build.outputGeneratedFiles as Record<string, string>) ?? {};
  const fileTree = (build.outputFileTree as string[]) ?? [];
  const secReport = build.securityReport as Record<string, unknown> | null;
  const stackSummary = build.stackSummary as Record<string, string> | null;

  const toggle = (s: string) => setExpandedSection((prev) => (prev === s ? null : s));

  return (
    <div className="space-y-3">
      {previewFile && (
        <FilePreviewModal
          path={previewFile.path}
          content={previewFile.content}
          onClose={() => setPreviewFile(null)}
        />
      )}

      {/* Build state card */}
      <div className="card">
        <div className="flex items-center gap-3 mb-3">
          <CheckCircleIcon size={20} style={{ color: "var(--success)" }} />
          <div>
            <div className="font-bold text-base">Build Complete</div>
            <div className="text-xs" style={{ color: "var(--ink-faint)" }}>
              {build.projectName as string} · {new Date(build.completedAt as string).toLocaleString()}
            </div>
          </div>
        </div>
        {stackSummary && (
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(stackSummary).map(([k, v]) => (
              <span key={k} className="pill text-xs">
                {k}: {v}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Security report */}
      {secReport && (
        <div
          className="card"
          style={{
            borderColor:
              (secReport.report as Record<string, string>)?.riskLevel === "low"
                ? "rgba(0,230,118,0.3)"
                : (secReport.report as Record<string, string>)?.riskLevel === "medium"
                  ? "rgba(255,180,84,0.3)"
                  : "rgba(255,107,91,0.3)",
          }}
        >
          <div className="flex items-center gap-2 mb-2">
            <ShieldCheckIcon size={16} style={{ color: "var(--success)" }} />
            <span className="font-bold text-sm">Security Report</span>
            <span
              className="pill text-xs ml-auto"
              style={{
                background:
                  (secReport.report as Record<string, string>)?.riskLevel === "low"
                    ? "rgba(0,230,118,0.15)"
                    : "rgba(255,180,84,0.15)",
                color:
                  (secReport.report as Record<string, string>)?.riskLevel === "low"
                    ? "var(--success)"
                    : "var(--amber)",
              }}
            >
              Risk: {(secReport.report as Record<string, string>)?.riskLevel ?? "unknown"}
            </span>
          </div>
          <p className="text-xs leading-relaxed" style={{ color: "var(--ink-dim)" }}>
            {(secReport.report as Record<string, string>)?.summary}
          </p>
          {(secReport.warnings as string[])?.length > 0 && (
            <div className="mt-2 space-y-1">
              {(secReport.warnings as string[]).map((w, i) => (
                <div key={i} className="text-xs flex gap-1.5" style={{ color: "var(--amber)" }}>
                  <span>⚠</span>
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Generated files */}
      <div className="card">
        <button
          className="flex items-center justify-between w-full text-left"
          onClick={() => toggle("files")}
        >
          <div className="flex items-center gap-2 font-bold text-sm">
            <FolderIcon size={14} />
            Generated Files ({Object.keys(files).length})
          </div>
          {expandedSection === "files" ? <ChevronDownIcon size={14} /> : <ChevronRightIcon size={14} />}
        </button>
        {expandedSection === "files" && (
          <div className="mt-3 space-y-1">
            {Object.entries(files).map(([path, content]) => (
              <button
                key={path}
                onClick={() => setPreviewFile({ path, content })}
                className="flex items-center gap-2 w-full text-left hover:opacity-80 rounded-lg px-2 py-1.5 transition-opacity"
                style={{ background: "var(--panel-2)" }}
              >
                <FileTextIcon size={11} style={{ color: "var(--ink-faint)" }} />
                <span className="font-mono text-xs flex-1">{path}</span>
                <ExternalLinkIcon size={10} style={{ color: "var(--ink-faint)" }} />
              </button>
            ))}
            {fileTree
              .filter((p) => !files[p])
              .map((path) => (
                <div
                  key={path}
                  className="flex items-center gap-2 px-2 py-1.5 rounded-lg"
                  style={{ background: "var(--panel-2)", opacity: 0.5 }}
                >
                  <FileTextIcon size={11} style={{ color: "var(--ink-faint)" }} />
                  <span className="font-mono text-xs">{path}</span>
                  <span className="text-xs ml-auto" style={{ color: "var(--ink-faint)" }}>
                    stub
                  </span>
                </div>
              ))}
          </div>
        )}
      </div>

      {/* Agent activity */}
      <div className="card">
        <button
          className="flex items-center justify-between w-full text-left"
          onClick={() => toggle("activity")}
        >
          <div className="flex items-center gap-2 font-bold text-sm">
            <UsersIcon size={14} />
            Agent Activity ({logs.length} events)
          </div>
          {expandedSection === "activity" ? <ChevronDownIcon size={14} /> : <ChevronRightIcon size={14} />}
        </button>
        {expandedSection === "activity" && (
          <div className="mt-3 terminal max-h-64">
            {logs.map((log) => (
              <div key={log.id as number} className="flex gap-2 text-xs">
                <span
                  style={{
                    color: AGENT_COLORS[log.agent as string] ?? "var(--ink-faint)",
                    flexShrink: 0,
                    fontWeight: 600,
                  }}
                >
                  [{log.agent as string}]
                </span>
                <span style={{ color: "var(--ink-dim)" }}>{log.messageHuman as string}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function AIDashboard({
  build,
  logs,
}: {
  build: Record<string, unknown>;
  logs: Array<Record<string, unknown>>;
}) {
  const secReport = build.securityReport as Record<string, unknown> | null;
  const report = secReport?.report as Record<string, string> | null;
  const files = (build.outputGeneratedFiles as Record<string, string>) ?? {};
  const fileTree = (build.outputFileTree as string[]) ?? [];
  const stack = build.stackSummary as Record<string, string> | null;
  const features = build.featuresSummary as string[] | null;
  const agents = build.crewSummary as Record<string, boolean> | null;

  const successLogs = logs.filter((l) => l.level === "success");
  const errorLogs = logs.filter((l) => l.level === "error");
  const hitlLogs = logs.filter((l) => l.level === "hitl");

  return (
    <div
      className="terminal p-4 rounded-2xl space-y-2 text-xs"
      style={{ fontFamily: "DM Mono, monospace", maxHeight: "600px", overflowY: "auto" }}
    >
      <div className="text-acid font-bold">## BUILD_OUTPUT_MANIFEST</div>
      <div>project_name={build.projectName as string}</div>
      <div>status={build.status as string}</div>
      <div>mode={build.mode as string}</div>
      <div>completed_at={new Date(build.completedAt as string).toISOString()}</div>
      <div className="mt-2 text-acid font-bold">## STACK_SUMMARY</div>
      {stack &&
        Object.entries(stack).map(([k, v]) => (
          <div key={k}>
            {k}={v}
          </div>
        ))}
      <div className="mt-2 text-acid font-bold">## FEATURE_FLAGS</div>
      {features?.map((f) => (
        <div key={f}>{f}=enabled</div>
      ))}
      <div className="mt-2 text-acid font-bold">## AGENT_CREW</div>
      {agents &&
        Object.entries(agents).map(([k, v]) => (
          <div key={k}>
            {k}={v ? "active" : "inactive"}
          </div>
        ))}
      <div className="mt-2 text-acid font-bold">## SECURITY_REPORT</div>
      <div>risk_level={report?.riskLevel ?? "unknown"}</div>
      <div>approved={String(secReport?.approved ?? false)}</div>
      <div>signed_off={String(secReport?.signedOff ?? false)}</div>
      <div>critical_issues={(secReport?.criticalIssues as string[])?.length ?? 0}</div>
      <div>warnings={(secReport?.warnings as string[])?.length ?? 0}</div>
      <div className="mt-2 text-acid font-bold">## FILE_TREE</div>
      {fileTree.map((f) => (
        <div key={f}>
          {f}={files[f] ? "generated" : "stub"}
        </div>
      ))}
      <div className="mt-2 text-acid font-bold">## AGENT_LOG_SUMMARY</div>
      <div>total_events={logs.length}</div>
      <div>success_events={successLogs.length}</div>
      <div>error_events={errorLogs.length}</div>
      <div>hitl_events={hitlLogs.length}</div>
      <div className="mt-2 text-acid font-bold">## AGENT_EVENTS</div>
      {logs.map((log) => (
        <div key={log.id as number} style={{ color: AGENT_COLORS[log.agent as string] ?? "var(--ink-faint)" }}>
          [{log.agent as string}][{log.stage as string}][{log.level as string}]{" "}
          {log.messageAI as string ?? log.messageHuman as string}
        </div>
      ))}
    </div>
  );
}

export default function Step7Done() {
  const { activeBuildId, config, resetWizard: reset } = useWizard();
  const { mode: biMode } = useBilingual();
  const [dashView, setDashView] = useState<"human" | "ai">("human");

  const buildQuery = trpc.forge.get.useQuery(
    { buildId: activeBuildId ?? 0 },
    { enabled: !!activeBuildId }
  );

  const rerunMutation = trpc.forge.rerun.useMutation({
    onSuccess: (data) => {
      window.location.href = `/build/${data.buildId}`;
    },
  });

  if (buildQuery.isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="text-4xl mb-3">🥪</div>
          <div className="font-bold text-lg">
            <BL human="Loading output…" ai="LOADING_BUILD_OUTPUT" />
          </div>
        </div>
      </div>
    );
  }

  if (!buildQuery.data) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="text-4xl mb-3">⚠️</div>
          <div className="font-bold text-lg">
            <BL human="Build not found" ai="BUILD_NOT_FOUND" />
          </div>
          <button onClick={reset} className="btn-secondary mt-4">
            <BL human="Start over" ai="action=reset_wizard" />
          </button>
        </div>
      </div>
    );
  }

  const { build, logs } = buildQuery.data;

  return (
    <div className="min-h-screen pb-32 animate-fade-in">
      {/* Header */}
      <header
        className="sticky top-0 z-30 px-4 py-4"
        style={{ background: "linear-gradient(180deg, var(--bg) 65%, transparent)" }}
      >
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center font-bold text-lg"
              style={{ background: "var(--acid)", color: "var(--ink)", boxShadow: "var(--shadow-acid)" }}
            >
              S
            </div>
            <div>
              <div className="font-bold text-base tracking-tight">
                <BL human="Sandwich" ai="sandwich_forge" />
              </div>
              <div className="text-xs" style={{ color: "var(--success)" }}>
                <BL human="Build complete 🥪" ai="STATUS=done" />
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => rerunMutation.mutate({ buildId: activeBuildId! })}
              disabled={rerunMutation.isPending}
              className="btn-secondary flex items-center gap-1.5 text-xs disabled:opacity-60"
            >
              <RefreshCwIcon size={12} />
              <BL human="Re-run" ai="action=rerun_build" />
            </button>
            <Link href="/history">
              <button className="btn-secondary flex items-center gap-1.5 text-xs">
                <BL human="History" ai="nav=build_history" />
              </button>
            </Link>
            <button onClick={reset} className="btn-yellow flex items-center gap-1.5 text-xs">
              <BL human="New build" ai="action=new_build" />
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-3xl mx-auto px-4">
        {/* Hero */}
        <div className="text-center py-8 mb-6">
          <div className="text-6xl mb-3">🥪</div>
          <h1 className="text-3xl font-bold tracking-tight mb-2" style={{ letterSpacing: "-0.03em" }}>
            <BL human={`${config.projectName} is ready`} ai={`BUILD_DONE | project=${config.projectName}`} />
          </h1>
          <p className="text-sm" style={{ color: "var(--ink-faint)" }}>
            <BL
              human="Your agentic boilerplate has been generated. Review the output below."
              ai="OUTPUT_READY | ACTION=review_generated_output"
            />
          </p>
        </div>

        {/* Dashboard toggle */}
        <div
          className="flex rounded-xl p-1 mb-4 gap-1"
          style={{ background: "var(--panel-2)", border: "1px solid var(--line)" }}
        >
          <button
            onClick={() => setDashView("human")}
            className={`flex-1 rounded-lg py-2 text-sm font-semibold transition-all ${dashView === "human" ? "bg-white text-ink shadow-sm" : ""}`}
            style={dashView === "human" ? { background: "var(--panel)", color: "var(--ink)" } : { color: "var(--ink-faint)" }}
          >
            <BL human="👤 Human view" ai="view=human" />
          </button>
          <button
            onClick={() => setDashView("ai")}
            className={`flex-1 rounded-lg py-2 text-sm font-semibold transition-all`}
            style={
              dashView === "ai"
                ? { background: "var(--acid)", color: "var(--ink)" }
                : { color: "var(--ink-faint)" }
            }
          >
            <BL human="🤖 AI / Agent view" ai="view=ai_machine_readable" />
          </button>
        </div>

        {/* Dashboard content */}
        {dashView === "human" ? (
          <HumanDashboard
            build={build as unknown as Record<string, unknown>}
            logs={logs as unknown as Array<Record<string, unknown>>}
          />
        ) : (
          <AIDashboard
            build={build as unknown as Record<string, unknown>}
            logs={logs as unknown as Array<Record<string, unknown>>}
          />
        )}
      </div>

      <BilingualToggle />
    </div>
  );
}
