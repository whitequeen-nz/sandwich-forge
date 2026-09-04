import { useState, useRef, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { LogOut, User, Settings, Menu, X, History, ClipboardList, Hammer, Home, Github } from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { BL } from "@/contexts/BilingualContext";
import { useWizard } from "@/contexts/WizardContext";

export default function AppMenu() {
  const { user } = useAuth();
  const { activeBuildId, goHome } = useWizard();
  const [, setLocation] = useLocation();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const logoutMutation = trpc.auth.logout.useMutation({
    onSuccess: () => {
      window.location.href = "/";
    },
  });

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  const initial = user?.name ? user.name[0].toUpperCase() : null;

  return (
    <div className="relative" ref={menuRef}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="btn-ghost p-1.5"
        title="Menu"
        aria-label="Open menu"
        aria-expanded={open}
      >
        {open ? (
          <X size={18} style={{ color: "var(--ink)" }} />
        ) : (
          <Menu size={18} style={{ color: "var(--ink)" }} />
        )}
      </button>

      {open && (
        <div
          className="absolute right-0 top-full mt-2 w-56 rounded-2xl overflow-hidden z-50"
          style={{
            background: "var(--panel)",
            border: "1px solid var(--line)",
            boxShadow: "var(--shadow-float, 0 12px 32px -4px rgba(5,0,56,0.12))",
          }}
        >
          {/* Profile */}
          <div
            className="flex items-center gap-3 px-4 py-3"
            style={{ borderBottom: "1px solid var(--line)" }}
          >
            <div
              className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0"
              style={{ background: "var(--acid)", color: "#000" }}
            >
              {initial ?? <User size={14} />}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold truncate">
                {user?.name ?? "Signed in"}
              </div>
              {user?.email && (
                <div className="text-[11px] truncate" style={{ color: "var(--ink-faint)" }}>
                  {user.email}
                </div>
              )}
            </div>
          </div>

          {/* Settings */}
          <button
            onClick={() => {
              goHome();
              setOpen(false);
              setLocation("/");
            }}
            className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-left hover:opacity-80"
            style={{ color: "var(--ink)" }}
          >
            <Home size={15} style={{ color: "var(--ink-dim)" }} />
            <BL human="Home" ai="nav=home" />
          </button>

          <Link href="/settings/llm">
            <button
              onClick={() => setOpen(false)}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-left hover:opacity-80"
              style={{ color: "var(--ink)" }}
            >
              <Settings size={15} style={{ color: "var(--ink-dim)" }} />
              <BL human="Settings" ai="nav=settings" />
            </button>
          </Link>

          <Link href="/settings/github">
            <button
              onClick={() => setOpen(false)}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-left hover:opacity-80"
              style={{ color: "var(--ink)" }}
            >
              <Github size={15} style={{ color: "var(--ink-dim)" }} />
              <BL human="GitHub accounts" ai="nav=github_pats" />
            </button>
          </Link>

          <Link href="/history">
            <button
              onClick={() => setOpen(false)}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-left hover:opacity-80"
              style={{ color: "var(--ink)" }}
            >
              <History size={15} style={{ color: "var(--ink-dim)" }} />
              <BL human="History" ai="nav=history" />
            </button>
          </Link>

          {activeBuildId ? (
            <Link href={`/build/${activeBuildId}`}>
              <button
                onClick={() => setOpen(false)}
                className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-left hover:opacity-80"
                style={{ color: "var(--ink)" }}
              >
                <Hammer size={15} style={{ color: "var(--ink-dim)" }} />
                <BL human="View current build" ai="nav=current_build" />
              </button>
            </Link>
          ) : (
            <button
              disabled
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-left opacity-40 cursor-not-allowed"
              style={{ color: "var(--ink)" }}
              title="No build in progress"
            >
              <Hammer size={15} style={{ color: "var(--ink-dim)" }} />
              <BL human="View current build" ai="nav=current_build" />
            </button>
          )}

          <Link href="/recipe">
            <button
              onClick={() => setOpen(false)}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-left hover:opacity-80"
              style={{ color: "var(--ink)" }}
            >
              <ClipboardList size={15} style={{ color: "var(--ink-dim)" }} />
              <BL human="Recipe summary" ai="nav=recipe_summary" />
            </button>
          </Link>

          {/* Logout */}
          {user && (
            <button
              onClick={() => logoutMutation.mutate()}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-left"
              style={{
                color: "var(--ink-dim)",
                borderTop: "1px solid var(--line)",
              }}
            >
              <LogOut size={15} />
              <BL human="Sign out" ai="action=logout" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
