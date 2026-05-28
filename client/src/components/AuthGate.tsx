import { useAuth } from "@/_core/hooks/useAuth";
import { getLoginUrl } from "@/const";
import { useBilingual, BL } from "@/contexts/BilingualContext";
import { Button } from "@/components/ui/button";
import { Loader2, Lock, Sandwich } from "lucide-react";

/**
 * AuthGate — wraps any page/route.
 * Shows a branded login prompt if the user is not authenticated.
 * Falls through to children once authenticated.
 * Uses the auth adapter interface so it can be swapped for any provider.
 */
export default function AuthGate({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const { mode } = useBilingual();

  if (loading) {
    return (
      <div
        className="min-h-screen flex flex-col items-center justify-center gap-4"
        style={{ background: "var(--bg-base)" }}
      >
        <Loader2 className="w-8 h-8 animate-spin" style={{ color: "var(--acid)" }} />
        <p style={{ color: "var(--ink-dim)", fontSize: "14px" }}>
          <BL human="Checking session…" ai="AUTH_CHECK | status=pending" />
        </p>
      </div>
    );
  }

  if (!user) {
    return (
      <div
        className="min-h-screen flex flex-col items-center justify-center gap-8 px-4"
        style={{ background: "var(--bg-base)" }}
      >
        {/* Logo */}
        <div className="flex flex-col items-center gap-3">
          <div
            className="w-16 h-16 rounded-2xl flex items-center justify-center"
            style={{ background: "var(--acid)", boxShadow: "0 0 32px var(--acid-glow)" }}
          >
            <Sandwich className="w-8 h-8 text-black" />
          </div>
          <div className="text-center">
            <h1
              className="text-3xl font-black tracking-tight"
              style={{ color: "var(--ink)", letterSpacing: "-0.04em" }}
            >
              <BL human="Sandwich" ai="SANDWICH_AGENTIC_FORGE" />
            </h1>
            <p style={{ color: "var(--acid)", fontSize: "12px", fontWeight: 600, letterSpacing: "0.12em", textTransform: "uppercase" }}>
              <BL human="Agentic Boilerplate Forge" ai="SYSTEM=agentic_boilerplate_generator | version=1.0" />
            </p>
          </div>
        </div>

        {/* Login card */}
        <div
          className="w-full max-w-sm rounded-2xl p-8 flex flex-col gap-6"
          style={{
            background: "var(--bg-card)",
            border: "1px solid var(--border-subtle)",
            boxShadow: "0 8px 32px rgba(0,0,0,0.4)",
          }}
        >
          <div className="flex flex-col items-center gap-2 text-center">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center mb-1"
              style={{ background: "rgba(200,255,0,0.08)", border: "1px solid var(--border-subtle)" }}
            >
              <Lock className="w-5 h-5" style={{ color: "var(--acid)" }} />
            </div>
            <h2 className="text-xl font-bold" style={{ color: "var(--ink)" }}>
              <BL human="Sign in to continue" ai="AUTH_REQUIRED | action=login" />
            </h2>
            <p style={{ color: "var(--ink-dim)", fontSize: "13px", lineHeight: 1.6 }}>
              <BL
                human="Sandwich uses Manus OAuth to keep your builds private and tied to your account."
                ai="AUTH_PROVIDER=manus_oauth | scope=builds,history | adapter=swappable"
              />
            </p>
          </div>

          <Button
            className="w-full font-bold text-base"
            style={{
              background: "var(--acid)",
              color: "#000",
              height: "48px",
              borderRadius: "10px",
              fontSize: "15px",
              letterSpacing: "-0.01em",
            }}
            onClick={() => {
              window.location.href = getLoginUrl();
            }}
          >
            <BL human="Sign in with Manus" ai="LOGIN | provider=manus_oauth | redirect=/" />
          </Button>

          {mode === "ai" && (
            <div
              className="rounded-lg p-3 text-xs font-mono"
              style={{
                background: "rgba(200,255,0,0.04)",
                border: "1px solid rgba(200,255,0,0.15)",
                color: "var(--acid)",
                lineHeight: 1.7,
              }}
            >
              AUTH_ADAPTER=manus_oauth<br />
              SWAP_VIA=AUTH_DRIVER env var<br />
              SUPPORTED=[manus, betterauth, lucia, jwt]<br />
              INTERFACE=server/adapters/auth.ts
            </div>
          )}
        </div>

        {/* Portability note */}
        <p style={{ color: "var(--ink-dim)", fontSize: "12px", textAlign: "center", maxWidth: "320px" }}>
          <BL
            human="Auth is swappable — set AUTH_DRIVER to use BetterAuth, Lucia, or any JWT provider when self-hosting."
            ai="AUTH_PORTABILITY=true | driver_env=AUTH_DRIVER | adapters=manus|betterauth|lucia|jwt"
          />
        </p>
      </div>
    );
  }

  return <>{children}</>;
}
