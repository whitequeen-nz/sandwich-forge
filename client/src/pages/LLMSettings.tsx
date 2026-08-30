/**
 * LLM Provider Settings Page
 *
 * Lets the user:
 *   - See all registered LLM providers and their availability
 *   - Enter API keys / base URLs / model overrides
 *   - Test a connection (ping with a tiny prompt)
 *   - Set the active provider for the current session
 *
 * Accessible via the /settings/llm route.
 */

import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { useBilingual, BL } from "@/contexts/BilingualContext";
import BilingualToggle from "@/components/BilingualToggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import { Link } from "wouter";
import {
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Loader2,
  Zap,
  Settings2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
} from "lucide-react";

// ── Provider metadata ─────────────────────────────────────────────────────────

const PROVIDER_META: Record<
  string,
  {
    emoji: string;
    docsUrl: string;
    keyLabel: string;
    keyPlaceholder: string;
    baseUrlLabel?: string;
    baseUrlPlaceholder?: string;
    modelLabel: string;
    modelPlaceholder: string;
    models: string[];
    needsBaseUrl: boolean;
    keyEnvVar: string;
    description: string;
  }
> = {
  manus: {
    emoji: "🥪",
    docsUrl: "https://manus.im",
    keyLabel: "API Key",
    keyPlaceholder: "Auto-configured by Manus platform",
    modelLabel: "Model",
    modelPlaceholder: "gemini-2.5-flash",
    models: ["gemini-2.5-flash", "gemini-2.5-pro"],
    needsBaseUrl: false,
    keyEnvVar: "BUILT_IN_FORGE_API_KEY",
    description: "Default provider. Uses the Manus built-in Forge API — no setup required.",
  },
  openai: {
    emoji: "🤖",
    docsUrl: "https://platform.openai.com/api-keys",
    keyLabel: "OpenAI API Key",
    keyPlaceholder: "sk-...",
    modelLabel: "Model",
    modelPlaceholder: "gpt-4o",
    models: ["gpt-4o", "gpt-4o-mini", "o3", "o4-mini", "gpt-4-turbo", "codex-mini-latest"],
    needsBaseUrl: false,
    keyEnvVar: "OPENAI_API_KEY",
    description: "OpenAI GPT-4o, o3, o4-mini, and Codex models via the OpenAI API.",
  },
  anthropic: {
    emoji: "🧠",
    docsUrl: "https://console.anthropic.com/settings/keys",
    keyLabel: "Anthropic API Key",
    keyPlaceholder: "sk-ant-...",
    modelLabel: "Model",
    modelPlaceholder: "claude-sonnet-4-6",
    models: ["claude-opus-4-5", "claude-sonnet-4-6", "claude-sonnet-4-5", "claude-haiku-4-5", "claude-haiku-3-5"],
    needsBaseUrl: false,
    keyEnvVar: "ANTHROPIC_API_KEY",
    description: "Anthropic Claude — Opus, Sonnet, and Haiku via the Anthropic Messages API.",
  },
  ollama: {
    emoji: "🦙",
    docsUrl: "https://ollama.com",
    keyLabel: "API Key",
    keyPlaceholder: "Not required for local Ollama",
    baseUrlLabel: "Ollama Base URL",
    baseUrlPlaceholder: "http://localhost:11434",
    modelLabel: "Model",
    modelPlaceholder: "hermes3",
    models: ["hermes3", "hermes3:8b", "llama3.3", "mistral", "mixtral", "phi4", "qwen2.5-coder"],
    needsBaseUrl: true,
    keyEnvVar: "OLLAMA_BASE_URL",
    description: "Local LLMs via Ollama — Hermes, Llama, Mistral, Phi, and any model you have pulled.",
  },
  "openai-compat": {
    emoji: "🔌",
    docsUrl: "https://platform.openai.com/docs/api-reference",
    keyLabel: "API Key",
    keyPlaceholder: "Your API key",
    baseUrlLabel: "Base URL",
    baseUrlPlaceholder: "https://api.your-provider.com",
    modelLabel: "Model",
    modelPlaceholder: "your-model-id",
    models: [],
    needsBaseUrl: true,
    keyEnvVar: "OPENAI_COMPAT_API_KEY",
    description: "Any OpenAI-compatible endpoint — LM Studio, vLLM, Together AI, Groq, Fireworks, etc.",
  },
};

// ── Provider card ─────────────────────────────────────────────────────────────

type ProviderInfo = {
  key: string;
  name: string;
  defaultModel: string;
  available: boolean;
};

type PersistedStatus = {
  providerKey: string;
  hasApiKey: boolean;
  hasBaseUrl: boolean;
  model: string | null;
  customName: string | null;
  isActive: boolean;
  updatedAt: Date;
} | null;

function ProviderCard({
  provider,
  isActive,
  onSetActive,
  persistedStatus,
}: {
  provider: ProviderInfo;
  isActive: boolean;
  onSetActive: () => void;
  persistedStatus?: PersistedStatus;
}) {
  const [expanded, setExpanded] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [model, setModel] = useState("");
  const [customName, setCustomName] = useState("");
  const [testResult, setTestResult] = useState<{
    success: boolean;
    latencyMs: number;
    response: string;
    model: string;
  } | null>(null);
  const [testing, setTesting] = useState(false);

  const meta = PROVIDER_META[provider.key] ?? PROVIDER_META["openai-compat"]!;

  const testMutation = trpc.llm.testConnection.useMutation({
    onMutate: () => setTesting(true),
    onSettled: () => setTesting(false),
    onSuccess: (data) => {
      setTestResult(data);
      if (data.success) {
        toast.success(`Connection OK — ${data.latencyMs}ms`);
      } else {
        toast.error(`Connection failed: ${data.response}`);
      }
    },
    onError: (err) => toast.error(err.message),
  });

  const setActiveMutation = trpc.llm.setActive.useMutation({
    onSuccess: (data) => {
      toast.success(`Active provider set to ${data.active.name}`);
      onSetActive();
    },
    onError: (err) => toast.error(err.message),
  });

  const handleTest = () => {
    testMutation.mutate({
      providerKey: provider.key,
      apiKey: apiKey || undefined,
      baseUrl: baseUrl || undefined,
      model: model || undefined,
    });
  };

  const handleSetActive = () => {
    setActiveMutation.mutate({
      providerKey: provider.key,
      apiKey: apiKey || undefined,
      baseUrl: baseUrl || undefined,
      model: model || undefined,
      customName: customName || undefined,
    });
  };

  return (
    <div
      style={{
        background: isActive ? "rgba(250,204,21,0.06)" : "var(--surface)",
        border: isActive
          ? "1.5px solid rgba(250,204,21,0.5)"
          : "1.5px solid var(--line)",
        borderRadius: 12,
        overflow: "hidden",
        transition: "border-color 0.2s",
      }}
    >
      {/* Header row */}
      <div
        className="flex items-center gap-3 px-5 py-4 cursor-pointer select-none"
        onClick={() => setExpanded((e) => !e)}
        style={{ userSelect: "none" }}
      >
        <span style={{ fontSize: 24 }}>{meta.emoji}</span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span style={{ fontWeight: 600, color: "var(--ink)", fontSize: 15 }}>
              {provider.name}
            </span>
            {isActive && (
              <Badge
                style={{
                  background: "rgba(250,204,21,0.15)",
                  color: "#b45309",
                  border: "1px solid rgba(250,204,21,0.4)",
                  fontSize: 11,
                }}
              >
                <BL human="Active" ai="ACTIVE" />
              </Badge>
            )}
            {provider.available ? (
              <Badge
                style={{
                  background: "rgba(20,184,166,0.1)",
                  color: "var(--teal)",
                  border: "1px solid rgba(20,184,166,0.3)",
                  fontSize: 11,
                }}
              >
                <CheckCircle2 size={11} className="mr-1 inline" />
                <BL human="Available" ai="AVAILABLE" />
              </Badge>
            ) : (
              <Badge
                style={{
                  background: "rgba(244,63,94,0.08)",
                  color: "var(--coral)",
                  border: "1px solid rgba(244,63,94,0.2)",
                  fontSize: 11,
                }}
              >
                <XCircle size={11} className="mr-1 inline" />
                <BL human="Not configured" ai="NOT_CONFIGURED" />
              </Badge>
            )}
            {persistedStatus && (persistedStatus.hasApiKey || persistedStatus.hasBaseUrl) && (
              <Badge
                style={{
                  background: "rgba(139,92,246,0.1)",
                  color: "#7c3aed",
                  border: "1px solid rgba(139,92,246,0.3)",
                  fontSize: 11,
                }}
              >
                <CheckCircle2 size={11} className="mr-1 inline" />
                <BL human="Key saved" ai="KEY_PERSISTED" />
              </Badge>
            )}
          </div>
          <p style={{ fontSize: 12, color: "var(--ink-faint)", marginTop: 2 }}>
            {meta.description}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <a
            href={meta.docsUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            style={{ color: "var(--ink-faint)", lineHeight: 1 }}
          >
            <ExternalLink size={14} />
          </a>
          {expanded ? (
            <ChevronUp size={16} style={{ color: "var(--ink-faint)" }} />
          ) : (
            <ChevronDown size={16} style={{ color: "var(--ink-faint)" }} />
          )}
        </div>
      </div>

      {/* Expanded config */}
      {expanded && (
        <div
          style={{
            borderTop: "1px solid var(--line)",
            padding: "20px 20px 20px",
            background: "rgba(0,0,0,0.015)",
          }}
        >
          <div className="space-y-4">
            {/* Custom name for openai-compat */}
            {provider.key === "openai-compat" && (
              <div>
                <label
                  style={{ fontSize: 12, fontWeight: 600, color: "var(--ink-faint)", display: "block", marginBottom: 6 }}
                >
                  <BL human="Provider Name (optional)" ai="provider_name" />
                </label>
                <Input
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="e.g. Groq, Together AI, LM Studio"
                  style={{ fontFamily: "DM Mono, monospace", fontSize: 13 }}
                />
              </div>
            )}

            {/* Base URL */}
            {meta.needsBaseUrl && (
              <div>
                <label
                  style={{ fontSize: 12, fontWeight: 600, color: "var(--ink-faint)", display: "block", marginBottom: 6 }}
                >
                  <BL human={meta.baseUrlLabel ?? "Base URL"} ai="base_url" />
                </label>
                <Input
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder={meta.baseUrlPlaceholder}
                  style={{ fontFamily: "DM Mono, monospace", fontSize: 13 }}
                />
              </div>
            )}

            {/* API Key */}
            {provider.key !== "manus" && (
              <div>
                <label
                  style={{ fontSize: 12, fontWeight: 600, color: "var(--ink-faint)", display: "block", marginBottom: 6 }}
                >
                  <BL human={meta.keyLabel} ai="api_key" />
                  {provider.key !== "ollama" && (
                    <span style={{ fontWeight: 400, marginLeft: 8 }}>
                      <BL human="(persisted to DB, encrypted at rest)" ai="// db_persisted" />
                    </span>
                  )}
                </label>
                <Input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={meta.keyPlaceholder}
                  style={{ fontFamily: "DM Mono, monospace", fontSize: 13 }}
                  disabled={provider.key === "ollama"}
                />
              </div>
            )}

            {/* Model override */}
            <div>
              <label
                style={{ fontSize: 12, fontWeight: 600, color: "var(--ink-faint)", display: "block", marginBottom: 6 }}
              >
                <BL human={`${meta.modelLabel} (optional override)`} ai="model_override" />
              </label>
              <div className="flex gap-2 flex-wrap">
                {meta.models.map((m) => (
                  <button
                    key={m}
                    onClick={() => setModel(model === m ? "" : m)}
                    style={{
                      padding: "3px 10px",
                      borderRadius: 6,
                      fontSize: 12,
                      fontFamily: "DM Mono, monospace",
                      border: "1px solid var(--line)",
                      background: model === m ? "rgba(250,204,21,0.15)" : "transparent",
                      color: model === m ? "#b45309" : "var(--ink-faint)",
                      cursor: "pointer",
                      transition: "all 0.15s",
                    }}
                  >
                    {m}
                  </button>
                ))}
                <Input
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder={meta.modelPlaceholder}
                  style={{ fontFamily: "DM Mono, monospace", fontSize: 13, maxWidth: 240 }}
                />
              </div>
            </div>

            {/* Env var hint */}
            <div
              style={{
                background: "rgba(0,0,0,0.03)",
                border: "1px solid var(--line)",
                borderRadius: 8,
                padding: "10px 14px",
                fontSize: 12,
                fontFamily: "DM Mono, monospace",
                color: "var(--ink-faint)",
              }}
            >
              <BL
                human={`Keys are saved to the database and survive server restarts. Alternatively, set ${meta.keyEnvVar} in your hosting environment for infrastructure-level config.`}
                ai={`# db_persisted=true | fallback: export ${meta.keyEnvVar}=<value>`}
              />
            </div>

            {/* Test result */}
            {testResult && (
              <div
                style={{
                  background: testResult.success
                    ? "rgba(20,184,166,0.07)"
                    : "rgba(244,63,94,0.07)",
                  border: `1px solid ${testResult.success ? "rgba(20,184,166,0.3)" : "rgba(244,63,94,0.3)"}`,
                  borderRadius: 8,
                  padding: "10px 14px",
                  fontSize: 12,
                }}
              >
                <div className="flex items-center gap-2 mb-1">
                  {testResult.success ? (
                    <CheckCircle2 size={14} style={{ color: "var(--teal)" }} />
                  ) : (
                    <XCircle size={14} style={{ color: "var(--coral)" }} />
                  )}
                  <span style={{ fontWeight: 600, color: "var(--ink)" }}>
                    {testResult.success ? (
                      <BL human={`Connected — ${testResult.latencyMs}ms`} ai={`STATUS=OK latency=${testResult.latencyMs}ms`} />
                    ) : (
                      <BL human="Connection failed" ai="STATUS=ERROR" />
                    )}
                  </span>
                  {testResult.success && (
                    <span style={{ color: "var(--ink-faint)", fontFamily: "DM Mono, monospace" }}>
                      model: {testResult.model}
                    </span>
                  )}
                </div>
                <p style={{ color: "var(--ink-faint)", fontFamily: "DM Mono, monospace" }}>
                  {testResult.response}
                </p>
              </div>
            )}

            {/* Actions */}
            <div className="flex gap-3 flex-wrap">
              <Button
                variant="outline"
                size="sm"
                onClick={handleTest}
                disabled={testing}
                style={{ gap: 6 }}
              >
                {testing ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Zap size={14} />
                )}
                <BL human="Test connection" ai="test_connection()" />
              </Button>

              {!isActive && (
                <Button
                  size="sm"
                  onClick={handleSetActive}
                  disabled={setActiveMutation.isPending}
                  style={{
                    background: "var(--canary)",
                    color: "#1a1a1a",
                    fontWeight: 700,
                    gap: 6,
                  }}
                >
                  {setActiveMutation.isPending ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Settings2 size={14} />
                  )}
                  <BL human="Set as active provider" ai="set_active_provider()" />
                </Button>
              )}

              {isActive && (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    fontSize: 13,
                    color: "#b45309",
                    fontWeight: 600,
                  }}
                >
                  <CheckCircle2 size={14} />
                  <BL human="Currently active" ai="IS_ACTIVE=true" />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function LLMSettings() {
  const { data: providers, isLoading, refetch } = trpc.llm.listProviders.useQuery();
  const { data: activeData, refetch: refetchActive } = trpc.llm.getActive.useQuery();
  const { data: keyStatuses, refetch: refetchKeyStatus } = trpc.llm.getKeyStatus.useQuery();

  const handleSetActive = () => {
    refetch();
    refetchActive();
    refetchKeyStatus();
  };

  return (
    <div
      className="min-h-screen"
      style={{ background: "var(--bg)", color: "var(--ink)", paddingBottom: 80 }}
    >
      {/* Header */}
      <div
        style={{
          borderBottom: "1px solid var(--line)",
          background: "var(--surface)",
          padding: "16px 24px",
          display: "flex",
          alignItems: "center",
          gap: 16,
          position: "sticky",
          top: 0,
          zIndex: 40,
        }}
      >
        <Link href="/">
          <button
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              color: "var(--ink-faint)",
              fontSize: 13,
              background: "none",
              border: "none",
              cursor: "pointer",
              padding: "4px 8px",
              borderRadius: 6,
            }}
          >
            <ArrowLeft size={14} />
            <BL human="Back to Sandwich" ai="← back" />
          </button>
        </Link>
        <Separator orientation="vertical" style={{ height: 20 }} />
        <div>
          <h1 style={{ fontWeight: 700, fontSize: 16, color: "var(--ink)" }}>
            <BL human="LLM Provider Settings" ai="LLM_PROVIDER_CONFIG" />
          </h1>
          <p style={{ fontSize: 12, color: "var(--ink-faint)" }}>
            <BL
              human="Configure which AI model powers the Sandwich agents"
              ai="# configure agent LLM backend"
            />
          </p>
        </div>
        {activeData && (
          <div className="ml-auto flex items-center gap-2">
            <span style={{ fontSize: 12, color: "var(--ink-faint)" }}>
              <BL human="Active:" ai="active_provider:" />
            </span>
            <Badge
              style={{
                background: "rgba(250,204,21,0.15)",
                color: "#b45309",
                border: "1px solid rgba(250,204,21,0.4)",
                fontSize: 12,
              }}
            >
              {activeData.name}
            </Badge>
          </div>
        )}
      </div>

      {/* Body */}
      <div style={{ maxWidth: 760, margin: "0 auto", padding: "32px 24px" }}>
        {/* Info banner */}
        <div
          style={{
            background: "rgba(20,184,166,0.06)",
            border: "1px solid rgba(20,184,166,0.25)",
            borderRadius: 10,
            padding: "14px 18px",
            marginBottom: 28,
            fontSize: 13,
            color: "var(--ink)",
          }}
        >
          <strong>
            <BL human="Persistent configuration" ai="// NOTE: db_persisted" />
          </strong>{" "}
          <BL
            human="— API keys and provider selection are saved to the database and survive server restarts. Keys are never returned to the browser in plaintext. For infrastructure-level config, you can also set the corresponding environment variables in your hosting environment."
            ai="// keys stored in db (user-scoped), applied to process.env on startup. never returned to client. fallback: env vars."
          />
        </div>

        {/* Provider cards */}
        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 size={24} className="animate-spin" style={{ color: "var(--canary)" }} />
          </div>
        ) : (
          <div className="space-y-4">
            {(providers ?? []).map((provider) => (
              <ProviderCard
                key={provider.key}
                provider={provider}
                isActive={activeData?.key === provider.key}
                onSetActive={handleSetActive}
                persistedStatus={(keyStatuses ?? []).find((s) => s.providerKey === provider.key) ?? null}
              />
            ))}
          </div>
        )}

        {/* Env guide link */}
        <div
          style={{
            marginTop: 32,
            padding: "14px 18px",
            background: "var(--surface)",
            border: "1px solid var(--line)",
            borderRadius: 10,
            fontSize: 13,
            color: "var(--ink-faint)",
          }}
        >
          <BL
            human="For self-hosting, see references/env-guide.md for the full list of environment variables, including LLM_PROVIDER, OPENAI_API_KEY, ANTHROPIC_API_KEY, OLLAMA_BASE_URL, and OPENAI_COMPAT_BASE_URL."
            ai="# see references/env-guide.md for full env var reference"
          />
        </div>
      </div>

      {/* Bilingual toggle */}
      <BilingualToggle />
    </div>
  );
}
