import { useState } from "react";
import { useWizard } from "@/contexts/WizardContext";
import { useBilingual, BL } from "@/contexts/BilingualContext";
import { FEATURES } from "@/lib/wizardData";
import { ArrowLeftIcon, ArrowRightIcon, ChevronDownIcon, LockIcon } from "lucide-react";

export default function Step2Features() {
  const { config, toggleFeature, next, back } = useWizard();
  const { mode: biMode } = useBilingual();
  const [expanded, setExpanded] = useState<Set<string>>(new Set(["ui-foundation", "auth"]));

  const toggleExpand = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const countSelected = (moduleId: string) => {
    const mod = FEATURES.find((f) => f.id === moduleId);
    if (!mod) return 0;
    return mod.subFeatures.filter((sf) => config.features.has(sf.id)).length;
  };

  return (
    <div className="animate-fade-in py-4">
      <div className="mb-6">
        <h2
          className="text-3xl font-bold tracking-tight mb-2"
          style={{ letterSpacing: "-0.03em" }}
        >
          <BL human="Choose features" ai="CONFIGURE_FEATURE_FLAGS" />
        </h2>
        <p style={{ color: "var(--ink-dim)", fontSize: "14px", lineHeight: 1.6 }}>
          <BL
            human="Expand each module to toggle individual features. Locked items are non-negotiable — they ship with every build."
            ai="EXPAND_MODULES | TOGGLE_SUB_FEATURES | LOCKED=always_included | LOCK_REASON=non_negotiable"
          />
        </p>
      </div>

      <div className="space-y-2">
        {FEATURES.map((mod) => {
          const isOpen = expanded.has(mod.id);
          const selected = countSelected(mod.id);
          const total = mod.subFeatures.length;

          return (
            <div key={mod.id} className="feat-card">
              {/* Header */}
              <button
                className="feat-card-header w-full"
                onClick={() => toggleExpand(mod.id)}
              >
                <div className="flex items-center gap-3">
                  <span className="text-2xl">{mod.em}</span>
                  <div className="text-left">
                    <div className="font-bold text-sm">
                      <BL human={mod.label} ai={mod.labelAI} />
                    </div>
                    <div
                      className="text-xs mt-0.5 hidden sm:block"
                      style={{ color: "var(--ink-faint)" }}
                    >
                      {biMode === "ai" ? mod.descAI : mod.desc}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-none">
                  <span
                    className="text-xs font-semibold rounded-full px-2 py-0.5"
                    style={{
                      background:
                        selected === total ? "var(--success)" : "var(--panel-2)",
                      color: selected === total ? "#fff" : "var(--ink-dim)",
                      border: "1px solid var(--line)",
                    }}
                  >
                    {selected}/{total}
                  </span>
                  <ChevronDownIcon
                    size={16}
                    style={{
                      color: "var(--ink-faint)",
                      transform: isOpen ? "rotate(180deg)" : "rotate(0deg)",
                      transition: "transform 0.2s",
                    }}
                  />
                </div>
              </button>

              {/* Sub-features */}
              {isOpen && (
                <div
                  className="px-4 pb-4 space-y-1.5 animate-fade-in"
                  style={{ borderTop: "1px solid var(--line-soft)" }}
                >
                  <div className="pt-3 text-xs mb-2" style={{ color: "var(--ink-faint)" }}>
                    {biMode === "ai" ? mod.descAI : mod.desc}
                  </div>
                  {mod.subFeatures.map((sf) => {
                    const isOn = config.features.has(sf.id);
                    const isLocked = sf.locked;

                    return (
                      <div
                        key={sf.id}
                        className={`flex items-center gap-3 rounded-lg px-3 py-2.5 transition-all ${isLocked ? "opacity-70" : "cursor-pointer hover:bg-[var(--panel-2)]"}`}
                        onClick={() => !isLocked && toggleFeature(sf.id)}
                        style={{
                          border: "1px solid var(--line-soft)",
                          background: isOn ? "var(--panel)" : "transparent",
                        }}
                      >
                        {/* Toggle */}
                        <div
                          className="w-8 h-4 rounded-full flex-none transition-all relative"
                          style={{
                            background: isOn ? "var(--ink)" : "var(--line)",
                          }}
                        >
                          <span
                            className="absolute top-0.5 w-3 h-3 rounded-full transition-all"
                            style={{
                              background: "#fff",
                              left: isOn ? "calc(100% - 14px)" : "2px",
                            }}
                          />
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-semibold">
                            <BL human={sf.label} ai={sf.labelAI} />
                          </div>
                        </div>

                        {isLocked && (
                          <div
                            className="flex items-center gap-1 text-[10px] font-semibold rounded-full px-2 py-0.5 flex-none"
                            style={{
                              background: "var(--acid)",
                              color: "var(--ink)",
                            }}
                          >
                            <LockIcon size={8} />
                            <BL human="Always on" ai="locked=true" />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Navigation */}
      <div className="mt-8 flex items-center justify-between">
        <button onClick={back} className="btn-secondary flex items-center gap-2">
          <ArrowLeftIcon size={14} />
          <BL human="Back" ai="back" />
        </button>
        <button onClick={next} className="btn-yellow flex items-center gap-2">
          <BL human="Packages" ai="next→pkg_mcp" />
          <ArrowRightIcon size={14} />
        </button>
      </div>
    </div>
  );
}
