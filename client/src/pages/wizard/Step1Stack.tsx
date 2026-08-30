import { useWizard } from "@/contexts/WizardContext";
import { useBilingual, BL } from "@/contexts/BilingualContext";
import { STACK, type StackLayer } from "@/lib/wizardData";
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon } from "lucide-react";

const LAYER_ORDER: StackLayer[] = [
  "runtime",
  "framework",
  "styling",
  "api",
  "auth",
  "database",
  "payments",
  // modelGateway removed from wizard — set via Settings cog (requires API keys)
  "storage",
  "email",
  "deploy",
];

export default function Step1Stack() {
  const { config, setStack, next, back } = useWizard();
  const { mode: biMode } = useBilingual();

  return (
    <div className="animate-fade-in py-4">
      <div className="mb-6">
        <h2
          className="text-3xl font-bold tracking-tight mb-2"
          style={{ letterSpacing: "-0.03em" }}
        >
          <BL human="Pick your stack" ai="CONFIGURE_STACK_LAYERS" />
        </h2>
        <p style={{ color: "var(--ink-dim)", fontSize: "14px", lineHeight: 1.6 }}>
          <BL
            human="One choice per layer. The crew will wire them together. You can add custom components using the + tile."
            ai="SELECT_ONE_PER_LAYER | CREW_WIRES_INTEGRATION | CUSTOM_VIA_ADD_YOUR_OWN_TILE"
          />
        </p>
      </div>

      <div className="space-y-5">
        {LAYER_ORDER.map((layer) => {
          const layerData = STACK[layer];
          const selected = config.stack[layer];
          const isClaimed = config.claimedLayers.has(layer);

          return (
            <div key={layer}>
              <div className="flex items-center gap-2 mb-2">
                <span className="font-bold text-sm">
                  {biMode === "ai" ? layerData.labelAI : layerData.label}
                </span>
                {isClaimed && (
                  <span
                    className="text-[9px] font-bold uppercase tracking-wider rounded-full px-2 py-0.5"
                    style={{ background: "var(--acid)", color: "var(--ink)", border: "1px solid var(--ink)" }}
                  >
                    {biMode === "ai" ? "claimed" : "Yours"}
                  </span>
                )}
              </div>

              <div
                className={`grid gap-2 ${isClaimed ? "opacity-50 pointer-events-none" : ""}`}
                style={{
                  gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))",
                }}
              >
                {layerData.options.map((opt) => {
                  const isSel = selected === opt.id;
                  const isCustom = opt.id.startsWith("custom-") || opt.id.startsWith("none-");

                  return (
                    <button
                      key={opt.id}
                      onClick={() => setStack(layer, opt.id)}
                      className={`stack-opt text-left ${isSel ? (isCustom ? "sel" : "sel") : ""}`}
                      style={
                        isSel
                          ? {
                              borderColor: "var(--ink)",
                              boxShadow: "0 0 0 1px var(--ink) inset",
                              background: opt.recommended ? "var(--acid)" : "var(--panel)",
                            }
                          : {}
                      }
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xl">{opt.em}</span>
                        <div className="flex items-center gap-1">
                          {opt.recommended && !isSel && (
                            <span
                              className="text-[8px] font-bold uppercase tracking-wider rounded-full px-1.5 py-0.5"
                              style={{
                                background: "var(--acid-light)",
                                color: "var(--acid-dark)",
                              }}
                            >
                              rec
                            </span>
                          )}
                          {isSel && (
                            <span
                              className="w-4 h-4 rounded-full flex items-center justify-center"
                              style={{ background: "var(--ink)", color: "#fff" }}
                            >
                              <CheckIcon size={9} strokeWidth={3} />
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="font-bold text-xs">{opt.name}</div>
                      <div
                        className="text-[10px] leading-snug mt-0.5"
                        style={{ color: isSel && opt.recommended ? "var(--ink)" : "var(--ink-dim)" }}
                      >
                        {opt.desc}
                      </div>
                      <div
                        className="mt-1.5 text-[10px] font-semibold"
                        style={{
                          fontFamily: "DM Mono, monospace",
                          color:
                            opt.price === "free"
                              ? "var(--success)"
                              : opt.price === "usage"
                                ? "var(--amber)"
                                : "var(--ink-dim)",
                        }}
                      >
                        {opt.price}
                      </div>
                    </button>
                  );
                })}
              </div>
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
          <BL human="Features" ai="next→feature_flags" />
          <ArrowRightIcon size={14} />
        </button>
      </div>
    </div>
  );
}
