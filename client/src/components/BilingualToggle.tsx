import { useBilingual, type BilingualMode } from "@/contexts/BilingualContext";

const MODES: { id: BilingualMode; label: string; title: string }[] = [
  { id: "human", label: "Human", title: "Human-readable mode" },
  { id: "both", label: "Both", title: "Dual human + AI mode" },
  { id: "ai", label: "AI", title: "Machine-readable mode" },
];

export default function BilingualToggle() {
  const { mode, setMode } = useBilingual();

  return (
    <div className="bilingual-toggle" role="group" aria-label="Language mode">
      {MODES.map((m) => (
        <button
          key={m.id}
          title={m.title}
          aria-pressed={mode === m.id}
          className={`${mode === m.id ? `active ${m.id === "ai" ? "ai-mode" : m.id === "both" ? "both-mode" : ""}` : ""}`}
          onClick={() => setMode(m.id)}
        >
          {m.label}
        </button>
      ))}
    </div>
  );
}
