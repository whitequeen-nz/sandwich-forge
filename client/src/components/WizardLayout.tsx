import { useWizard, WIZARD_STEPS, type WizardStep } from "@/contexts/WizardContext";
import { useBilingual, BL } from "@/contexts/BilingualContext";
import BilingualToggle from "@/components/BilingualToggle";
import { estimateMonthlyCost } from "@/lib/wizardData";
import { CheckIcon, ChevronLeftIcon, LogOut, User, Settings } from "lucide-react";
import { Link } from "wouter";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";

export default function WizardLayout({ children }: { children: React.ReactNode }) {
  const { step, maxReached, config, goTo, resetWizard } = useWizard();
  const { mode } = useBilingual();
  const { total, breakdown } = estimateMonthlyCost(config);
  const { user } = useAuth();
  const logoutMutation = trpc.auth.logout.useMutation({
    onSuccess: () => { window.location.href = "/"; },
  });

  const totalDollars = (total / 100).toFixed(0);

  return (
    <div className="min-h-screen pb-40">
      {/* ── Top header ── */}
      <header
        className="sticky top-0 z-30 flex items-center justify-between px-4 py-3"
        style={{
          background: "linear-gradient(180deg, var(--bg) 65%, transparent)",
        }}
      >
        <div className="flex items-center gap-2.5">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center font-bold text-lg"
            style={{
              background: "var(--acid)",
              color: "var(--ink)",
              boxShadow: "var(--shadow-acid)",
            }}
          >
            S
          </div>
          <div>
            <div className="font-bold text-base tracking-tight">
              <BL human="Sandwich" ai="sandwich_forge" />
            </div>
            <div className="text-xs" style={{ color: "var(--ink-faint)" }}>
              <BL human="Agent-driven boilerplate" ai="agentic_scaffold_generator" />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={resetWizard}
            className="btn-ghost flex items-center gap-1 text-xs"
            title="Back to gallery"
          >
            <ChevronLeftIcon size={13} />
            <BL human="Gallery" ai="gallery" />
          </button>
          <Link href="/settings/llm">
            <button
              className="btn-ghost p-1.5"
              title="LLM Provider Settings"
            >
              <Settings size={14} style={{ color: "var(--ink-dim)" }} />
            </button>
          </Link>
          <span
            className="pill text-xs hidden sm:flex"
            style={{ fontFamily: "DM Mono, monospace" }}
          >
            {mode === "ai" ? "machine_mode" : mode === "both" ? "dual_mode" : "v0.1-alpha"}
          </span>
          {user && (
            <div className="flex items-center gap-1.5 ml-1">
              <div
                className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold"
                style={{ background: "var(--acid)", color: "#000" }}
                title={user.name ?? user.email ?? "User"}
              >
                {user.name ? user.name[0].toUpperCase() : <User size={12} />}
              </div>
              <button
                onClick={() => logoutMutation.mutate()}
                className="btn-ghost p-1"
                title="Sign out"
              >
                <LogOut size={13} style={{ color: "var(--ink-dim)" }} />
              </button>
            </div>
          )}
        </div>
      </header>

      {/* ── Stepper ── */}
      <div className="px-4 pb-2 overflow-x-auto scrollbar-none">
        <div className="flex gap-1.5 min-w-max">
          {WIZARD_STEPS.map((s) => {
            const isDone = s.id < step;
            const isActive = s.id === step;
            const isReachable = s.id <= maxReached;
            const isLocked = s.id > maxReached && s.id !== step + 1;

            return (
              <button
                key={s.id}
                onClick={() => isReachable && goTo(s.id as WizardStep)}
                disabled={isLocked}
                className={`step-pill ${isActive ? "active" : ""} ${isDone ? "done" : ""} ${isLocked ? "opacity-40 cursor-not-allowed" : isReachable ? "cursor-pointer" : ""}`}
              >
                <span className="dot">
                  {isDone ? (
                    <CheckIcon size={9} strokeWidth={3} />
                  ) : (
                    <span style={{ fontSize: "9px" }}>{s.id + 1}</span>
                  )}
                </span>
                <span>
                  {mode === "ai" ? s.labelAI : s.label}
                  {"optional" in s && s.optional && (
                    <span
                      className="ml-1 text-[8px] font-semibold uppercase tracking-wider border rounded-full px-1.5 py-0.5"
                      style={{
                        borderColor: "currentColor",
                        opacity: 0.6,
                      }}
                    >
                      opt
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Progress tally ── */}
      <div className="px-4 mb-1">
        <div className="tally-bar">
          <span className="tally-label">
            <BL human="Progress" ai="completion_pct" />
          </span>
          <div className="progress-track flex-1">
            <div
              className="progress-fill"
              style={{ width: `${Math.round((step / 7) * 100)}%` }}
            />
          </div>
          <span className="tally-pct">{Math.round((step / 7) * 100)}%</span>
        </div>
      </div>

      {/* ── Main content ── */}
      <main className="max-w-3xl mx-auto px-4 pb-8">{children}</main>

      {/* ── Cost estimator bar (shown from step 1 onwards, hidden on build/done) ── */}
      {step >= 1 && step <= 5 && (
        <div className="cost-bar animate-slide-up">
          <span style={{ color: "var(--ink-faint)", fontSize: "11px" }}>
            <BL human="Est. 3rd-party" ai="est_software_usd" />
          </span>
          <span
            className="font-bold text-base"
            style={{ fontFamily: "DM Mono, monospace" }}
          >
            {total === 0 ? (
              <BL human="No paid services" ai="cost=0" />
            ) : (
              `$${totalDollars}/mo`
            )}
          </span>
          {breakdown.length > 0 && (
            <span style={{ color: "var(--acid)", fontSize: "11px" }}>
              {breakdown.length} paid{" "}
              <BL human="service" ai="svc" />
              {breakdown.length !== 1 ? "s" : ""}
            </span>
          )}
        </div>
      )}

      {/* ── Bilingual toggle ── */}
      <BilingualToggle />
    </div>
  );
}
