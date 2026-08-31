import { useEffect } from "react";
import { Link } from "wouter";
import { useWizard } from "@/contexts/WizardContext";
import { trpc } from "@/lib/trpc";
import { BL } from "@/contexts/BilingualContext";
import WizardLayout from "@/components/WizardLayout";
import Step6Build from "./wizard/Step6Build";
import Step7Done from "./wizard/Step7Done";

const FINISHED = new Set(["done", "failed"]);

export default function CurrentBuild({ id }: { id?: string }) {
  const { activeBuildId, setActiveBuildId } = useWizard();
  const fromUrl = id ? Number(id) : NaN;
  const buildId = Number.isFinite(fromUrl) && fromUrl > 0 ? fromUrl : activeBuildId;

  useEffect(() => {
    if (buildId) setActiveBuildId(buildId);
  }, [buildId, setActiveBuildId]);

  const buildQuery = trpc.forge.get.useQuery(
    { buildId: buildId ?? 0 },
    {
      enabled: !!buildId,
      refetchInterval: (query) => {
        const status = query.state.data?.build?.status;
        if (!status || FINISHED.has(status)) return false;
        return 4000;
      },
    }
  );

  if (!buildId) {
    return (
      <WizardLayout>
        <div className="animate-fade-in py-12 text-center">
          <div className="text-4xl mb-3">🥪</div>
          <h2 className="text-xl font-bold mb-2">
            <BL human="No current build" ai="build=none" />
          </h2>
          <p className="text-sm mb-6" style={{ color: "var(--ink-dim)" }}>
            <BL
              human="Start a recipe and hit Build — this page will reopen the live run if you leave."
              ai="empty_state | no_active_build"
            />
          </p>
          <Link href="/">
            <button className="btn-yellow">
              <BL human="Back to gallery" ai="nav=gallery" />
            </button>
          </Link>
        </div>
      </WizardLayout>
    );
  }

  if (buildQuery.isLoading) {
    return (
      <WizardLayout>
        <div className="animate-fade-in py-12 text-center">
          <div className="text-3xl mb-2">🥪</div>
          <p className="text-sm" style={{ color: "var(--ink-faint)" }}>
            <BL human="Opening build…" ai="LOADING_BUILD" />
          </p>
        </div>
      </WizardLayout>
    );
  }

  if (buildQuery.error || !buildQuery.data?.build) {
    return (
      <WizardLayout>
        <div className="animate-fade-in py-12 text-center">
          <div className="text-4xl mb-3">📭</div>
          <h2 className="text-xl font-bold mb-2">
            <BL human="Build not found" ai="build=missing" />
          </h2>
          <p className="text-sm mb-6" style={{ color: "var(--ink-dim)" }}>
            <BL
              human="That run isn’t here. History still has past builds."
              ai="empty_state | go_history"
            />
          </p>
          <Link href="/history">
            <button className="btn-yellow">
              <BL human="Open History" ai="nav=history" />
            </button>
          </Link>
        </div>
      </WizardLayout>
    );
  }

  const status = String(buildQuery.data.build.status ?? "");
  if (FINISHED.has(status)) return <Step7Done />;
  return <Step6Build />;
}
