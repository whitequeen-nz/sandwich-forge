/**
 * BiambientPeach — thin React wrapper for PeachyWeb.mount()
 *
 * The actual Peach component is the canonical vanilla JS build at
 * client/public/peachyweb.js (sourced from the biambient-peach skill).
 * This file:
 *   1. Injects /peachyweb.js into the page once
 *   2. Calls PeachyWeb.mount() with Sandwich-specific config
 *   3. Exposes PeachyWeb.log() / checkOp() / getPolicy() via React context
 *
 * To update the Peach component, replace client/public/peachyweb.js with
 * the latest build from the biambient-peach skill — no React code changes needed.
 */

import { useEffect, createContext, useContext, useRef, type ReactNode } from "react";

// ── Types ──────────────────────────────────────────────────────────────────────

export type ManifestOp = {
  name: string;
  args: string;
  writeOp: boolean;
  destructive: boolean;
};

export type Policy = {
  bilingual: boolean;
  readOnly: boolean;
  requireApproval: boolean;
  noDelete: boolean;
};

export type CheckResult = {
  allowed: boolean;
  reason?: string;
  pendingApproval?: boolean;
};

export type PeachAPI = {
  log: (
    actor: "agent" | "human" | "system",
    action: string,
    detail: unknown,
    meta?: { blocked?: boolean; reason?: string }
  ) => void;
  checkOp: (opName: string, actor: "agent" | "human") => CheckResult;
  getPolicy: () => Policy;
};

// ── Sandwich manifest ──────────────────────────────────────────────────────────
// These are the actual agent operations Sandwich can perform.
// writeOp: true  → blocked when readOnly is on
// destructive: true → blocked when noDelete is on

const SANDWICH_MANIFEST: ManifestOp[] = [
  { name: "list_builds",    args: "",              writeOp: false, destructive: false },
  { name: "get_build",      args: "buildId",       writeOp: false, destructive: false },
  { name: "get_build_logs", args: "buildId",       writeOp: false, destructive: false },
  { name: "start_build",    args: "config",        writeOp: true,  destructive: false },
  { name: "approve_hitl",   args: "buildId",       writeOp: true,  destructive: false },
  { name: "reject_hitl",    args: "buildId",       writeOp: true,  destructive: false },
  { name: "rerun_build",    args: "buildId",       writeOp: true,  destructive: false },
  { name: "create_repo",    args: "config",        writeOp: true,  destructive: false },
  { name: "save_recipe",    args: "config",        writeOp: true,  destructive: false },
  { name: "delete_recipe",  args: "recipeId",      writeOp: true,  destructive: true  },
  { name: "delete_build",   args: "buildId",       writeOp: true,  destructive: true  },
];

// ── Context ────────────────────────────────────────────────────────────────────

const PeachContext = createContext<PeachAPI>({
  log: () => {},
  checkOp: () => ({ allowed: true }),
  getPolicy: () => ({ bilingual: true, readOnly: true, requireApproval: false, noDelete: true }),
});

export function usePeach(): PeachAPI {
  return useContext(PeachContext);
}

// ── Global declaration ─────────────────────────────────────────────────────────

declare global {
  interface Window {
    PeachyWeb?: {
      mount: (config: {
        appId: string;
        appName: string;
        policy?: Partial<Policy>;
        manifest?: ManifestOp[];
        onPolicyChange?: (policy: Policy) => void;
      }) => void;
      log: PeachAPI["log"];
      checkOp: PeachAPI["checkOp"];
      getPolicy: PeachAPI["getPolicy"];
    };
  }
}

// ── Component ──────────────────────────────────────────────────────────────────

type Props = { children?: ReactNode };

export default function BiambientPeach({ children }: Props) {
  const mounted = useRef(false);

  useEffect(() => {
    if (mounted.current) return;

    function doMount() {
      if (!window.PeachyWeb) return;
      window.PeachyWeb.mount({
        appId:   "sandwich-agentic-forge",
        appName: "Sandwich",
        policy:  { bilingual: true, readOnly: false, requireApproval: false, noDelete: false },
        manifest: SANDWICH_MANIFEST,
        onPolicyChange(p) {
          // Log policy changes to the Sandwich build console if a build is active
          window.PeachyWeb?.log("system", "policy_changed", p, {});
        },
      });
      // Log session start per integration guide
      window.PeachyWeb.log("system", "session_start", { app: "sandwich", v: "1.0" }, {});
      mounted.current = true;
    }

    if (window.PeachyWeb) {
      doMount();
      return;
    }

    if (!document.getElementById("peachyweb-script")) {
      const script = document.createElement("script");
      script.id  = "peachyweb-script";
      script.src = "/peachyweb.js";
      script.onload = doMount;
      document.head.appendChild(script);
    } else {
      const iv = setInterval(() => {
        if (window.PeachyWeb) { clearInterval(iv); doMount(); }
      }, 50);
      return () => clearInterval(iv);
    }
  }, []);

  const api: PeachAPI = {
    log:       (...args) => window.PeachyWeb?.log(...args),
    checkOp:   (...args) => window.PeachyWeb?.checkOp(...args) ?? { allowed: true },
    getPolicy: ()        => window.PeachyWeb?.getPolicy() ?? {
      bilingual: true, readOnly: false, requireApproval: false, noDelete: false,
    },
  };

  return (
    <PeachContext.Provider value={api}>
      {children}
    </PeachContext.Provider>
  );
}
