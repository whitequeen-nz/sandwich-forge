import { useBilingual, BL } from "@/contexts/BilingualContext";
import { ArrowLeftIcon, ArrowRightIcon, FlameIcon, SparklesIcon } from "lucide-react";
import { useWizard } from "@/contexts/WizardContext";

// ── The Sauce — In-App Templates ─────────────────────────────────────────────
//
// 14 ready-made UI template sections that agents wire up (routes, components,
// stub functions) so they exist and work structurally in the built repo.
//
// The builder picks what they need — agents handle the rest.
// Full spec: /workspace/sandwich-forge/references/the-sauce/spec.md
//
// STATUS: UI shell only — wiring coming in a future sprint.

const SAUCE_TEMPLATES = [
  { id: "design-system",   em: "🎨", name: "Design System",         desc: "Freeform brand tokens — accent, fonts, spacing, radius. Drives all other templates." ,  required: true },
  { id: "profile",         em: "👤", name: "User Profile",           desc: "Avatar, email, password change, reset flow, delete account.", deps: ["login"] },
  { id: "login",           em: "🔐", name: "Login Screen",           desc: "Email/password, social login, PIN variant, forgot password.", deps: ["design-system"] },
  { id: "admin",           em: "🛡️", name: "Admin Panel",            desc: "Users, roles, activity log, billing, feature flags.", deps: ["connectors"] },
  { id: "connectors",      em: "🔌", name: "API / Connectors",       desc: "REST APIs, MCP servers, social sign-in, sharing providers, webhooks.", deps: ["admin"] },
  { id: "llm-byok",        em: "🤖", name: "LLM / AI (BYOK)",        desc: "Provider keys, model picker, fallback order, kill switches.", deps: ["admin", "connectors"] },
  { id: "onboarding",      em: "🚀", name: "Onboarding Flow",        desc: "Step sequence builder — image slots, copy, video, skip/resume.", deps: ["design-system"] },
  { id: "seo",             em: "📈", name: "SEO & Growth",           desc: "Global SEO, Local/GEO, AEO, keywords, backlinks, affiliate links.", deps: ["design-system"] },
  { id: "security",        em: "🔒", name: "Security & Sessions",    desc: "2FA setup, active sessions, remote logout.", deps: ["profile", "login"] },
  { id: "notifications",   em: "🔔", name: "Notifications & Comms",  desc: "Per-event prefs, transactional email templates with live preview.", deps: ["design-system"] },
  { id: "legal",           em: "📋", name: "Legal & Compliance",     desc: "ToS/Privacy/Cookie pages, consent banner, data export requests.", deps: ["connectors"] },
  { id: "workspace",       em: "🏢", name: "Workspace & Team",       desc: "Org switcher, multi-tenant scoping, create/leave workspace.", deps: ["admin"] },
  { id: "developer",       em: "⚙️", name: "Developer (API & Keys)", desc: "API key management, webhooks, delivery logs. Only if app has public API." },
  { id: "error-states",    em: "🚨", name: "Error & Empty States",   desc: "404, 500, empty list states, docked help widget." },
];

const FULL_BUNDLE = SAUCE_TEMPLATES.map(t => t.id);

export default function Step3Sauce() {
  const { next, back } = useWizard();
  const { mode: biMode } = useBilingual();

  // TODO: wire selectedSauce into WizardConfig in a future sprint
  // For now this is a UI shell — selection state is local only
  const [selected, setSelected] = React.useState<Set<string>>(new Set(FULL_BUNDLE));
  const [bundleMode, setBundleMode] = React.useState(true);

  const { useState } = React;

  const toggle = (id: string) => {
    const tmpl = SAUCE_TEMPLATES.find(t => t.id === id);
    if (tmpl?.required) return; // can't deselect required
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
        // Auto-add dependencies
        tmpl?.deps?.forEach(dep => next.add(dep));
      }
      return next;
    });
    setBundleMode(false);
  };

  const selectBundle = () => {
    setSelected(new Set(FULL_BUNDLE));
    setBundleMode(true);
  };

  return (
    <div className="animate-fade-in py-4">
      <div className="mb-6">
        <h2 className="text-3xl font-bold tracking-tight mb-2" style={{ letterSpacing: "-0.03em" }}>
          <BL human="The Sauce 🥫" ai="IN_APP_TEMPLATES | door_handle_components" />
        </h2>
        <p style={{ color: "var(--ink-dim)", fontSize: "14px", lineHeight: 1.6 }}>
          <BL
            human="Ready-made admin, auth, and utility templates — the parts every app needs but nobody prototypes. Agents wire them up. You focus on what makes your app unique."
            ai="SAUCE=in_app_templates | agents_wire_structure | builder_owns_content"
          />
        </p>
      </div>

      {/* Full Bundle tile */}
      <button
        onClick={selectBundle}
        className={`w-full text-left rounded-2xl p-5 mb-4 transition-all border-2 ${bundleMode ? "border-[var(--ink)]" : "border-[var(--line)]"}`}
        style={{ background: bundleMode ? "var(--acid)" : "var(--panel)" }}
      >
        <div className="flex items-center gap-3 mb-2">
          <FlameIcon size={20} style={{ color: bundleMode ? "var(--ink)" : "var(--acid)" }} />
          <span className="font-bold text-base">
            <BL human="Full Bundle — The Complete Sauce" ai="SAUCE=full_bundle | all_14_templates" />
          </span>
          {bundleMode && (
            <span className="ml-auto text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full" style={{ background: "var(--ink)", color: "#fff" }}>
              Selected
            </span>
          )}
        </div>
        <p className="text-sm" style={{ color: bundleMode ? "var(--ink)" : "var(--ink-dim)", lineHeight: 1.5 }}>
          <BL
            human="All 14 templates, wired together, dependencies auto-resolved. Most apps need all of these. Recommended."
            ai="bundle=all | deps=auto_resolved | recommended=true"
          />
        </p>
      </button>

      {/* Divider */}
      <div className="flex items-center gap-3 my-5">
        <div className="flex-1 h-px" style={{ background: "var(--line)" }} />
        <span className="text-xs font-semibold" style={{ color: "var(--ink-faint)" }}>or choose individually</span>
        <div className="flex-1 h-px" style={{ background: "var(--line)" }} />
      </div>

      {/* Individual tiles */}
      <div className="grid gap-2" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))" }}>
        {SAUCE_TEMPLATES.map(tmpl => {
          const isSel = selected.has(tmpl.id);
          return (
            <button
              key={tmpl.id}
              onClick={() => toggle(tmpl.id)}
              className={`stack-opt text-left ${isSel ? "sel" : ""}`}
              style={isSel ? { borderColor: "var(--ink)", boxShadow: "0 0 0 1px var(--ink) inset", background: "var(--panel)" } : {}}
            >
              <div className="text-xl mb-1">{tmpl.em}</div>
              <div className="font-bold text-xs mb-0.5">{tmpl.name}</div>
              <div className="text-[10px] leading-snug" style={{ color: "var(--ink-dim)" }}>{tmpl.desc}</div>
              {tmpl.required && (
                <div className="mt-1.5 text-[9px] font-bold uppercase tracking-widest" style={{ color: "var(--teal-dark)" }}>Always included</div>
              )}
              {tmpl.deps && !tmpl.required && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {tmpl.deps.map(dep => (
                    <span key={dep} className="text-[9px] px-1.5 py-0.5 rounded-full" style={{ background: "var(--panel-2)", color: "var(--ink-faint)", border: "1px solid var(--line)" }}>
                      +{SAUCE_TEMPLATES.find(t => t.id === dep)?.name ?? dep}
                    </span>
                  ))}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Selected count */}
      <div className="mt-4 text-xs" style={{ color: "var(--ink-faint)" }}>
        {selected.size} of {SAUCE_TEMPLATES.length} templates selected
      </div>

      {/* Navigation */}
      <div className="mt-8 flex items-center justify-between">
        <button onClick={back} className="btn-secondary flex items-center gap-2">
          <ArrowLeftIcon size={14} />
          <BL human="Back" ai="back" />
        </button>
        <button onClick={next} className="btn-yellow flex items-center gap-2">
          <BL human="Packages" ai="next→packages" />
          <ArrowRightIcon size={14} />
        </button>
      </div>
    </div>
  );
}

// Need React for useState inside the component
import React from "react";
