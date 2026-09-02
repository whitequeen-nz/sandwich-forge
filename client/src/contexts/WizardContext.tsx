import React, { createContext, useContext, useState, useCallback, useEffect } from "react";
import {
  defaultWizardConfig,
  type WizardConfig,
  type StackLayer,
  type StubDepth,
  type WizardMode,
} from "@/lib/wizardData";

export const WIZARD_STEPS = [
  { id: 0, label: "Mode", labelAI: "mode_select" },
  { id: 1, label: "Stack", labelAI: "stack_config" },
  { id: 2, label: "Features", labelAI: "feature_flags" },
  { id: 3, label: "The Sauce", labelAI: "in_app_templates", optional: true },
  { id: 4, label: "Packages", labelAI: "pkg_mcp", optional: true },
  { id: 5, label: "Crew", labelAI: "agent_crew" },
  { id: 6, label: "Review", labelAI: "review_blueprint" },
  { id: 7, label: "Build", labelAI: "build_exec" },
  { id: 8, label: "Done", labelAI: "output_result" },
] as const;

export type WizardStep = (typeof WIZARD_STEPS)[number]["id"];

interface WizardContextValue {
  step: WizardStep;
  maxReached: WizardStep;
  config: WizardConfig;
  activeBuildId: number | null;
  showingGallery: boolean;

  goTo: (step: WizardStep) => void;
  next: () => void;
  back: () => void;

  setMode: (mode: WizardMode) => void;
  setStack: (layer: StackLayer, optionId: string) => void;
  toggleFeature: (id: string) => void;
  togglePackage: (id: string) => void;
  toggleMcp: (id: string) => void;
  setScanPolicy: (p: 0 | 1 | 2) => void;
  toggleAgent: (id: string) => void;
  setStubDepth: (d: StubDepth) => void;
  toggleClaimedLayer: (layer: StackLayer) => void;
  setProjectName: (name: string) => void;
  setDefaultLocales: (locales: string[]) => void;
  setExistingRepoUrl: (url: string) => void;
  setRepositoryScan: (scan: import('@/lib/wizardData').RepositoryScanResult | undefined) => void;
  setActiveBuildId: (id: number | null) => void;
  resetWizard: () => void;
  loadConfig: (config: WizardConfig) => void;
  skipGallery: () => void;
  goHome: () => void;
  openRecipeSummary: () => void;
  togglePeerReview: (agentId: string) => void;
  setCompatibility: (c: import('@/lib/wizardData').CompatibilityConstraints) => void;
}

const WizardContext = createContext<WizardContextValue>({} as WizardContextValue);

const ACTIVE_BUILD_KEY = "sandwich-active-build-id";
const WIZARD_UI_KEY = "sandwich-wizard-ui";

function readStoredBuildId(): number | null {
  try {
    const raw = localStorage.getItem(ACTIVE_BUILD_KEY);
    const n = raw ? Number(raw) : NaN;
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

function clampStep(n: unknown): WizardStep {
  const v = typeof n === "number" ? n : Number(n);
  if (!Number.isInteger(v) || v < 0 || v > 8) return 0;
  return v as WizardStep;
}

function readStoredUi(): { step: WizardStep; maxReached: WizardStep; showingGallery: boolean } {
  try {
    const raw = localStorage.getItem(WIZARD_UI_KEY);
    if (!raw) return { step: 0, maxReached: 0, showingGallery: true };
    const parsed = JSON.parse(raw) as { step?: unknown; maxReached?: unknown; showingGallery?: unknown };
    const step = clampStep(parsed.step);
    const maxReached = clampStep(parsed.maxReached);
    return {
      step,
      maxReached: maxReached < step ? step : maxReached,
      showingGallery: parsed.showingGallery !== false,
    };
  } catch {
    return { step: 0, maxReached: 0, showingGallery: true };
  }
}

export function WizardProvider({ children }: { children: React.ReactNode }) {
  const [activeBuildId, setActiveBuildIdRaw] = useState<number | null>(readStoredBuildId);
  const initialUi = readStoredUi();
  const [step, setStep] = useState<WizardStep>(initialUi.step);
  const [maxReached, setMaxReached] = useState<WizardStep>(initialUi.maxReached);
  const [showingGallery, setShowingGallery] = useState(() => {
    try {
      if (!localStorage.getItem(WIZARD_UI_KEY)) {
        const saved = localStorage.getItem("sandwich-wizard-config");
        if (saved && JSON.parse(saved)?.repositoryScan) return false;
      }
    } catch {
      /* ignore */
    }
    return initialUi.showingGallery;
  });
  useEffect(() => {
    try {
      localStorage.setItem(WIZARD_UI_KEY, JSON.stringify({ step, maxReached, showingGallery }));
    } catch {
      /* ignore quota */
    }
  }, [step, maxReached, showingGallery]);

  const setActiveBuildId = useCallback((id: number | null) => {
    setActiveBuildIdRaw(id);
    try {
      if (id == null) localStorage.removeItem(ACTIVE_BUILD_KEY);
      else localStorage.setItem(ACTIVE_BUILD_KEY, String(id));
    } catch {
      /* ignore quota */
    }
  }, []);

  // Restore config from localStorage on mount (survives mobile app-switching)
  const [config, setConfigRaw] = useState<WizardConfig>(() => {
    try {
      const saved = localStorage.getItem("sandwich-wizard-config");
      if (saved) {
        const parsed = JSON.parse(saved);
        // Restore Sets from arrays
        parsed.features = new Set(parsed.features ?? []);
        parsed.packages = new Set(parsed.packages ?? []);
        parsed.mcpServers = new Set(parsed.mcpServers ?? []);
        parsed.claimedLayers = new Set(parsed.claimedLayers ?? []);
        return parsed as WizardConfig;
      }
    } catch { /* ignore */ }
    return defaultWizardConfig();
  });

  // Persist config to localStorage on every change
  const setConfig = React.useCallback((updater: WizardConfig | ((prev: WizardConfig) => WizardConfig)) => {
    setConfigRaw((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      try {
        const serializable = {
          ...next,
          features: Array.from(next.features),
          packages: Array.from(next.packages),
          mcpServers: Array.from(next.mcpServers),
          claimedLayers: Array.from(next.claimedLayers),
        };
        localStorage.setItem("sandwich-wizard-config", JSON.stringify(serializable));
      } catch { /* ignore quota errors */ }
      return next;
    });
  }, []);

  const goTo = useCallback(
    (s: WizardStep) => {
      if (s <= maxReached || s === step + 1) {
        setStep(s);
        if (s > maxReached) setMaxReached(s);
      }
    },
    [maxReached, step]
  );

  const next = useCallback(() => {
    if (showingGallery) {
      setShowingGallery(false);
      return;
    }
    const ns = Math.min(step + 1, 8) as WizardStep;
    setStep(ns);
    if (ns > maxReached) setMaxReached(ns);
  }, [step, maxReached, showingGallery]);

  const back = useCallback(() => {
    setStep((s) => Math.max(s - 1, 0) as WizardStep);
  }, []);

  const setMode = useCallback((mode: WizardMode) => {
    setConfig((c) => ({ ...c, mode }));
  }, []);

  const setStack = useCallback((layer: StackLayer, optionId: string) => {
    setConfig((c) => ({ ...c, stack: { ...c.stack, [layer]: optionId } }));
  }, []);

  const toggleFeature = useCallback((id: string) => {
    setConfig((c) => {
      const next = new Set(c.features);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return { ...c, features: next };
    });
  }, []);

  const togglePackage = useCallback((id: string) => {
    setConfig((c) => {
      const next = new Set(c.packages);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return { ...c, packages: next };
    });
  }, []);

  const toggleMcp = useCallback((id: string) => {
    setConfig((c) => {
      const next = new Set(c.mcpServers);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return { ...c, mcpServers: next };
    });
  }, []);

  const setScanPolicy = useCallback((p: 0 | 1 | 2) => {
    setConfig((c) => ({ ...c, scanPolicy: p }));
  }, []);

  const toggleAgent = useCallback((id: string) => {
    setConfig((c) => ({
      ...c,
      agents: { ...c.agents, [id]: !c.agents[id] },
    }));
  }, []);

  const setStubDepth = useCallback((d: StubDepth) => {
    setConfig((c) => ({ ...c, stubDepth: d }));
  }, []);

  const toggleClaimedLayer = useCallback((layer: StackLayer) => {
    setConfig((c) => {
      const next = new Set(c.claimedLayers);
      if (next.has(layer)) next.delete(layer);
      else next.add(layer);
      return { ...c, claimedLayers: next };
    });
  }, []);

  const setProjectName = useCallback((name: string) => {
    setConfig((c) => ({ ...c, projectName: name }));
  }, []);

  const setDefaultLocales = useCallback((locales: string[]) => {
    setConfig((c) => ({ ...c, defaultLocales: locales }));
  }, []);

  const setExistingRepoUrl = useCallback((url: string) => {
    setConfig((c) => ({ ...c, existingRepoUrl: url, repositoryScan: undefined }));
  }, []);

  const setRepositoryScan = useCallback((scan: import('@/lib/wizardData').RepositoryScanResult | undefined) => {
    setConfig((c) => ({ ...c, repositoryScan: scan }));
  }, []);

  const togglePeerReview = useCallback((agentId: string) => {
    setConfig((c) => ({
      ...c,
      peerReview: { ...c.peerReview, [agentId]: !c.peerReview[agentId] },
    }));
  }, []);

  const setCompatibility = useCallback(
    (compat: import('@/lib/wizardData').CompatibilityConstraints) => {
      setConfig((c) => ({ ...c, compatibility: compat }));
    },
    []
  );

  const resetWizard = useCallback(() => {
    setConfig(defaultWizardConfig());
    setStep(0);
    setMaxReached(0);
    setShowingGallery(true);
  }, []);

  const loadConfig = useCallback((cfg: WizardConfig) => {
    setConfig(cfg);
    // When loading from gallery, land on Mode (step 0) so user can review/adjust
    setStep(0);
    setMaxReached(0);
  }, []);

  const skipGallery = useCallback(() => {
    setShowingGallery(false);
  }, []);

  const goHome = useCallback(() => {
    setShowingGallery(true);
  }, []);

  const openRecipeSummary = useCallback(() => {
    setShowingGallery(false);
    setStep(6);
    setMaxReached((m) => (m < 6 ? 6 : m) as WizardStep);
  }, []);

  return (
    <WizardContext.Provider
      value={{
        step,
        maxReached,
        config,
        activeBuildId,
        goTo,
        next,
        back,
        showingGallery,
        skipGallery,
        goHome,
        openRecipeSummary,
        setMode,
        setStack,
        toggleFeature,
        togglePackage,
        toggleMcp,
        setScanPolicy,
        toggleAgent,
        setStubDepth,
        toggleClaimedLayer,
        setProjectName,
        setDefaultLocales,
        setExistingRepoUrl,
        setRepositoryScan,
        setActiveBuildId,
        resetWizard,
        loadConfig,
        togglePeerReview,
        setCompatibility,
      }}
    >
      {children}
    </WizardContext.Provider>
  );
}

export function useWizard() {
  return useContext(WizardContext);
}
