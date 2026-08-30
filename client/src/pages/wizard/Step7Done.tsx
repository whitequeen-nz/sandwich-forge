import { useState, useEffect } from "react";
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
  GithubIcon,
  Loader2Icon,
  KeyIcon,
  AlertTriangleIcon,
  ZapIcon,
} from "lucide-react";
import { Link } from "wouter";
import { toast } from "sonner";

const AGENT_COLORS: Record<string, string> = {
  architect: "#ffd02f",
  security: "#ff9999",
  backend: "#0fbcb0",
  frontend: "#c9b8ff",
  devops: "#4ade80",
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

function VersionFlexReport({
  logs,
  config,
}: {
  logs: Array<Record<string, unknown>>;
  config: { compatibility?: { targetRuntime?: string; minBrowserSupport?: string; legacyMode?: boolean } } & Record<string, unknown>;
}) {
  const { mode: biMode } = useBilingual();
  // Extract version-flex log lines — these are logged by the orchestrator with stage=version-flex
  const versionFlexLogs = logs.filter(
    (l) =>
      (l.stage as string)?.startsWith("version-flex") ||
      (l.messageHuman as string)?.toLowerCase().includes("downgrad") ||
      (l.messageHuman as string)?.toLowerCase().includes("compat") ||
      (l.messageHuman as string)?.toLowerCase().includes("version matrix") ||
      (l.messageHuman as string)?.toLowerCase().includes("lts") ||
      (l.messageHuman as string)?.toLowerCase().includes("legacy")
  );

  // Use the typed compatibility field from the typed config prop
  const typedConfig = config as { compatibility?: { targetRuntime?: string; minBrowserSupport?: string; legacyMode?: boolean } };
  const compat = typedConfig.compatibility;
  const hasConstraints =
    compat &&
    (compat.targetRuntime || compat.minBrowserSupport || compat.legacyMode);

  return (
    <div className="space-y-4">
      {/* Compatibility constraints summary */}
      <div
        className="rounded-2xl p-4"
        style={{ background: "var(--panel)", border: "1px solid var(--line)" }}
      >
        <div className="font-bold text-sm mb-3" style={{ color: "var(--amber, #ffb454)" }}>
          <BL human="🔧 Compatibility Constraints" ai="COMPAT_CONSTRAINTS" />
        </div>
        {hasConstraints ? (
          <div className="space-y-1.5 text-sm">
            {compat?.targetRuntime && (
              <div className="flex gap-2">
                <span style={{ color: "var(--ink-faint)", minWidth: 140 }}>
                  <BL human="Target runtime" ai="target_runtime" />
                </span>
                <span style={{ fontFamily: "DM Mono, monospace", color: "var(--ink)" }}>
                  {compat.targetRuntime}
                </span>
              </div>
            )}
            {compat?.minBrowserSupport && (
              <div className="flex gap-2">
                <span style={{ color: "var(--ink-faint)", minWidth: 140 }}>
                  <BL human="Min browser" ai="min_browser" />
                </span>
                <span style={{ fontFamily: "DM Mono, monospace", color: "var(--ink)" }}>
                  {compat.minBrowserSupport}
                </span>
              </div>
            )}
            {compat?.legacyMode && (
              <div className="flex gap-2">
                <span style={{ color: "var(--ink-faint)", minWidth: 140 }}>
                  <BL human="Legacy mode" ai="legacy_mode" />
                </span>
                <span
                  className="pill text-xs"
                  style={{ background: "rgba(255,180,84,0.15)", color: "var(--amber, #ffb454)" }}
                >
                  <BL human="Enabled" ai="enabled" />
                </span>
              </div>
            )}
          </div>
        ) : (
          <p style={{ color: "var(--ink-faint)", fontSize: "13px" }}>
            <BL
              human="No compatibility constraints were set — agents used latest stable versions."
              ai="COMPAT=none | strategy=latest_stable"
            />
          </p>
        )}
      </div>

      {/* Version flex decisions */}
      <div
        className="rounded-2xl p-4"
        style={{ background: "var(--panel)", border: "1px solid var(--line)" }}
      >
        <div className="font-bold text-sm mb-3" style={{ color: "var(--amber, #ffb454)" }}>
          <BL
            human={`📝 Version Decisions (${versionFlexLogs.length} adjustments)`}
            ai={`VERSION_DECISIONS | count=${versionFlexLogs.length}`}
          />
        </div>
        {versionFlexLogs.length === 0 ? (
          <p style={{ color: "var(--ink-faint)", fontSize: "13px" }}>
            <BL
              human="No version adjustments were made — all packages resolved to latest stable."
              ai="VERSION_FLEX=none | all_packages=latest_stable"
            />
          </p>
        ) : (
          <div className="space-y-2">
            {versionFlexLogs.map((log, i) => (
              <div
                key={i}
                className="flex gap-3 text-sm rounded-xl p-3"
                style={{ background: "var(--panel-2)", border: "1px solid var(--line)" }}
              >
                <span
                  className="w-5 h-5 rounded-full flex items-center justify-center text-xs flex-none mt-0.5"
                  style={{ background: "rgba(255,180,84,0.2)", color: "var(--amber, #ffb454)" }}
                >
                  ⇳
                </span>
                <div className="flex-1 min-w-0">
                  <div style={{ color: "var(--ink)" }}>
                    {biMode === "ai"
                      ? (log.messageAI as string ?? log.messageHuman as string)
                      : (log.messageHuman as string)}
                  </div>
                  <div className="flex gap-2 mt-1">
                    <span
                      className="pill text-xs"
                      style={{ background: "rgba(255,180,84,0.1)", color: "var(--amber, #ffb454)" }}
                    >
                      {log.agent as string}
                    </span>
                    <span style={{ color: "var(--ink-faint)", fontSize: "11px" }}>
                      {log.stage as string}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Portability note */}
      <div
        className="rounded-2xl p-4 text-xs"
        style={{
          background: "rgba(255,180,84,0.05)",
          border: "1px solid rgba(255,180,84,0.2)",
          fontFamily: "DM Mono, monospace",
          color: "var(--amber, #ffb454)",
          lineHeight: 1.7,
        }}
      >
        <BL
          human="Version decisions are driven by the Architect agent and cross-checked by the Security agent. Set compatibility constraints on the Mode screen to influence future builds."
          ai="VERSION_FLEX_ENGINE=architect+security | ADJUST_VIA=mode_screen.compatibility_constraints"
        />
      </div>
    </div>
  );
}

interface RecoveryReportData {
  totalErrors: number;
  resolvedErrors: number;
  quarantinedStages: string[];
  fallbackSubstitutions: Array<{ original: string; fallback: string; stage: string }>;
  hitlEscalations: Array<{ stage: string; errorMessage: string }>;
  hasUnrecoverableErrors: boolean;
  summary: string;
}

function RecoveryReportView({ report }: { report: RecoveryReportData | null }) {
  const { mode: biMode } = useBilingual();
  if (!report) return (
    <div className="text-center py-8" style={{ color: "var(--ink-faint)" }}>
      <BL human="No recovery data available" ai="recovery_report=null" />
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Summary banner */}
      <div
        className="rounded-2xl p-4"
        style={{
          background: report.hasUnrecoverableErrors
            ? "rgba(255,107,107,0.08)"
            : "rgba(0,230,118,0.08)",
          border: `1px solid ${report.hasUnrecoverableErrors ? "rgba(255,107,107,0.3)" : "rgba(0,230,118,0.3)"}`,
        }}
      >
        <div className="flex items-center gap-2 mb-1">
          <AlertTriangleIcon size={14} style={{ color: report.hasUnrecoverableErrors ? "var(--coral-dark, #ff6b6b)" : "var(--success)" }} />
          <span className="font-bold text-sm">
            <BL
              human={report.hasUnrecoverableErrors ? "Build had unrecoverable errors" : "Build completed with auto-recovery"}
              ai={`recovery_status=${report.hasUnrecoverableErrors ? "unrecoverable" : "auto_resolved"}`}
            />
          </span>
        </div>
        <p className="text-xs" style={{ color: "var(--ink-dim)" }}>{report.summary}</p>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: biMode === "ai" ? "total_errors" : "Total errors", value: report.totalErrors, color: "var(--coral-dark, #ff6b6b)" },
          { label: biMode === "ai" ? "auto_resolved" : "Auto-resolved", value: report.resolvedErrors, color: "var(--success)" },
          { label: biMode === "ai" ? "quarantined" : "Quarantined", value: report.quarantinedStages.length, color: "var(--amber, #ffb454)" },
        ].map(({ label, value, color }) => (
          <div key={label} className="card text-center">
            <div className="text-2xl font-extrabold" style={{ color }}>{value}</div>
            <div className="text-xs mt-0.5" style={{ color: "var(--ink-faint)" }}>{label}</div>
          </div>
        ))}
      </div>

      {/* Fallback substitutions */}
      {report.fallbackSubstitutions.length > 0 && (
        <div className="card space-y-2">
          <div className="font-bold text-xs uppercase tracking-wider" style={{ color: "var(--ink-faint)" }}>
            <BL human="Package substitutions" ai="fallback_substitutions" />
          </div>
          {report.fallbackSubstitutions.map((s, i) => (
            <div key={i} className="flex items-center gap-2 text-xs font-mono">
              <span style={{ color: "var(--coral-dark, #ff6b6b)" }}>{s.original}</span>
              <ZapIcon size={10} style={{ color: "var(--acid)" }} />
              <span style={{ color: "var(--success)" }}>{s.fallback}</span>
              <span className="pill text-[10px]">{s.stage}</span>
            </div>
          ))}
        </div>
      )}

      {/* Quarantined stages */}
      {report.quarantinedStages.length > 0 && (
        <div className="card space-y-2">
          <div className="font-bold text-xs uppercase tracking-wider" style={{ color: "var(--ink-faint)" }}>
            <BL human="Quarantined stages" ai="quarantined_stages" />
          </div>
          {report.quarantinedStages.map((s) => (
            <div key={s} className="flex items-center gap-2 text-xs">
              <AlertTriangleIcon size={12} style={{ color: "var(--amber, #ffb454)" }} />
              <span className="font-mono font-bold">{s}</span>
              <span style={{ color: "var(--ink-faint)" }}>
                <BL human="— fallback output used, manual review recommended" ai="resolution=fallback | action=manual_review" />
              </span>
            </div>
          ))}
        </div>
      )}

      {/* HITL escalations */}
      {report.hitlEscalations.length > 0 && (
        <div className="card space-y-2">
          <div className="font-bold text-xs uppercase tracking-wider" style={{ color: "var(--ink-faint)" }}>
            <BL human="HITL escalations" ai="hitl_escalations" />
          </div>
          {report.hitlEscalations.map((e, i) => (
            <div key={i} className="rounded-xl p-3 text-xs" style={{ background: "rgba(255,107,107,0.06)", border: "1px solid rgba(255,107,107,0.2)" }}>
              <div className="font-bold mb-1">{e.stage}</div>
              <div style={{ color: "var(--ink-dim)" }}>{e.errorMessage}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Step7Done() {
  const { activeBuildId, config, resetWizard: reset } = useWizard();
  const { mode: biMode } = useBilingual();
  const [dashView, setDashView] = useState<"human" | "ai" | "versionflex">("human");

  const buildQuery = trpc.forge.get.useQuery(
    { buildId: activeBuildId ?? 0 },
    { enabled: !!activeBuildId }
  );

  const [repoUrl, setRepoUrl] = useState<string | null>(null);
  const [showRepoModal, setShowRepoModal] = useState(false);
  const [repoName, setRepoName] = useState("");
  const [repoPrivate, setRepoPrivate] = useState(true);
  const [githubToken, setGithubToken] = useState<string>(
    () => sessionStorage.getItem("sandwich_github_pat") ?? ""
  );
  const [showTokenInput, setShowTokenInput] = useState(false);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [repoOwner, setRepoOwner] = useState<string>("");
  // Track whether the token has been "connected" (passed format check and user info loaded)
  const [tokenConnected, setTokenConnected] = useState(false);

  // Validate GitHub PAT format: classic (ghp_), fine-grained (github_pat_), or OAuth (gho_)
  const validateToken = (token: string): string | null => {
    if (!token.trim()) return "Token is required";
    const trimmed = token.trim();
    if (
      !trimmed.startsWith("ghp_") &&
      !trimmed.startsWith("github_pat_") &&
      !trimmed.startsWith("gho_") &&
      !trimmed.startsWith("ghs_")
    ) {
      return "Token must start with ghp_, github_pat_, gho_, or ghs_";
    }
    if (trimmed.length < 20) return "Token looks too short — check for truncation";
    return null;
  };

  const isTokenValid = githubToken.trim() === "" || validateToken(githubToken) === null;

  // Fetch GitHub user + orgs once token format is valid
  const githubUserQuery = trpc.forge.githubUser.useQuery(
    { token: githubToken },
    {
      enabled: isTokenValid && githubToken.trim().length > 0,
      retry: false,
    }
  );

  // React to query result changes
  useEffect(() => {
    if (githubUserQuery.data) {
      setTokenConnected(true);
      if (!repoOwner) setRepoOwner(githubUserQuery.data.user.login);
    }
    if (githubUserQuery.error) {
      setTokenConnected(false);
      setTokenError("Token is invalid or lacks repo scope");
    }
  }, [githubUserQuery.data, githubUserQuery.error]);

  const rerunMutation = trpc.forge.rerun.useMutation({
    onSuccess: (data) => {
      window.location.href = `/build/${data.buildId}`;
    },
  });

  const createRepoMutation = trpc.forge.createRepo.useMutation({
    onSuccess: (data) => {
      setRepoUrl(data.repoUrl);
      setShowRepoModal(false);
      toast.success(data.alreadyExisted ? "Repo already exists" : "Repository created!");
    },
    onError: (e) => {
      if (e.message.includes("GITHUB_TOKEN")) {
        // Prompt user for a PAT instead of showing a plain error
        setShowTokenInput(true);
      } else {
        toast.error(`Repo creation failed: ${e.message}`);
      }
    },
  });

  // Sync repo URL from build data
  useEffect(() => {
    const build = buildQuery.data?.build as Record<string, unknown> | undefined;
    if (build?.outputRepoUrl) setRepoUrl(build.outputRepoUrl as string);
  }, [buildQuery.data]);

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
  const outputFiles = build ? (build as Record<string, unknown>).outputGeneratedFiles as Record<string, string> | null : null;
  const recoveryReport = outputFiles?._recovery_report
    ? (() => { try { return JSON.parse(outputFiles._recovery_report); } catch { return null; } })()
    : null;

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
            {repoUrl ? (
              <a
                href={repoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary flex items-center gap-1.5 text-xs"
                style={{ color: "var(--acid)" }}
              >
                <GithubIcon size={12} />
                <BL human="Open Repo" ai="action=open_github_repo" />
              </a>
            ) : (
              <button
                onClick={() => setShowRepoModal(true)}
                className="btn-secondary flex items-center gap-1.5 text-xs"
              >
                <GithubIcon size={12} />
                <BL human="Create Repo" ai="action=create_github_repo" />
              </button>
            )}
            {(build?.status === "done" || build?.status === "finalizing") && (
              <a
                href={`/api/download/${activeBuildId}`}
                download
                className="btn-secondary flex items-center gap-1.5 text-xs"
                style={{ color: "#fff", borderColor: "#555" }}
              >
                <DownloadIcon size={12} />
                <BL human="Download ZIP" ai="action=download_build_zip" />
              </a>
            )}
            <Link href="/history">
              <button className="btn-secondary flex items-center gap-1.5 text-xs">
                <BL human="History" ai="nav=build_history" />
              </button>
            </Link>
            <button onClick={reset} className="btn-yellow flex items-center gap-1.5 text-xs">
              <BL human="New build" ai="action=new_build" />
            </button>
          </div>

          {/* GitHub Repo Creation Modal */}
          {showRepoModal && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4"
              style={{ background: "rgba(0,0,0,0.75)" }}
              onClick={() => setShowRepoModal(false)}
            >
              <div
                className="rounded-2xl w-full max-w-md p-6 flex flex-col gap-5"
                style={{ background: "var(--panel)", border: "1px solid var(--line)", boxShadow: "0 24px 64px rgba(0,0,0,0.4)" }}
                onClick={(e) => e.stopPropagation()}
              >
                {/* Header */}
                <div className="flex items-center gap-2.5">
                  <GithubIcon size={20} style={{ color: "var(--acid)" }} />
                  <h3 className="font-bold text-base">
                    <BL human="Create GitHub Repository" ai="ACTION=create_github_repo" />
                  </h3>
                </div>

                {/* ── Token / Connect section ── */}
                <div className="flex flex-col gap-2">
                  <label className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: tokenConnected ? "var(--success)" : "var(--amber, #ffb454)" }}>
                    <KeyIcon size={12} />
                    <BL human={tokenConnected ? "GitHub connected" : "Connect GitHub"} ai={`field=github_pat | connected=${tokenConnected}`} />
                    {githubUserQuery.isFetching && <Loader2Icon size={11} className="animate-spin" style={{ color: "var(--ink-faint)" }} />}
                  </label>

                  {tokenConnected && githubUserQuery.data ? (
                    /* Connected identity pill */
                    <div
                      className="flex items-center justify-between rounded-xl px-3 py-2"
                      style={{ background: "rgba(0,230,118,0.08)", border: "1px solid rgba(0,230,118,0.25)" }}
                    >
                      <div className="flex items-center gap-2">
                        <img
                          src={githubUserQuery.data.user.avatarUrl}
                          alt={githubUserQuery.data.user.login}
                          className="w-6 h-6 rounded-full"
                        />
                        <div>
                          <div className="text-xs font-bold" style={{ color: "var(--success)" }}>
                            @{githubUserQuery.data.user.login}
                          </div>
                          {githubUserQuery.data.user.name && (
                            <div className="text-[10px]" style={{ color: "var(--ink-faint)" }}>{githubUserQuery.data.user.name}</div>
                          )}
                        </div>
                      </div>
                      <button
                        className="text-[10px] font-semibold"
                        style={{ color: "var(--ink-faint)" }}
                        onClick={() => {
                          setGithubToken("");
                          setTokenConnected(false);
                          setRepoOwner("");
                          sessionStorage.removeItem("sandwich_github_pat");
                        }}
                      >
                        <BL human="Change" ai="action=change_token" />
                      </button>
                    </div>
                  ) : (
                    /* Token input */
                    <>
                      <input
                        type="password"
                        className="w-full rounded-lg px-3 py-2 text-sm font-mono transition-all"
                        style={{
                          background: "var(--bg)",
                          border: `1px solid ${tokenError ? "var(--coral-dark, #ff6b6b)" : githubToken && isTokenValid ? "var(--success)" : "var(--amber, #ffb454)"}`,
                          color: "var(--ink)",
                          outline: "none",
                        }}
                        placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
                        value={githubToken}
                        onChange={(e) => {
                          const val = e.target.value;
                          setGithubToken(val);
                          setTokenConnected(false);
                          setRepoOwner("");
                          if (val) {
                            setTokenError(validateToken(val));
                            sessionStorage.setItem("sandwich_github_pat", val);
                          } else {
                            setTokenError(null);
                            sessionStorage.removeItem("sandwich_github_pat");
                          }
                        }}
                        autoFocus={showTokenInput}
                      />
                      {tokenError && (
                        <p className="text-xs flex items-center gap-1" style={{ color: "var(--coral-dark, #ff6b6b)" }}>
                          <AlertTriangleIcon size={11} />{tokenError}
                        </p>
                      )}
                      {githubToken && isTokenValid && !tokenError && !githubUserQuery.isFetching && (
                        <p className="text-xs flex items-center gap-1" style={{ color: "var(--success)" }}>
                          <CheckCircleIcon size={11} />
                          <BL human="Token format looks valid — verifying with GitHub…" ai="token_format=valid | status=verifying" />
                        </p>
                      )}
                      <p className="text-[10px]" style={{ color: "var(--ink-faint)" }}>
                        <BL
                          human="Needs repo scope. Stored in session only, never sent to our servers."
                          ai="TOKEN_SCOPE=repo | STORAGE=session_only"
                        />
                      </p>
                    </>
                  )}
                </div>

                {/* ── Repo name ── */}
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-semibold" style={{ color: "var(--ink-dim)" }}>
                    <BL human="Repository name" ai="field=repo_name" />
                  </label>
                  <input
                    className="w-full rounded-lg px-3 py-2 text-sm font-mono"
                    style={{ background: "var(--bg)", border: "1px solid var(--line)", color: "var(--ink)" }}
                    placeholder={config.projectName.toLowerCase().replace(/\s+/g, "-")}
                    value={repoName}
                    onChange={(e) => setRepoName(e.target.value)}
                  />
                  {repoName && (
                    <p className="text-[10px] font-mono" style={{ color: "var(--ink-faint)" }}>
                      {repoOwner || "<owner>"}/{repoName || config.projectName.toLowerCase().replace(/\s+/g, "-")}
                    </p>
                  )}
                </div>

                {/* ── Owner selector ── */}
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-semibold" style={{ color: "var(--ink-dim)" }}>
                    <BL human="Owner" ai="field=repo_owner" />
                  </label>
                  {tokenConnected && githubUserQuery.data ? (
                    <select
                      value={repoOwner}
                      onChange={(e) => setRepoOwner(e.target.value)}
                      className="w-full rounded-lg px-3 py-2 text-sm"
                      style={{ background: "var(--bg)", border: "1px solid var(--line)", color: "var(--ink)" }}
                    >
                      <option value={githubUserQuery.data.user.login}>
                        @{githubUserQuery.data.user.login} (personal)
                      </option>
                      {githubUserQuery.data.orgs.map((org) => (
                        <option key={org.login} value={org.login}>
                          {org.login} (org)
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      className="w-full rounded-lg px-3 py-2 text-sm font-mono"
                      style={{ background: "var(--bg)", border: "1px solid var(--line)", color: "var(--ink-faint)" }}
                      placeholder="Connect GitHub to select owner"
                      value={repoOwner}
                      onChange={(e) => setRepoOwner(e.target.value)}
                    />
                  )}
                </div>

                {/* ── Visibility ── */}
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={repoPrivate}
                    onChange={(e) => setRepoPrivate(e.target.checked)}
                    className="rounded"
                  />
                  <span className="text-sm" style={{ color: "var(--ink-dim)" }}>
                    <BL human="Private repository" ai="visibility=private" />
                  </span>
                </label>

                {/* ── Preview path ── */}
                {(repoOwner || githubUserQuery.data?.user.login) && (
                  <div
                    className="rounded-xl px-3 py-2 text-xs font-mono"
                    style={{ background: "var(--bg)", border: "1px solid var(--line)", color: "var(--ink-faint)" }}
                  >
                    github.com/<span style={{ color: "var(--acid)" }}>{repoOwner || githubUserQuery.data?.user.login}</span>/<span style={{ color: "var(--acid)" }}>{repoName || config.projectName.toLowerCase().replace(/\s+/g, "-")}</span>
                  </div>
                )}

                {/* ── Actions ── */}
                <div className="flex gap-2">
                  <button
                    onClick={() => setShowRepoModal(false)}
                    className="btn-secondary flex-1 text-sm"
                  >
                    <BL human="Cancel" ai="action=cancel" />
                  </button>
                  <button
                    onClick={() => {
                      if (githubToken) {
                        const err = validateToken(githubToken);
                        if (err) { setTokenError(err); return; }
                      }
                      createRepoMutation.mutate({
                        buildId: activeBuildId!,
                        repoName: repoName || undefined,
                        isPrivate: repoPrivate,
                        githubToken: githubToken || undefined,
                        repoOwner: repoOwner || undefined,
                      });
                    }}
                    disabled={createRepoMutation.isPending || !!tokenError || githubUserQuery.isFetching}
                    className="btn-yellow flex-1 text-sm flex items-center justify-center gap-1.5 disabled:opacity-60"
                  >
                    {createRepoMutation.isPending ? (
                      <>
                        <Loader2Icon size={14} className="animate-spin" />
                        <BL human="Creating repo…" ai="status=creating_repo" />
                      </>
                    ) : (
                      <>
                        <GithubIcon size={14} />
                        <BL human="Create" ai="action=confirm_create_repo" />
                      </>
                    )}
                  </button>
                </div>

                {!tokenConnected && !githubToken && (
                  <p className="text-[10px] text-center" style={{ color: "var(--ink-faint)" }}>
                    <BL
                      human="No token? Uses GITHUB_TOKEN env var if set on the server."
                      ai="FALLBACK=GITHUB_TOKEN_ENV | ADAPTER=server/adapters/github.ts"
                    />
                  </p>
                )}
              </div>
            </div>
          )}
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
            className={`flex-1 rounded-lg py-2 text-sm font-semibold transition-all`}
            style={dashView === "human" ? { background: "var(--panel)", color: "var(--ink)" } : { color: "var(--ink-faint)" }}
          >
            <BL human="👤 Human" ai="view=human" />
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
            <BL human="🤖 AI" ai="view=ai" />
          </button>
          <button
            onClick={() => setDashView("versionflex")}
            className={`flex-1 rounded-lg py-2 text-sm font-semibold transition-all`}
            style={
              dashView === "versionflex"
                ? { background: "var(--amber, #ffb454)", color: "#000" }
                : { color: "var(--ink-faint)" }
            }
          >
            <BL human="🔧 Versions" ai="view=version_flex" />
          </button>
          {recoveryReport && (
            <button
              onClick={() => setDashView("recovery" as typeof dashView)}
              className={`flex-1 rounded-lg py-2 text-sm font-semibold transition-all`}
              style={
                dashView === ("recovery" as typeof dashView)
                  ? { background: "var(--coral-dark, #ff6b6b)", color: "#fff" }
                  : { color: "var(--coral-dark, #ff6b6b)" }
              }
            >
              <BL human="⚠️ Recovery" ai="view=recovery_report" />
            </button>
          )}
        </div>

        {/* Dashboard content */}
        {dashView === "human" ? (
          <HumanDashboard
            build={build as unknown as Record<string, unknown>}
            logs={logs as unknown as Array<Record<string, unknown>>}
          />
        ) : dashView === "ai" ? (
          <AIDashboard
            build={build as unknown as Record<string, unknown>}
            logs={logs as unknown as Array<Record<string, unknown>>}
          />
        ) : dashView === ("recovery" as typeof dashView) ? (
          <RecoveryReportView report={recoveryReport} />
        ) : (
          <VersionFlexReport
            logs={logs as unknown as Array<Record<string, unknown>>}
            config={config as unknown as Record<string, unknown>}
          />
        )}
      </div>

      <BilingualToggle />
    </div>
  );
}
