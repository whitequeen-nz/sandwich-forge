import { useWizard } from "@/contexts/WizardContext";
import { useBilingual, BL } from "@/contexts/BilingualContext";
import { trpc } from "@/lib/trpc";
import { tokenForRepoUrl } from "@/lib/githubAccounts";
import type { WizardMode, StubDepth, StackLayer, RepositoryScanResult } from "@/lib/wizardData";
import { STACK } from "@/lib/wizardData";
import { ArrowRightIcon, ScanIcon, FrameIcon, SparklesIcon, ChevronDownIcon, ChevronUpIcon, CpuIcon } from "lucide-react";
import { useEffect, useState } from "react";

function scanLogFromResult(result: RepositoryScanResult): string[] {
  return [
    `✓ ${result.fullName} — default branch ${result.defaultBranch}`,
    `✓ Inspected ${result.filesScanned} files${result.truncated ? " (tree truncated at safety limit)" : ""}`,
    ...result.layers.map((layer) => `${layer.status === "keep" ? "✓" : "⚠"} ${layer.layer}: ${layer.detected}${layer.status === "gap" ? " — gap identified" : ""}`),
    `✓ Structural scan complete — ${result.layers.filter((layer) => layer.status === "keep").length} detected, ${result.missingCapabilities.length} gaps found`,
    result.productDNA
      ? `✓ Deep product analysis complete — personality, journeys, AI behavior, and architecture reconstructed (${Math.round(result.productDNA.confidence * 100)}% confidence)`
      : "⚠ Deep product analysis unavailable — structural evidence only",
  ];
}

const MODES: {
  id: WizardMode;
  em: string;
  label: string;
  labelAI: string;
  desc: string;
  descAI: string;
  hot?: boolean;
  alt?: boolean;
}[] = [
  {
    id: "fresh",
    em: "🥪",
    label: "Fresh",
    labelAI: "mode=greenfield",
    desc: "Brand-new app. Pick every layer of the stack from scratch. The crew scaffolds the entire repo.",
    descAI:
      "GREENFIELD | FULL_SCAFFOLD | ALL_LAYERS_CONFIGURABLE | CREW_GENERATES_COMPLETE_REPO",
    hot: true,
  },
  {
    id: "frame",
    em: "🖼️",
    label: "Frame It",
    labelAI: "mode=scaffold",
    desc: "The crew builds the full foundation — wired and working — but leaves the layers you want to own as clean, typed stubs.",
    descAI:
      "SCAFFOLD_MODE | FOUNDATION_COMPLETE | CLAIMED_LAYERS=typed_stubs | STUB_DEPTH_CONFIGURABLE",
    alt: true,
  },
  {
    id: "existing",
    em: "🔍",
    label: "Existing App",
    labelAI: "mode=brownfield",
    desc: "Point it at a repo. The crew detects what's already there and generates only the missing pieces without touching your code.",
    descAI:
      "BROWNFIELD | REPO_SCAN | DETECTED_LAYERS=locked | GAP_FILL_ONLY | PRESERVES_USER_CODE",
  },
];

const STUB_DEPTHS: { id: StubDepth; label: string; labelAI: string; det: string }[] = [
  {
    id: 0,
    label: "Bare skeleton",
    labelAI: "depth=bare",
    det: "Empty files with correct exports and types only",
  },
  {
    id: 1,
    label: "Commented",
    labelAI: "depth=commented",
    det: "Skeleton + inline TODO comments explaining what to implement",
  },
  {
    id: 2,
    label: "Example-filled",
    labelAI: "depth=example",
    det: "Working example implementation you can build on top of",
  },
];

export default function Step0Mode() {
  const { config, setMode, next, setStubDepth, toggleClaimedLayer, setExistingRepoUrl, setRepositoryScan, setCompatibility } =
    useWizard();
  const [showCompat, setShowCompat] = useState(false);
  const { mode: biMode } = useBilingual();
  const [scanning, setScanning] = useState(false);
  const [scanLog, setScanLog] = useState<string[]>([]);
  const [scanError, setScanError] = useState<string | null>(null);
  const scanRepository = trpc.repository.scan.useMutation();

  const handleModeSelect = (m: WizardMode) => {
    if (m === config.mode) return;
    setMode(m);
    setScanLog([]);
    setScanError(null);
    setRepositoryScan(undefined);
  };

  useEffect(() => {
    if (!config.repositoryScan || scanning || scanLog.length > 0) return;
    setScanLog(scanLogFromResult(config.repositoryScan));
  }, [config.repositoryScan, scanning, scanLog.length]);

  const handleScan = () => {
    if (!config.existingRepoUrl || scanRepository.isPending) return;
    setScanning(true);
    setScanError(null);
    setScanLog(["→ Validating repository URL…", "→ Reading repository tree and configuration files (read-only)…"]);
    const githubToken = tokenForRepoUrl(config.existingRepoUrl);
    if (githubToken) {
      try { sessionStorage.setItem("sandwich_github_pat", githubToken); } catch { /* ignore */ }
    }
    scanRepository.mutate({ repoUrl: config.existingRepoUrl, githubToken, deepAnalysis: true }, {
      onSuccess: (result) => {
        setRepositoryScan(result);
        setScanning(false);
        setScanLog(scanLogFromResult(result));
      },
      onError: (error) => { setScanning(false); setScanError(error.message); setScanLog((prev) => [...prev, `✕ Scan failed: ${error.message}`]); },
    });
  };

  return (
    <div className="animate-fade-in py-4">
      {/* Header */}
      <div className="mb-6">
        <h2
          className="text-3xl font-bold tracking-tight mb-2"
          style={{ letterSpacing: "-0.03em" }}
        >
          <BL human="How do you want to start?" ai="SELECT_BUILD_MODE" />
        </h2>
        <p style={{ color: "var(--ink-dim)", fontSize: "14px", lineHeight: 1.6 }}>
          <BL
            human="Choose your starting point. The mode shapes everything downstream — stack choices, crew behaviour, and what gets generated."
            ai="MODE_DETERMINES: stack_scope | crew_behaviour | generation_strategy | stub_handling"
          />
        </p>
      </div>

      {/* Mode cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
        {MODES.map((m) => (
          <button
            key={m.id}
            onClick={() => handleModeSelect(m.id)}
            className={`entry-card text-left ${m.hot && config.mode === m.id ? "hot" : ""} ${m.alt && config.mode === m.id ? "alt" : ""} ${config.mode === m.id && !m.hot && !m.alt ? "border-[var(--ink)] shadow-lg" : ""}`}
          >
            {config.mode === m.id && (
              <span
                className="absolute top-3 right-3 text-[9px] font-bold uppercase tracking-widest rounded-full px-2 py-0.5"
                style={{ background: "var(--ink)", color: "#fff" }}
              >
                {biMode === "ai" ? "selected" : "Selected"}
              </span>
            )}
            <div
              className="w-14 h-14 rounded-2xl flex items-center justify-center text-3xl mb-1"
              style={{ background: "#fff", boxShadow: "var(--shadow-card)" }}
            >
              {m.em}
            </div>
            <div className="font-bold text-lg tracking-tight">
              <BL human={m.label} ai={m.labelAI} />
            </div>
            <div
              className="text-xs leading-relaxed"
              style={{ color: config.mode === m.id && m.hot ? "var(--ink)" : "var(--ink-dim)" }}
            >
              <BL human={m.desc} ai={m.descAI} />
            </div>
            <div
              className="mt-2 text-xs font-semibold flex items-center gap-1"
              style={{ color: m.alt ? "var(--violet)" : "var(--ink)" }}
            >
              <BL human="Select" ai="select" /> <ArrowRightIcon size={12} />
            </div>
          </button>
        ))}
      </div>

      {/* Frame mode: stub depth + claimed layers */}
      {config.mode === "frame" && (
        <div className="animate-fade-in space-y-4">
          <div>
            <h3
              className="font-bold text-base mb-1"
              style={{ letterSpacing: "-0.01em" }}
            >
              <BL human="Stub depth" ai="stub_depth_config" />
            </h3>
            <p className="text-xs mb-3" style={{ color: "var(--ink-faint)" }}>
              <BL
                human="How filled-in should the layers you're keeping be?"
                ai="STUB_FILL_LEVEL: controls_completeness_of_claimed_layer_stubs"
              />
            </p>
            <div className="grid grid-cols-3 gap-2">
              {STUB_DEPTHS.map((d) => (
                <button
                  key={d.id}
                  onClick={() => setStubDepth(d.id)}
                  className={`depth-opt text-left ${config.stubDepth === d.id ? "sel" : ""}`}
                >
                  <div className="flex items-center gap-2 mb-1">
                    <span
                      className="w-4 h-4 rounded-full border-2 flex-none transition-all"
                      style={{
                        borderColor:
                          config.stubDepth === d.id ? "var(--ink)" : "var(--line)",
                        background:
                          config.stubDepth === d.id ? "var(--ink)" : "transparent",
                        boxShadow:
                          config.stubDepth === d.id
                            ? "inset 0 0 0 3px var(--acid)"
                            : "none",
                      }}
                    />
                    <span className="font-bold text-xs">
                      <BL human={d.label} ai={d.labelAI} />
                    </span>
                  </div>
                  <p className="text-xs" style={{ color: "var(--ink-faint)", lineHeight: 1.4 }}>
                    {d.det}
                  </p>
                </button>
              ))}
            </div>
          </div>

          <div>
            <h3 className="font-bold text-base mb-1">
              <BL human="Claim layers" ai="claimed_layers" />
            </h3>
            <p className="text-xs mb-3" style={{ color: "var(--ink-faint)" }}>
              <BL
                human="Toggle the layers you want to own. The crew will leave those as stubs."
                ai="CLAIMED_LAYERS=skipped_by_crew | left_as_stubs_at_selected_depth"
              />
            </p>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(STACK) as StackLayer[]).map((layer) => {
                const claimed = config.claimedLayers.has(layer);
                return (
                  <button
                    key={layer}
                    onClick={() => toggleClaimedLayer(layer)}
                    className={`pill cursor-pointer transition-all ${claimed ? "border-[var(--ink)] bg-[var(--acid)] text-[var(--ink)]" : ""}`}
                  >
                    {biMode === "ai" ? STACK[layer].labelAI : STACK[layer].label}
                    {claimed && " ✓"}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Existing mode: repo URL + scan */}
      {config.mode === "existing" && (
        <div className="animate-fade-in space-y-4">
          <div>
            <h3 className="font-bold text-base mb-2">
              <BL human="Repository URL" ai="repo_url_input" />
            </h3>
            <div className="flex gap-2">
              <input
                type="url"
                className="input-field flex-1"
                placeholder={
                  biMode === "ai" ? "https://github.com/org/repo" : "https://github.com/org/repo"
                }
                value={config.existingRepoUrl}
                onChange={(e) => setExistingRepoUrl(e.target.value)}
              />
              <button
                onClick={handleScan}
                disabled={scanning || !config.existingRepoUrl}
                className="btn-primary flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <ScanIcon size={14} />
                <BL human={scanning ? "Scanning…" : "Scan"} ai={scanning ? "scanning" : "scan"} />
              </button>
            </div>
            <p className="text-xs mt-2" style={{ color: "var(--ink-faint)" }}>
              <BL
                human="The crew will detect your stack and only generate what's missing."
                ai="SCAN_DETECTS: runtime|framework|styling|api|auth|db | GENERATES: gaps_only"
              />
            </p>
          </div>

          {/* Scan console */}
          {(scanning || config.repositoryScan || scanError) && (
            <div className="terminal animate-fade-in">
              {scanLog.map((line, i) => (
                <div
                  key={i}
                  className={
                    line.startsWith("✓")
                      ? "log-success"
                      : line.startsWith("⚠")
                        ? "log-qa"
                        : "log-orchestrator"
                  }
                >
                  {line}
                </div>
              ))}
              {scanning && (
                <span className="cursor-blink" style={{ color: "var(--acid)" }}>
                  ▌
                </span>
              )}
            </div>
          )}

          {/* Reconcile panel */}
          {config.repositoryScan && (
            <div className="animate-fade-in space-y-2">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <FrameIcon size={14} />
                <BL human="Detected layers" ai="detected_layers_reconcile" />
              </h3>
              {config.repositoryScan.layers.map((det) => {
                const layer = det.layer as StackLayer;
                return (
                  <div
                    key={layer}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm ${det.status === "keep" ? "border border-[rgba(0,180,115,0.3)] bg-[rgba(0,180,115,0.05)]" : "border border-[rgba(255,107,91,0.35)] bg-[rgba(255,107,91,0.05)]"}`}
                  >
                    <span
                      className="w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold flex-none"
                      style={{
                        background: det.status === "keep" ? "var(--success)" : "var(--coral)",
                        color: "#fff",
                      }}
                    >
                      {det.status === "keep" ? "✓" : "!"}
                    </span>
                    <span className="font-semibold min-w-24 text-xs">
                      {STACK[layer] ? (biMode === "ai" ? STACK[layer].labelAI : STACK[layer].label) : det.layer}
                    </span>
                    <span className="flex-1 text-xs" style={{ color: "var(--ink-dim)" }}>
                      {det.detected}
                    </span>
                    <span
                      className="text-[10px] font-bold rounded-full px-2 py-0.5"
                      style={
                        det.status === "keep"
                          ? {
                              background: "#fff",
                              border: "1px solid rgba(0,180,115,0.4)",
                              color: "var(--teal-dark)",
                            }
                          : {
                              background: "var(--ink)",
                              color: "#fff",
                            }
                      }
                    >
                      {det.status === "keep"
                        ? biMode === "ai"
                          ? "keep"
                          : "Keep"
                        : biMode === "ai"
                          ? "gap"
                          : "Gap — fill"}
                    </span>
                  </div>
                );
              })}
              {config.repositoryScan.productDNA && (
                <div className="mt-4 rounded-xl p-4" style={{ background: "var(--panel-2)", border: "1px solid var(--line)" }}>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider">Product DNA</span>
                    <span className="text-[10px] font-bold" style={{ color: "var(--teal-dark)" }}>{Math.round(config.repositoryScan.productDNA.confidence * 100)}% confidence</span>
                  </div>
                  <p className="text-sm leading-relaxed mb-3">{config.repositoryScan.productDNA.productPurpose}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div><span className="font-bold">Personality</span><p style={{ color: "var(--ink-dim)" }}>{config.repositoryScan.productDNA.personality.voice}</p></div>
                    <div><span className="font-bold">Core functions</span><p style={{ color: "var(--ink-dim)" }}>{config.repositoryScan.productDNA.coreFunctions.slice(0, 4).map((f) => f.name).join(" · ") || "Needs human confirmation"}</p></div>
                  </div>
                  {config.repositoryScan.productDNA.aiBehavior.usesAI && <p className="mt-3 text-xs" style={{ color: "var(--violet)" }}>AI behavior detected: {config.repositoryScan.productDNA.aiBehavior.providers.join(", ") || "provider inferred"} · {config.repositoryScan.productDNA.aiBehavior.tools.length} tool patterns · {config.repositoryScan.productDNA.aiBehavior.streaming ? "streaming" : "non-streaming"}</p>}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Compatibility constraints expander */}
      <div className="mt-6">
        <button
          onClick={() => setShowCompat((v) => !v)}
          className="w-full flex items-center justify-between rounded-2xl px-4 py-3 transition-all"
          style={{
            background: showCompat ? "var(--panel)" : "var(--panel-2)",
            border: "1px solid var(--line)",
          }}
        >
          <div className="flex items-center gap-2">
            <CpuIcon size={14} style={{ color: "var(--acid)" }} />
            <span className="text-sm font-semibold">
              <BL human="Compatibility constraints" ai="COMPAT_CONSTRAINTS" />
            </span>
            {config.compatibility.legacyMode && (
              <span
                className="text-[9px] font-bold uppercase rounded-full px-2 py-0.5"
                style={{ background: "var(--coral)", color: "#fff" }}
              >
                <BL human="Legacy mode" ai="legacy=true" />
              </span>
            )}
          </div>
          {showCompat ? <ChevronUpIcon size={14} /> : <ChevronDownIcon size={14} />}
        </button>

        {showCompat && (
          <div
            className="rounded-b-2xl px-4 pb-4 pt-3 space-y-3"
            style={{ background: "var(--panel)", border: "1px solid var(--line)", borderTop: "none" }}
          >
            <p className="text-xs" style={{ color: "var(--ink-dim)" }}>
              <BL
                human="Agents will read these constraints and flex package versions, APIs, and runtime choices to match. Leave blank to use latest stable."
                ai="VERSION_FLEX: agents_adjust_pkg_versions+apis+runtime | blank=use_latest_stable"
              />
            </p>

            <div className="grid grid-cols-2 gap-3">
              {([
                { key: "nodeVersion" as const, label: "Min Node.js", labelAI: "min_node", placeholder: "e.g. 18" },
                { key: "browserTarget" as const, label: "Browser target", labelAI: "browser_target", placeholder: "e.g. Chrome 90" },
                { key: "iosVersion" as const, label: "Min iOS", labelAI: "min_ios", placeholder: "e.g. 15" },
                { key: "androidVersion" as const, label: "Min Android API", labelAI: "min_android", placeholder: "e.g. 29" },
              ] as const).map(({ key, label, labelAI, placeholder }) => (
                <div key={key}>
                  <label className="text-[10px] font-semibold block mb-1" style={{ color: "var(--ink-dim)" }}>
                    <BL human={label} ai={labelAI} />
                  </label>
                  <input
                    type="text"
                    value={config.compatibility[key]}
                    onChange={(e) =>
                      setCompatibility({ ...config.compatibility, [key]: e.target.value })
                    }
                    placeholder={placeholder}
                    className="w-full rounded-xl px-3 py-2 text-xs"
                    style={{
                      background: "var(--panel-2)",
                      border: "1px solid var(--line)",
                      color: "var(--ink)",
                      outline: "none",
                    }}
                  />
                </div>
              ))}
            </div>

            <div>
              <label className="text-[10px] font-semibold block mb-1" style={{ color: "var(--ink-dim)" }}>
                <BL human="Custom constraints" ai="custom_constraints" />
              </label>
              <textarea
                value={config.compatibility.customConstraints}
                onChange={(e) =>
                  setCompatibility({ ...config.compatibility, customConstraints: e.target.value })
                }
                placeholder="e.g. Must work offline, no native modules, FIPS-compliant crypto only"
                rows={2}
                className="w-full rounded-xl px-3 py-2 text-xs resize-none"
                style={{
                  background: "var(--panel-2)",
                  border: "1px solid var(--line)",
                  color: "var(--ink)",
                  outline: "none",
                }}
              />
            </div>

            <div className="flex items-center justify-between">
              <div>
                <div className="text-[11px] font-semibold">
                  <BL human="Legacy mode" ai="legacy_mode" />
                </div>
                <div className="text-[10px]" style={{ color: "var(--ink-faint)" }}>
                  <BL
                    human="Prefer LTS/stable over latest for all packages"
                    ai="prefer_lts=true | avoid_latest=true"
                  />
                </div>
              </div>
              <button
                onClick={() =>
                  setCompatibility({ ...config.compatibility, legacyMode: !config.compatibility.legacyMode })
                }
                className="w-9 h-5 rounded-full flex-none transition-all relative"
                style={{
                  background: config.compatibility.legacyMode ? "var(--coral)" : "var(--line)",
                }}
                aria-label="Toggle legacy mode"
              >
                <span
                  className="absolute top-0.5 w-4 h-4 rounded-full transition-all"
                  style={{
                    background: "#fff",
                    left: config.compatibility.legacyMode ? "calc(100% - 18px)" : "2px",
                  }}
                />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* CTA */}
      <div className="mt-8 flex items-center justify-between">
        <p className="text-xs" style={{ color: "var(--ink-faint)" }}>
          <BL
            human="You can jump back to any completed step at any time."
            ai="NAVIGATION: back_to_any_completed_step_allowed"
          />
        </p>
        <button onClick={next} className="btn-yellow flex items-center gap-2">
          <SparklesIcon size={14} />
          <BL human="Configure stack" ai="next→stack_config" />
        </button>
      </div>
    </div>
  );
}
