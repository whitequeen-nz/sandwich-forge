/**
 * LLM Settings Router
 *
 * Exposes the multi-provider LLM gateway to the frontend:
 *   - List all registered providers with availability status
 *   - Get the currently active provider
 *   - Test a connection (ping with a tiny prompt)
 *   - Set the active provider (writes LLM_PROVIDER to process.env at runtime)
 *
 * NOTE: Runtime env changes are in-process only and reset on server restart.
 * For permanent changes, set LLM_PROVIDER in your .env / hosting environment.
 */

import { z } from "zod";
import { llmGateway } from "../adapters/llm";
import { protectedProcedure, router } from "../_core/trpc";

export const llmSettingsRouter = router({
  /** List all registered providers with their availability status */
  listProviders: protectedProcedure.query(() => {
    return llmGateway.listProviders();
  }),

  /** Get the currently active provider key */
  getActive: protectedProcedure.query(() => {
    const active = llmGateway.getActiveProvider();
    return {
      key: active.key,
      name: active.name,
      defaultModel: active.defaultModel,
      available: active.isAvailable(),
    };
  }),

  /** Test a provider connection by sending a tiny prompt */
  testConnection: protectedProcedure
    .input(
      z.object({
        providerKey: z.string(),
        /** Optional: override base URL for openai-compat providers */
        baseUrl: z.string().optional(),
        /** Optional: override API key for testing */
        apiKey: z.string().optional(),
        /** Optional: override model */
        model: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      // Temporarily override env vars for this test if provided
      const prevProvider = process.env.LLM_PROVIDER;
      const prevBaseUrl = process.env.OPENAI_COMPAT_BASE_URL;
      const prevApiKey = process.env.OPENAI_COMPAT_API_KEY;
      const prevModel = process.env.OPENAI_COMPAT_MODEL;

      try {
        // Apply overrides
        process.env.LLM_PROVIDER = input.providerKey;
        if (input.baseUrl) process.env.OPENAI_COMPAT_BASE_URL = input.baseUrl;
        if (input.apiKey) {
          if (input.providerKey === "openai") process.env.OPENAI_API_KEY = input.apiKey;
          else if (input.providerKey === "anthropic") process.env.ANTHROPIC_API_KEY = input.apiKey;
          else process.env.OPENAI_COMPAT_API_KEY = input.apiKey;
        }
        if (input.model) {
          if (input.providerKey === "openai") process.env.OPENAI_MODEL = input.model;
          else if (input.providerKey === "anthropic") process.env.ANTHROPIC_MODEL = input.model;
          else if (input.providerKey === "ollama") process.env.OLLAMA_MODEL = input.model;
          else process.env.OPENAI_COMPAT_MODEL = input.model;
        }

        const start = Date.now();
        const res = await llmGateway.complete({
          messages: [
            { role: "system", content: "You are a connection test assistant." },
            { role: "user", content: "Reply with exactly: OK" },
          ],
          max_tokens: 10,
          temperature: 0,
        });
        const latencyMs = Date.now() - start;
        const content = res.choices[0]?.message.content ?? "";

        return {
          success: true,
          latencyMs,
          response: content.trim().slice(0, 100),
          provider: res._provider ?? input.providerKey,
          model: res._model ?? "unknown",
        };
      } catch (err) {
        return {
          success: false,
          latencyMs: 0,
          response: err instanceof Error ? err.message : String(err),
          provider: input.providerKey,
          model: "unknown",
        };
      } finally {
        // Restore env
        if (prevProvider !== undefined) process.env.LLM_PROVIDER = prevProvider;
        else delete process.env.LLM_PROVIDER;
        if (prevBaseUrl !== undefined) process.env.OPENAI_COMPAT_BASE_URL = prevBaseUrl;
        else delete process.env.OPENAI_COMPAT_BASE_URL;
        if (prevApiKey !== undefined) process.env.OPENAI_COMPAT_API_KEY = prevApiKey;
        else delete process.env.OPENAI_COMPAT_API_KEY;
        if (prevModel !== undefined) process.env.OPENAI_COMPAT_MODEL = prevModel;
        else delete process.env.OPENAI_COMPAT_MODEL;
      }
    }),

  /**
   * Set the active provider at runtime.
   * This is in-process only — changes persist until the server restarts.
   * For permanent changes, update LLM_PROVIDER in your hosting environment.
   */
  setActive: protectedProcedure
    .input(
      z.object({
        providerKey: z.string(),
        /** Optional credentials to persist in-process for the session */
        apiKey: z.string().optional(),
        baseUrl: z.string().optional(),
        model: z.string().optional(),
        /** Human-readable name for openai-compat custom providers */
        customName: z.string().optional(),
      })
    )
    .mutation(({ input }) => {
      process.env.LLM_PROVIDER = input.providerKey;

      if (input.apiKey) {
        if (input.providerKey === "openai") process.env.OPENAI_API_KEY = input.apiKey;
        else if (input.providerKey === "anthropic") process.env.ANTHROPIC_API_KEY = input.apiKey;
        else if (input.providerKey === "ollama") {
          // Ollama doesn't need an API key, but we store base URL
        } else {
          process.env.OPENAI_COMPAT_API_KEY = input.apiKey;
        }
      }

      if (input.baseUrl) {
        if (input.providerKey === "ollama") process.env.OLLAMA_BASE_URL = input.baseUrl;
        else process.env.OPENAI_COMPAT_BASE_URL = input.baseUrl;
      }

      if (input.model) {
        if (input.providerKey === "openai") process.env.OPENAI_MODEL = input.model;
        else if (input.providerKey === "anthropic") process.env.ANTHROPIC_MODEL = input.model;
        else if (input.providerKey === "ollama") process.env.OLLAMA_MODEL = input.model;
        else process.env.OPENAI_COMPAT_MODEL = input.model;
      }

      if (input.customName && input.providerKey === "openai-compat") {
        process.env.OPENAI_COMPAT_NAME = input.customName;
      }

      const active = llmGateway.getActiveProvider();
      return {
        success: true,
        active: {
          key: active.key,
          name: active.name,
          defaultModel: active.defaultModel,
          available: active.isAvailable(),
        },
        note: "In-process only — set LLM_PROVIDER in your .env for permanent changes.",
      };
    }),
});
