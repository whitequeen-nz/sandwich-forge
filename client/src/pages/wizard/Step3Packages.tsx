import { useWizard } from "@/contexts/WizardContext";
import { useBilingual, BL } from "@/contexts/BilingualContext";
import { PACKAGES, MCP_SERVERS } from "@/lib/wizardData";
import { ArrowLeftIcon, ArrowRightIcon, ShieldIcon, SkipForwardIcon } from "lucide-react";

const SCAN_POLICIES = [
  {
    id: 0 as const,
    label: "Permissive",
    labelAI: "scan_policy=permissive",
    desc: "Warn only — no blocking",
    color: "var(--amber)",
  },
  {
    id: 1 as const,
    label: "Balanced",
    labelAI: "scan_policy=balanced",
    desc: "Block critical CVEs, warn on others",
    color: "var(--teal)",
  },
  {
    id: 2 as const,
    label: "Strict",
    labelAI: "scan_policy=strict",
    desc: "Block any CVE or suspicious package",
    color: "var(--coral-dark)",
  },
];

export default function Step3Packages() {
  const { config, togglePackage, toggleMcp, setScanPolicy, next, back } = useWizard();
  const { mode: biMode } = useBilingual();

  return (
    <div className="animate-fade-in py-4">
      <div className="mb-6">
        <div className="flex items-center gap-2 mb-1">
          <h2
            className="text-3xl font-bold tracking-tight"
            style={{ letterSpacing: "-0.03em" }}
          >
            <BL human="Packages & MCP" ai="PKG_MCP_CONFIG" />
          </h2>
          <span
            className="text-xs font-semibold rounded-full px-2.5 py-1 border"
            style={{ borderColor: "var(--line)", color: "var(--ink-faint)" }}
          >
            <BL human="Optional" ai="optional=true" />
          </span>
        </div>
        <p style={{ color: "var(--ink-dim)", fontSize: "14px", lineHeight: 1.6 }}>
          <BL
            human="Choose packages to pre-install and MCP servers to wire in. Skip to accept safe defaults."
            ai="PRE_INSTALL_PACKAGES | WIRE_MCP_SERVERS | SKIP=accept_safe_defaults"
          />
        </p>
      </div>

      {/* Curated packages */}
      <div className="mb-6">
        <h3 className="font-bold text-sm mb-3">
          <BL human="Curated packages" ai="curated_pkg_registry" />
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {PACKAGES.map((pkg) => {
            const isOn = config.packages.has(pkg.id);
            return (
              <button
                key={pkg.id}
                onClick={() => togglePackage(pkg.id)}
                className={`stack-opt text-left ${isOn ? "sel" : ""}`}
                style={isOn ? { borderColor: "var(--ink)", boxShadow: "0 0 0 1px var(--ink) inset" } : {}}
              >
                <div className="flex items-center justify-between mb-1">
                  <span
                    className="text-[9px] font-bold uppercase tracking-wider rounded px-1.5 py-0.5"
                    style={{
                      background: "var(--panel-2)",
                      color: "var(--ink-faint)",
                      border: "1px solid var(--line)",
                    }}
                  >
                    {pkg.registry}
                  </span>
                  {isOn && (
                    <span
                      className="w-4 h-4 rounded-full flex items-center justify-center"
                      style={{ background: "var(--ink)", color: "#fff" }}
                    >
                      ✓
                    </span>
                  )}
                </div>
                <div className="font-bold text-xs" style={{ fontFamily: "DM Mono, monospace" }}>
                  {pkg.name}
                </div>
                <div className="text-[10px] mt-0.5" style={{ color: "var(--ink-faint)" }}>
                  {biMode === "ai" ? pkg.descAI : pkg.desc}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* MCP servers */}
      <div className="mb-6">
        <h3 className="font-bold text-sm mb-1">
          <BL human="MCP servers" ai="mcp_server_config" />
        </h3>
        <p className="text-xs mb-3" style={{ color: "var(--ink-faint)" }}>
          <BL
            human="Selected servers will be wired into .mcp.json and available to all agents."
            ai="SELECTED_SERVERS→.mcp.json | AVAILABLE_TO=all_agents"
          />
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {MCP_SERVERS.map((srv) => {
            const isOn = config.mcpServers.has(srv.id);
            return (
              <button
                key={srv.id}
                onClick={() => toggleMcp(srv.id)}
                className={`stack-opt text-left ${isOn ? "sel" : ""}`}
                style={isOn ? { borderColor: "var(--violet)", boxShadow: "0 0 0 1px var(--violet) inset" } : {}}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xl">{srv.em}</span>
                  {isOn && (
                    <span
                      className="w-4 h-4 rounded-full flex items-center justify-center text-[9px]"
                      style={{ background: "var(--violet)", color: "#fff" }}
                    >
                      ✓
                    </span>
                  )}
                </div>
                <div className="font-bold text-xs">{srv.name}</div>
                <div className="text-[10px] mt-0.5" style={{ color: "var(--ink-faint)" }}>
                  {biMode === "ai" ? srv.descAI : srv.desc}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Scan policy */}
      <div className="mb-6">
        <h3 className="font-bold text-sm mb-1 flex items-center gap-2">
          <ShieldIcon size={14} />
          <BL human="Security scan policy" ai="security_scan_policy" />
        </h3>
        <p className="text-xs mb-3" style={{ color: "var(--ink-faint)" }}>
          <BL
            human="Controls how strict the Security agent is when auditing your dependency tree."
            ai="CONTROLS: security_agent_audit_strictness | SCOPE=dependency_tree_cve_scan"
          />
        </p>
        <div className="grid grid-cols-3 gap-2">
          {SCAN_POLICIES.map((p) => {
            const isSel = config.scanPolicy === p.id;
            return (
              <button
                key={p.id}
                onClick={() => setScanPolicy(p.id)}
                className={`depth-opt text-left ${isSel ? "sel" : ""}`}
              >
                <div className="flex items-center gap-2 mb-1">
                  <span
                    className="w-2 h-2 rounded-full flex-none"
                    style={{ background: p.color }}
                  />
                  <span className="font-bold text-xs">
                    <BL human={p.label} ai={p.labelAI} />
                  </span>
                </div>
                <p className="text-[10px]" style={{ color: "var(--ink-faint)" }}>
                  {p.desc}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Navigation */}
      <div className="mt-8 flex items-center justify-between">
        <button onClick={back} className="btn-secondary flex items-center gap-2">
          <ArrowLeftIcon size={14} />
          <BL human="Back" ai="back" />
        </button>
        <div className="flex items-center gap-2">
          <button
            onClick={next}
            className="btn-ghost flex items-center gap-1.5 text-sm"
            style={{ color: "var(--ink-faint)" }}
          >
            <SkipForwardIcon size={13} />
            <BL human="Skip" ai="skip→defaults" />
          </button>
          <button onClick={next} className="btn-yellow flex items-center gap-2">
            <BL human="Crew" ai="next→agent_crew" />
            <ArrowRightIcon size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
