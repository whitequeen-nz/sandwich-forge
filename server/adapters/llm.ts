/**
 * LLM Gateway Adapter — portability layer
 *
 * Supports multiple LLM providers behind a single interface.
 * Set LLM_PROVIDER in .env to switch providers without touching agent code.
 *
 * Built-in providers:
 *   manus       — Manus built-in Forge API (default, Gemini 2.5 Flash)
 *   openai      — OpenAI API (GPT-4o, o3, Codex) — requires OPENAI_API_KEY
 *   anthropic   — Anthropic Claude API — requires ANTHROPIC_API_KEY
 *   ollama      — Local Ollama server (Hermes, Llama, Mistral, etc.) — requires OLLAMA_BASE_URL
 *   openai-compat — Any OpenAI-compatible endpoint — requires OPENAI_COMPAT_BASE_URL + OPENAI_COMPAT_API_KEY
 *
 * To add a new provider:
 *   1. Implement ILLMProvider
 *   2. Add a case to the factory switch
 *   3. Set LLM_PROVIDER=<your-key> in .env
 */

import { ENV } from "../_core/env";

// ── Shared types (mirror OpenAI chat completions shape) ───────────────────────

export type LLMRole = "system" | "user" | "assistant" | "tool";

export type LLMMessage = {
  role: LLMRole;
  content: string | Array<{ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } }>;
};

export type LLMResponseFormat =
  | { type: "text" }
  | { type: "json_object" }
  | {
      type: "json_schema";
      json_schema: {
        name: string;
        strict?: boolean;
        schema: Record<string, unknown>;
      };
    };

export interface LLMCallParams {
  messages: LLMMessage[];
  response_format?: LLMResponseFormat;
  temperature?: number;
  max_tokens?: number;
  /** Override the model for this specific call */
  model?: string;
}

export interface LLMResponse {
  choices: Array<{
    message: {
      role: string;
      content: string | null;
    };
    finish_reason: string;
  }>;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
  /** Which provider handled this call */
  _provider?: string;
  /** Which model was used */
  _model?: string;
}

export interface ILLMProvider {
  /** Human-readable name for display in the UI */
  name: string;
  /** Provider key used in LLM_PROVIDER env var */
  key: string;
  /** Default model ID for this provider */
  defaultModel: string;
  /** Whether this provider is available (API key set, server reachable) */
  isAvailable(): boolean;
  /** Execute a chat completion */
  complete(params: LLMCallParams): Promise<LLMResponse>;
}

// ── Helper: POST to an OpenAI-compatible /v1/chat/completions endpoint ────────

async function openAICompatPost(
  baseUrl: string,
  apiKey: string,
  model: string,
  params: LLMCallParams
): Promise<LLMResponse> {
  const body: Record<string, unknown> = {
    model: params.model ?? model,
    messages: params.messages,
  };
  if (params.temperature !== undefined) body.temperature = params.temperature;
  if (params.max_tokens !== undefined) body.max_tokens = params.max_tokens;
  if (params.response_format) body.response_format = params.response_format;

  const res = await fetch(`${baseUrl}/v1/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    throw new Error(`LLM API error ${res.status}: ${text}`);
  }

  return res.json() as Promise<LLMResponse>;
}

// ── Provider: Manus built-in (default) ───────────────────────────────────────

class ManusProvider implements ILLMProvider {
  name = "Manus (Gemini 2.5 Flash)";
  key = "manus";
  defaultModel = "gemini-2.5-flash";

  isAvailable(): boolean {
    return !!(ENV.forgeApiUrl && ENV.forgeApiKey);
  }

  async complete(params: LLMCallParams): Promise<LLMResponse> {
    const res = await openAICompatPost(ENV.forgeApiUrl, ENV.forgeApiKey, this.defaultModel, params);
    return { ...res, _provider: this.key, _model: params.model ?? this.defaultModel };
  }
}

// ── Provider: OpenAI / Codex ──────────────────────────────────────────────────

class OpenAIProvider implements ILLMProvider {
  name = "OpenAI (GPT-4o / Codex)";
  key = "openai";
  defaultModel = process.env.OPENAI_MODEL ?? "gpt-4o";

  isAvailable(): boolean {
    return !!process.env.OPENAI_API_KEY;
  }

  async complete(params: LLMCallParams): Promise<LLMResponse> {
    const apiKey = process.env.OPENAI_API_KEY!;
    const res = await openAICompatPost("https://api.openai.com", apiKey, this.defaultModel, params);
    return { ...res, _provider: this.key, _model: params.model ?? this.defaultModel };
  }
}

// ── Provider: Anthropic Claude ────────────────────────────────────────────────

class AnthropicProvider implements ILLMProvider {
  name = "Anthropic Claude";
  key = "anthropic";
  defaultModel = process.env.ANTHROPIC_MODEL ?? "claude-opus-4-5";

  isAvailable(): boolean {
    return !!process.env.ANTHROPIC_API_KEY;
  }

  async complete(params: LLMCallParams): Promise<LLMResponse> {
    const apiKey = process.env.ANTHROPIC_API_KEY!;
    const model = params.model ?? this.defaultModel;

    // Anthropic uses a different API shape — translate to messages API
    const systemMsg = params.messages.find((m) => m.role === "system");
    const userMessages = params.messages.filter((m) => m.role !== "system");

    const body: Record<string, unknown> = {
      model,
      max_tokens: params.max_tokens ?? 8192,
      messages: userMessages.map((m) => ({
        role: m.role === "assistant" ? "assistant" : "user",
        content: typeof m.content === "string" ? m.content : m.content,
      })),
    };
    if (systemMsg) body.system = typeof systemMsg.content === "string" ? systemMsg.content : "";
    if (params.temperature !== undefined) body.temperature = params.temperature;

    // Anthropic supports structured output via tool_use — for json_schema we use a tool
    if (params.response_format?.type === "json_schema") {
      const schema = (params.response_format as { type: string; json_schema: { name: string; schema: Record<string, unknown> } }).json_schema;
      body.tools = [{ name: schema.name, description: "Structured output", input_schema: schema.schema }];
      body.tool_choice = { type: "tool", name: schema.name };
    }

    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => res.statusText);
      throw new Error(`Anthropic API error ${res.status}: ${text}`);
    }

    const data = await res.json() as {
      content: Array<{ type: string; text?: string; input?: unknown }>;
      usage?: { input_tokens: number; output_tokens: number };
    };

    // Normalise to OpenAI shape
    let content: string | null = null;
    for (const block of data.content) {
      if (block.type === "text") { content = block.text ?? null; break; }
      if (block.type === "tool_use") { content = JSON.stringify(block.input); break; }
    }

    return {
      choices: [{ message: { role: "assistant", content }, finish_reason: "stop" }],
      usage: data.usage ? {
        prompt_tokens: data.usage.input_tokens,
        completion_tokens: data.usage.output_tokens,
        total_tokens: data.usage.input_tokens + data.usage.output_tokens,
      } : undefined,
      _provider: this.key,
      _model: model,
    };
  }
}

// ── Provider: Ollama / Hermes (local) ─────────────────────────────────────────

class OllamaProvider implements ILLMProvider {
  name = "Ollama (Hermes / Llama / Mistral — local)";
  key = "ollama";
  defaultModel = process.env.OLLAMA_MODEL ?? "hermes3";

  isAvailable(): boolean {
    return !!process.env.OLLAMA_BASE_URL;
  }

  async complete(params: LLMCallParams): Promise<LLMResponse> {
    const baseUrl = (process.env.OLLAMA_BASE_URL ?? "http://localhost:11434").replace(/\/$/, "");
    // Ollama exposes an OpenAI-compatible endpoint at /v1/chat/completions
    const res = await openAICompatPost(baseUrl, "ollama", this.defaultModel, params);
    return { ...res, _provider: this.key, _model: params.model ?? this.defaultModel };
  }
}

// ── Provider: Generic OpenAI-compatible (any self-hosted endpoint) ────────────

class OpenAICompatProvider implements ILLMProvider {
  name = process.env.OPENAI_COMPAT_NAME ?? "OpenAI-compatible endpoint";
  key = "openai-compat";
  defaultModel = process.env.OPENAI_COMPAT_MODEL ?? "default";

  isAvailable(): boolean {
    return !!(process.env.OPENAI_COMPAT_BASE_URL && process.env.OPENAI_COMPAT_API_KEY);
  }

  async complete(params: LLMCallParams): Promise<LLMResponse> {
    const baseUrl = process.env.OPENAI_COMPAT_BASE_URL!;
    const apiKey = process.env.OPENAI_COMPAT_API_KEY!;
    const res = await openAICompatPost(baseUrl, apiKey, this.defaultModel, params);
    return { ...res, _provider: this.key, _model: params.model ?? this.defaultModel };
  }
}

// ── Provider registry ─────────────────────────────────────────────────────────

const PROVIDER_REGISTRY: ILLMProvider[] = [
  new ManusProvider(),
  new OpenAIProvider(),
  new AnthropicProvider(),
  new OllamaProvider(),
  new OpenAICompatProvider(),
];

/** Returns all registered providers with their availability status */
export function listProviders(): Array<{ key: string; name: string; defaultModel: string; available: boolean }> {
  return PROVIDER_REGISTRY.map((p) => ({
    key: p.key,
    name: p.name,
    defaultModel: p.defaultModel,
    available: p.isAvailable(),
  }));
}

/** Register a custom provider at runtime (for plugins / self-hosting extensions) */
export function registerProvider(provider: ILLMProvider): void {
  const existing = PROVIDER_REGISTRY.findIndex((p) => p.key === provider.key);
  if (existing >= 0) PROVIDER_REGISTRY[existing] = provider;
  else PROVIDER_REGISTRY.push(provider);
  console.log(`[LLM] Registered provider: ${provider.key} (${provider.name})`);
}

// ── Factory / active provider ─────────────────────────────────────────────────

function resolveProvider(): ILLMProvider {
  const key = process.env.LLM_PROVIDER ?? "manus";
  const provider = PROVIDER_REGISTRY.find((p) => p.key === key);
  if (!provider) {
    console.warn(`[LLM] Unknown LLM_PROVIDER="${key}", falling back to manus`);
    return PROVIDER_REGISTRY[0]!;
  }
  if (!provider.isAvailable()) {
    console.warn(`[LLM] Provider "${key}" is not available (missing API key or URL), falling back to manus`);
    return PROVIDER_REGISTRY[0]!;
  }
  return provider;
}

/**
 * The active LLM provider — use this everywhere instead of invokeLLM directly.
 * Respects LLM_PROVIDER env var and falls back to Manus if unavailable.
 */
export const llmGateway = {
  complete: (params: LLMCallParams): Promise<LLMResponse> => resolveProvider().complete(params),
  listProviders,
  registerProvider,
  getActiveProvider: () => resolveProvider(),
};
