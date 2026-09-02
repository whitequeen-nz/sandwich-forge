import { useEffect, useRef, useState, useCallback } from "react";
import { useWizard } from "@/contexts/WizardContext";
import { useBilingual, BL } from "@/contexts/BilingualContext";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { BUILD_STAGES } from "@/lib/wizardData";
import BilingualToggle from "@/components/BilingualToggle";
import AppMenu from "@/components/AppMenu";
import {
  CheckIcon,
  ClockIcon,
  AlertTriangleIcon,
  UserCheckIcon,
  XCircleIcon,
  PlayIcon,
  PauseIcon,
  PinIcon,
  SquareIcon,
  HomeIcon,
} from "lucide-react";
import { toast } from "sonner";
import { saveSummarySnapshot, wizardConfigToMarkdown } from "@/lib/recipeSummary";

type BuildStatus =
  | "queued"
  | "planning"
  | "scaffolding"
  | "securing"
  | "backend"
  | "frontend"
  | "devops"
  | "verifying"
  | "human-gate"
  | "finalizing"
  | "done"
  | "failed";

interface LogEntry {
  id: number;
  agent: string;
  stage: string;
  level: string;
  messageHuman: string;
  messageAI: string | null;
  createdAt: Date;
}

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

const AGENT_LABELS: Record<string, { human: string; ai: string }> = {
  architect: { human: "Architect", ai: "agent_architect" },
  security: { human: "Security", ai: "agent_security" },
  backend: { human: "Backend Eng", ai: "agent_backend" },
  frontend: { human: "Frontend Eng", ai: "agent_frontend" },
  devops: { human: "DevOps", ai: "agent_devops" },
  qa: { human: "QA / Reviewer", ai: "agent_qa" },
  orchestrator: { human: "Orchestrator", ai: "orchestrator" },
  system: { human: "System", ai: "system" },
};

const STATUS_TO_STAGE_IDX: Record<BuildStatus, number> = {
  queued: -1,
  planning: 0,
  scaffolding: 1,
  securing: 2,
  backend: 3,
  frontend: 4,
  devops: 5,
  verifying: 6,
  "human-gate": 7,
  finalizing: 8,
  done: 8,
  failed: -1,
};

function stageProgress(status: BuildStatus): number {
  if (status === "done") return 100;
  if (status === "failed") return 0;
  const idx = STATUS_TO_STAGE_IDX[status];
  if (idx < 0) return 0;
  return Math.round(((idx + 1) / BUILD_STAGES.length) * 100);
}

export default function Step6Build() {
  const { activeBuildId, next, config, goHome } = useWizard();
  const [, setLocation] = useLocation();
  const { mode: biMode } = useBilingual();
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [buildStatus, setBuildStatus] = useState<BuildStatus>("queued");
  const [paused, setPaused] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const [hitlReason, setHitlReason] = useState<string>("");
  const [rejectReason, setRejectReason] = useState("");
  const [showRejectInput, setShowRejectInput] = useState(false);
  const terminalRef = useRef<HTMLDivElement>(null);
  const sseRef = useRef<EventSource | null>(null);
  const nextRef = useRef(next);
  useEffect(() => { nextRef.current = next; }, [next]);

  // Refresh / reopen: if this build already finished, leave the live log for Done
  useEffect(() => {
    if (!activeBuildId) return;
    let cancelled = false;
    const check = async () => {
      try {
        const res = await fetch(`/api/trpc/forge.get?input=${encodeURIComponent(JSON.stringify({ buildId: activeBuildId }))}`);
        if (!res.ok || cancelled) return;
        const json = await res.json() as { result?: { data?: { build?: { status?: BuildStatus } } } };
        if (json?.result?.data?.build?.status === "done") {
          setBuildStatus("done");
          setTimeout(() => { if (!cancelled) nextRef.current(); }, 400);
        }
      } catch {
        /* ignore */
      }
    };
    void check();
    return () => { cancelled = true; };
  }, [activeBuildId]);

  // ── SSE streaming — replaces polling ─────────────────────────────────────
  useEffect(() => {
    if (!activeBuildId) return;

    // Close any existing connection
    sseRef.current?.close();

    const es = new EventSource(`/api/builds/${activeBuildId}/stream`);
    sseRef.current = es;

    es.addEventListener("log", (e: MessageEvent) => {
      try {
        const log = JSON.parse(e.data) as LogEntry;
        setLogs((prev) => {
          // Deduplicate by id
          if (prev.some((l) => l.id === log.id)) return prev;
          return [...prev, log];
        });
        if (log.level === "hitl" && log.stage === "human-gate") {
          setHitlReason(log.messageHuman);
        }
      } catch { /* ignore parse errors */ }
    });

    es.addEventListener("status", (e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data) as { status: BuildStatus; paused?: boolean; cancelled?: boolean };
        setBuildStatus(data.status);
        if (typeof data.paused === "boolean") setPaused(data.paused);
        if (typeof data.cancelled === "boolean") setCancelled(data.cancelled);
      } catch { /* ignore */ }
    });

    es.addEventListener("done", (e: MessageEvent) => {
      try {
        const { status } = JSON.parse(e.data) as { status: BuildStatus };
        setBuildStatus(status);
        es.close();
        if (status === "done") {
          setTimeout(() => nextRef.current(), 2000);
        }
      } catch { /* ignore */ }
    });

    // Reconnect with exponential back-off (max 3 attempts), then fall back to polling
    let reconnectAttempts = 0;
    const MAX_RECONNECTS = 3;
    es.onerror = () => {
      es.close();
      sseRef.current = null;
      if (reconnectAttempts < MAX_RECONNECTS) {
        reconnectAttempts++;
        const delay = Math.pow(2, reconnectAttempts - 1) * 1000; // 1s, 2s, 4s
        setTimeout(() => {
          const retryEs = new EventSource(`/api/builds/${activeBuildId}/stream`);
          sseRef.current = retryEs;
          retryEs.addEventListener("log", es.onmessage!);
        }, delay);
      }
      // Polling fallback — fires every 3s if SSE stays unavailable
      const pollId = setInterval(async () => {
        if (sseRef.current && sseRef.current.readyState !== EventSource.CLOSED) {
          clearInterval(pollId); // SSE recovered
          return;
        }
        try {
          const res = await fetch(`/api/trpc/forge.get?input=${encodeURIComponent(JSON.stringify({ buildId: activeBuildId }))}`);
          if (!res.ok) return;
          const json = await res.json() as { result?: { data?: { build?: { status?: BuildStatus }; logs?: LogEntry[] } } };
          const data = json?.result?.data;
          if (data?.build?.status) setBuildStatus(data.build.status);
          if (data?.logs) setLogs(data.logs);
          if (data?.build?.status === "done" || data?.build?.status === "failed") {
            clearInterval(pollId);
            if (data.build.status === "done") setTimeout(() => nextRef.current(), 2000);
          }
        } catch { /* ignore poll errors */ }
      }, 3000);
    };

    return () => {
      es.close();
      sseRef.current = null;
    };
  }, [activeBuildId]);

  const approveHITL = trpc.forge.approveHITL.useMutation({
    onSuccess: () => {
      toast.success("Build approved — resuming…");
      setBuildStatus("finalizing");
    },
    onError: (e) => toast.error(`Approval failed: ${e.message}`),
  });

  const rejectHITL = trpc.forge.rejectHITL.useMutation({
    onSuccess: () => {
      toast.error("Build rejected");
      setBuildStatus("failed");
    },
    onError: (e) => toast.error(`Rejection failed: ${e.message}`),
  });

  const pauseMut = trpc.forge.pause.useMutation({
    onSuccess: () => {
      setPaused(true);
      toast.success("Paused — crew will halt after this step");
    },
    onError: (e) => toast.error(e.message),
  });
  const resumeMut = trpc.forge.resume.useMutation({
    onSuccess: () => {
      setPaused(false);
      toast.success("Resumed");
    },
    onError: (e) => toast.error(e.message),
  });
  const stopMut = trpc.forge.stop.useMutation({
    onSuccess: () => {
      setCancelled(true);
      setPaused(false);
      toast.success("Stopped — files so far are kept");
    },
    onError: (e) => toast.error(e.message),
  });
  const checkpointMut = trpc.forge.checkpoint.useMutation({
    onSuccess: () => {
      const md = `${wizardConfigToMarkdown(config)}\n\n## Live status\n- Status: ${buildStatus}${paused ? " (paused)" : ""}${cancelled ? " (stopped)" : ""}\n`;
      saveSummarySnapshot(config.projectName || "untitled", md);
      toast.success("Checkpoint pinned to History");
    },
    onError: (e) => toast.error(e.message),
  });

  const terminal = buildStatus === "done" || buildStatus === "failed" || cancelled;
  const busy = pauseMut.isPending || resumeMut.isPending || stopMut.isPending || checkpointMut.isPending;

  // Auto-scroll terminal
  useEffect(() => {
    if (terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
    }
  }, [logs]);

  const progress = stageProgress(buildStatus);
  const currentStageIdx = STATUS_TO_STAGE_IDX[buildStatus] ?? -1;

  const getLogClass = (log: LogEntry) => {
    if (log.level === "error") return "log-error";
    if (log.level === "success") return "log-success";
    if (log.level === "hitl") return "log-hitl";
    if (log.level === "warn") return "log-qa";
    return `log-${log.agent}`;
  };

  const formatTime = (date: Date) => {
    const d = new Date(date);
    return d.toLocaleTimeString("en-US", { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" });
  };

  return (
    <div className="min-h-screen pb-32 animate-fade-in">
      {/* Header */}
      <header
        className="sticky top-0 z-30 flex items-center justify-between px-4 py-3"
        style={{ background: "linear-gradient(180deg, var(--bg) 65%, transparent)" }}
      >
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
            <div className="text-xs" style={{ color: "var(--ink-faint)" }}>
              <BL
                human={cancelled ? "Stopped" : paused ? "Paused" : "Building…"}
                ai={cancelled ? "STATUS=stopped" : paused ? "STATUS=paused" : "STATUS=building"}
              />
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="btn-ghost p-1.5"
            title="Home"
            onClick={() => {
              goHome();
              setLocation("/");
            }}
          >
            <HomeIcon size={16} style={{ color: "var(--ink)" }} />
          </button>
          <span
            className="pill text-xs"
            style={{ fontFamily: "DM Mono, monospace", color: AGENT_COLORS[BUILD_STAGES[Math.max(0, currentStageIdx)]?.agent ?? "orchestrator"] }}
          >
            {biMode === "ai"
              ? BUILD_STAGES[Math.max(0, currentStageIdx)]?.labelAI ?? "queued"
              : BUILD_STAGES[Math.max(0, currentStageIdx)]?.label ?? "Queued"}
          </span>
          <AppMenu />
        </div>
      </header>

      <div className="max-w-3xl mx-auto px-4">
        {/* Stage pipeline */}
        <div className="mb-4 overflow-x-auto scrollbar-none">
          <div className="flex gap-1.5 min-w-max pb-1">
            {BUILD_STAGES.map((stage, i) => {
              const isDone = i < currentStageIdx;
              const isActive = i === currentStageIdx;
              const isHITL = stage.id === "human-gate";

              return (
                <div
                  key={stage.id}
                  className={`step-pill ${isActive ? "active" : ""} ${isDone ? "done" : ""} ${isHITL && buildStatus === "human-gate" ? "pulse-acid" : ""}`}
                  style={
                    isActive
                      ? { borderColor: AGENT_COLORS[stage.agent], color: AGENT_COLORS[stage.agent] }
                      : {}
                  }
                >
                  <span className="dot">
                    {isDone ? (
                      <CheckIcon size={9} strokeWidth={3} />
                    ) : isActive ? (
                      buildStatus === "human-gate" && isHITL ? (
                        <ClockIcon size={9} />
                      ) : (
                        <span className="cursor-blink" style={{ fontSize: "9px" }}>▌</span>
                      )
                    ) : (
                      <span style={{ fontSize: "9px" }}>{i + 1}</span>
                    )}
                  </span>
                  <span>{biMode === "ai" ? stage.labelAI : stage.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Build controls — above the % ribbon so HITL + log drop with it */}
        <div className="flex gap-2 mb-3">
          <button
            type="button"
            className="btn-secondary flex-1 justify-center text-xs px-2 py-2"
            disabled={terminal || paused || busy || !activeBuildId}
            onClick={() => pauseMut.mutate({ buildId: activeBuildId! })}
          >
            <PauseIcon size={14} />
            <BL human="Pause" ai="action=pause" />
          </button>
          <button
            type="button"
            className="btn-yellow flex-1 justify-center text-xs px-2 py-2"
            disabled={terminal || !paused || busy || !activeBuildId}
            onClick={() => resumeMut.mutate({ buildId: activeBuildId! })}
          >
            <PlayIcon size={14} />
            <BL human="Play" ai="action=resume" />
          </button>
          <button
            type="button"
            className="btn-secondary flex-1 justify-center text-xs px-2 py-2"
            disabled={!activeBuildId || checkpointMut.isPending}
            onClick={() => checkpointMut.mutate({ buildId: activeBuildId! })}
          >
            <PinIcon size={14} />
            <BL human="Save" ai="action=checkpoint" />
          </button>
          <button
            type="button"
            className="flex-1 justify-center text-xs px-2 py-2 rounded-full font-semibold inline-flex items-center gap-2"
            style={{
              background: "transparent",
              color: "var(--coral-dark)",
              border: "1.5px solid var(--coral-dark)",
              opacity: terminal || busy || !activeBuildId ? 0.4 : 1,
            }}
            disabled={terminal || busy || !activeBuildId}
            onClick={() => stopMut.mutate({ buildId: activeBuildId! })}
          >
            <SquareIcon size={12} fill="currentColor" />
            <BL human="Stop" ai="action=stop" />
          </button>
        </div>

        {/* Progress bar */}
        <div className="mb-4">
          <div className="tally-bar">
            <span className="tally-label">
              <BL human="Build" ai="build_progress" />
            </span>
            <div className="progress-track flex-1">
              <div
                className="progress-fill transition-all duration-700"
                style={{
                  width: `${progress}%`,
                  background:
                    buildStatus === "failed"
                      ? "var(--coral)"
                      : buildStatus === "human-gate"
                        ? "var(--amber)"
                        : "var(--acid)",
                }}
              />
            </div>
            <span
              className="tally-pct"
              style={{ fontFamily: "DM Mono, monospace" }}
            >
              {progress}%
            </span>
          </div>
        </div>

        {cancelled && (
          <div
            className="rounded-2xl p-5 mb-4 animate-slide-up"
            style={{ background: "rgba(96,0,0,0.06)", border: "1px solid var(--coral-dark)" }}
          >
            <div className="flex items-center gap-2 font-bold text-base mb-1" style={{ color: "var(--coral-dark)" }}>
              <SquareIcon size={16} fill="currentColor" />
              <BL human="Build stopped" ai="BUILD_STATUS=stopped" />
            </div>
            <p className="text-sm" style={{ color: "var(--ink-dim)" }}>
              <BL
                human="Crew halted. Files so far are kept. Re-run from History if you want another go."
                ai="STOPPED | files_kept | ACTION=rerun_from_history"
              />
            </p>
          </div>
        )}

        {/* HITL Gate panel */}
        {buildStatus === "human-gate" && !cancelled && (
          <div
            className="rounded-2xl p-5 mb-4 animate-slide-up"
            style={{
              background: "var(--acid)",
              border: "2px solid var(--ink)",
              boxShadow: "var(--shadow-acid)",
            }}
          >
            <div className="flex items-start gap-3 mb-4">
              <ClockIcon size={20} className="flex-none mt-0.5" />
              <div>
                <div className="font-bold text-lg mb-1">
                  <BL human="⏸ Human Gate — Your approval is needed" ai="HITL_GATE | STATUS=waiting_for_human_approval" />
                </div>
                <p className="text-sm leading-relaxed">
                  {hitlReason || (
                    <BL
                      human="The QA agent has flagged auth or billing paths that require human sign-off before the build can proceed."
                      ai="QA_FLAGGED: auth_billing_paths | REQUIRES=human_approval | BUILD_PAUSED"
                    />
                  )}
                </p>
              </div>
            </div>

            {!showRejectInput ? (
              <div className="flex gap-2">
                <button
                  onClick={() => approveHITL.mutate({ buildId: activeBuildId! })}
                  disabled={approveHITL.isPending}
                  className="btn-primary flex items-center gap-2 flex-1 justify-center disabled:opacity-60"
                >
                  <UserCheckIcon size={16} />
                  <BL human="Approve & Continue" ai="APPROVE | action=resume_build" />
                </button>
                <button
                  onClick={() => setShowRejectInput(true)}
                  className="btn-secondary flex items-center gap-2"
                >
                  <XCircleIcon size={16} />
                  <BL human="Reject" ai="REJECT" />
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <input
                  type="text"
                  className="input-field"
                  placeholder={biMode === "ai" ? "rejection_reason" : "Reason for rejection…"}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                />
                <div className="flex gap-2">
                  <button
                    onClick={() => rejectHITL.mutate({ buildId: activeBuildId!, reason: rejectReason })}
                    disabled={rejectHITL.isPending}
                    className="btn-primary flex items-center gap-2 disabled:opacity-60"
                    style={{ background: "var(--coral-dark)" }}
                  >
                    <XCircleIcon size={14} />
                    <BL human="Confirm Reject" ai="CONFIRM_REJECT" />
                  </button>
                  <button onClick={() => setShowRejectInput(false)} className="btn-secondary">
                    <BL human="Cancel" ai="cancel" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Failed panel */}
        {buildStatus === "failed" && (
          <div
            className="rounded-2xl p-5 mb-4 animate-slide-up"
            style={{ background: "rgba(255,107,91,0.1)", border: "1px solid rgba(255,107,91,0.4)" }}
          >
            <div className="flex items-center gap-2 font-bold text-base mb-1" style={{ color: "var(--coral-dark)" }}>
              <AlertTriangleIcon size={16} />
              <BL human="Build failed" ai="BUILD_STATUS=failed" />
            </div>
            <p className="text-sm" style={{ color: "var(--ink-dim)" }}>
              <BL
                human="Check the log for details. You can go back and adjust your config, then try again."
                ai="SEE_LOG_FOR_DETAILS | ACTION=adjust_config_and_retry"
              />
            </p>
          </div>
        )}

        {/* Terminal */}
        <div
          ref={terminalRef}
          className="terminal mb-4"
          style={{ maxHeight: "460px", minHeight: "200px" }}
        >
          {logs.length === 0 && (
            <div className="log-orchestrator">
              <span className="cursor-blink">▌</span>{" "}
              <BL human="Waiting for agents…" ai="STATUS=waiting_for_agents" />
            </div>
          )}
          {logs.map((log) => {
            // Peer review log lines are indented to show they belong to the reviewed stage
            const isPeerReview = log.stage?.startsWith("peer-review") || log.agent === "qa";
            return (
            <div
              key={log.id}
              className={`${getLogClass(log)} flex gap-2`}
              style={isPeerReview ? { paddingLeft: "1.5rem", borderLeft: `2px solid ${AGENT_COLORS.qa}44`, marginLeft: "0.5rem" } : {}}
            >
              <span style={{ color: "var(--ink-faint)", flexShrink: 0, fontSize: "10px" }}>
                {formatTime(log.createdAt)}
              </span>
              {isPeerReview && (
                <span style={{ color: AGENT_COLORS.qa, flexShrink: 0, fontSize: "9px", opacity: 0.7, alignSelf: "center" }}>↳</span>
              )}
              <span
                style={{
                  color: AGENT_COLORS[log.agent] ?? "var(--ink-faint)",
                  flexShrink: 0,
                  fontSize: "10px",
                  fontWeight: 600,
                }}
              >
                [{biMode === "ai"
                  ? (AGENT_LABELS[log.agent]?.ai ?? log.agent)
                  : (AGENT_LABELS[log.agent]?.human ?? log.agent)}]
              </span>
              <span>
                {biMode === "ai" ? (log.messageAI ?? log.messageHuman) : log.messageHuman}
              </span>
            </div>
            );
          })}
          {buildStatus !== "done" && buildStatus !== "failed" && buildStatus !== "human-gate" && (
            <div className="log-orchestrator mt-1">
              <span className="cursor-blink">▌</span>
            </div>
          )}
          {buildStatus === "done" && (
            <div className="log-success mt-2 font-bold">
              🥪{" "}
              <BL
                human={`Build complete — ${config.projectName} is ready! Redirecting…`}
                ai={`BUILD_DONE | project=${config.projectName} | redirecting_to_output`}
              />
            </div>
          )}
        </div>

        {/* Agent activity legend */}
        <div className="flex flex-wrap gap-2 mb-4">
          {Object.entries(AGENT_LABELS).map(([id, labels]) => (
            <div
              key={id}
              className="flex items-center gap-1.5 text-xs rounded-full px-2.5 py-1"
              style={{
                border: `1px solid ${AGENT_COLORS[id]}44`,
                background: `${AGENT_COLORS[id]}11`,
                color: AGENT_COLORS[id],
              }}
            >
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ background: AGENT_COLORS[id] }}
              />
              {biMode === "ai" ? labels.ai : labels.human}
            </div>
          ))}
        </div>
      </div>

      {/* Bilingual toggle */}
      <BilingualToggle />
    </div>
  );
}
