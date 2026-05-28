import React, { createContext, useContext, useState } from "react";

export type BilingualMode = "human" | "both" | "ai";

interface BilingualContextValue {
  mode: BilingualMode;
  setMode: (mode: BilingualMode) => void;
  /** Resolve text for the current mode */
  t: (human: string, ai: string) => string;
}

const BilingualContext = createContext<BilingualContextValue>({
  mode: "human",
  setMode: () => {},
  t: (human) => human,
});

export function BilingualProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<BilingualMode>("human");

  const t = (human: string, ai: string): string => {
    if (mode === "human") return human;
    if (mode === "ai") return ai;
    // "both" — show human first, then ai in brackets
    return `${human} [${ai}]`;
  };

  return (
    <BilingualContext.Provider value={{ mode, setMode, t }}>
      {children}
    </BilingualContext.Provider>
  );
}

export function useBilingual() {
  return useContext(BilingualContext);
}

/** Renders text that adapts to the current bilingual mode */
export function BL({
  human,
  ai,
  className,
}: {
  human: string;
  ai: string;
  className?: string;
}) {
  const { mode } = useBilingual();
  if (mode === "human") return <span className={className}>{human}</span>;
  if (mode === "ai") return <span className={className}>{ai}</span>;
  return (
    <span className={className}>
      {human}{" "}
      <span className="opacity-50 text-[0.85em]">[{ai}]</span>
    </span>
  );
}
