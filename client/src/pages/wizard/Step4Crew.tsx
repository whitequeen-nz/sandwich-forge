import { useWizard } from "@/contexts/WizardContext";
import { useBilingual, BL } from "@/contexts/BilingualContext";
import { AGENTS } from "@/lib/wizardData";
import { ArrowLeftIcon, ArrowRightIcon, LockIcon, ShieldIcon } from "lucide-react";

export default function Step4Crew() {
  const { config, toggleAgent, togglePeerReview, next, back } = useWizard();
  const { mode: biMode } = useBilingual();

  const activeCount = AGENTS.filter((a) => config.agents[a.id]).length;

  return (
    <div className="animate-fade-in py-4">
      <div className="mb-6">
        <h2
          className="text-3xl font-bold tracking-tight mb-2"
          style={{ letterSpacing: "-0.03em" }}
        >
          <BL human="Assemble your crew" ai="CONFIGURE_AGENT_CREW" />
        </h2>
        <p style={{ color: "var(--ink-dim)", fontSize: "14px", lineHeight: 1.6 }}>
          <BL
            human="Toggle which agents are on the build. Each has a distinct role and permission set. Security is always on."
            ai="TOGGLE_AGENTS | EACH_AGENT=distinct_role+permissions | SECURITY=locked_on | SEPARATION_OF_DUTIES=enforced"
          />
        </p>
      </div>

      {/* Separation of duties callout */}
      <div
        className="rounded-2xl p-4 mb-5 flex items-start gap-3"
        style={{ background: "var(--acid)", border: "1px solid var(--ink)" }}
      >
        <ShieldIcon size={18} className="flex-none mt-0.5" />
        <div>
          <div className="font-bold text-sm mb-0.5">
            <BL human="Separation of duties" ai="PRINCIPLE=separation_of_duties" />
          </div>
          <p className="text-xs leading-relaxed" style={{ color: "var(--ink)" }}>
            <BL
              human="No single agent both writes code and approves it. Architect sets rules, engineers build within them, QA verifies independently, and Security gates the supply chain. Humans approve at the dangerous moments."
              ai="INVARIANT: no_agent_writes_AND_approves | architect→rules | engineers→build | qa→verify_independent | security→gate_supply_chain | human→approve_auth_billing"
            />
          </p>
        </div>
      </div>

      {/* Agent cards */}
      <div className="space-y-3">
        {AGENTS.map((agent) => {
          const isOn = config.agents[agent.id] ?? agent.defaultOn;
          const isLocked = agent.locked;

          return (
            <div
              key={agent.id}
              className={`rounded-2xl p-4 transition-all duration-200 ${isOn ? "border" : "border opacity-60"}`}
              style={{
                borderColor: isOn ? agent.color : "var(--line)",
                background: isOn ? "var(--panel)" : "var(--panel-2)",
                boxShadow: isOn ? `0 0 0 1px ${agent.color}22 inset` : "none",
              }}
            >
              <div className="flex items-start gap-3">
                {/* Toggle */}
                <button
                  onClick={() => !isLocked && toggleAgent(agent.id)}
                  disabled={isLocked}
                  className={`w-10 h-5 rounded-full flex-none transition-all mt-1 relative ${isLocked ? "cursor-not-allowed" : "cursor-pointer"}`}
                  style={{ background: isOn ? agent.color : "var(--line)" }}
                  aria-label={`Toggle ${agent.name}`}
                >
                  <span
                    className="absolute top-0.5 w-4 h-4 rounded-full transition-all"
                    style={{
                      background: "#fff",
                      left: isOn ? "calc(100% - 18px)" : "2px",
                    }}
                  />
                </button>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xl">{agent.em}</span>
                    <span className="font-bold text-sm">
                      <BL human={agent.name} ai={agent.nameAI} />
                    </span>
                    {isLocked && (
                      <span
                        className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider rounded-full px-2 py-0.5"
                        style={{ background: "var(--coral)", color: "#fff" }}
                      >
                        <LockIcon size={8} />
                        <BL human="Always on" ai="locked=true" />
                      </span>
                    )}
                    {isOn && !isLocked && (
                      <span
                        className="text-[9px] font-bold uppercase tracking-wider rounded-full px-2 py-0.5"
                        style={{ background: "var(--success)", color: "#fff" }}
                      >
                        <BL human="Active" ai="status=active" />
                      </span>
                    )}
                  </div>

                  <p
                    className="text-xs leading-relaxed mb-2"
                    style={{ color: "var(--ink-dim)" }}
                  >
                    {biMode === "ai" ? agent.descAI : agent.desc}
                  </p>

                  {/* Permissions */}
                  <div className="flex flex-wrap gap-1.5 mb-3">
                    {(biMode === "ai" ? agent.permissionsAI : agent.permissions).map((perm, i) => (
                      <span
                        key={i}
                        className="text-[10px] font-semibold rounded-full px-2 py-0.5"
                        style={{
                          background: `${agent.color}22`,
                          color: agent.color,
                          border: `1px solid ${agent.color}44`,
                          fontFamily: biMode === "ai" ? "DM Mono, monospace" : "inherit",
                        }}
                      >
                        {perm}
                      </span>
                    ))}
                  </div>

                  {/* Peer review toggle */}
                  {isOn && (
                    <div
                      className="flex items-center justify-between rounded-xl px-3 py-2"
                      style={{ background: "var(--panel-2)", border: "1px solid var(--line)" }}
                    >
                      <div>
                        <div className="text-[11px] font-semibold">
                          <BL human="Peer review" ai="peer_review" />
                        </div>
                        <div className="text-[10px]" style={{ color: "var(--ink-faint)" }}>
                          <BL
                            human="QA critiques this agent's output before build advances"
                            ai="qa_critiques_output | verdict=APPROVED|REVISION|ESCALATE"
                          />
                        </div>
                      </div>
                      <button
                        onClick={() => togglePeerReview(agent.id)}
                        className="w-9 h-5 rounded-full flex-none transition-all relative"
                        style={{
                          background: config.peerReview[agent.id]
                            ? "var(--acid)"
                            : "var(--line)",
                        }}
                        aria-label={`Toggle peer review for ${agent.name}`}
                      >
                        <span
                          className="absolute top-0.5 w-4 h-4 rounded-full transition-all"
                          style={{
                            background: "#fff",
                            left: config.peerReview[agent.id] ? "calc(100% - 18px)" : "2px",
                          }}
                        />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Active count */}
      <div
        className="mt-4 text-center text-xs"
        style={{ color: "var(--ink-faint)" }}
      >
        <BL
          human={`${activeCount} agent${activeCount !== 1 ? "s" : ""} active on this build`}
          ai={`active_agents=${activeCount} | build_crew_size=${activeCount}`}
        />
      </div>

      {/* Navigation */}
      <div className="mt-8 flex items-center justify-between">
        <button onClick={back} className="btn-secondary flex items-center gap-2">
          <ArrowLeftIcon size={14} />
          <BL human="Back" ai="back" />
        </button>
        <button onClick={next} className="btn-yellow flex items-center gap-2">
          <BL human="Review blueprint" ai="next→review_blueprint" />
          <ArrowRightIcon size={14} />
        </button>
      </div>
    </div>
  );
}
