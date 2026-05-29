/**
 * LLM Settings Router
 *
 * Exposes the multi-provider LLM gateway to the frontend:
 *   - List all registered providers with availability status
 *   - Get the currently active provider
 *   - Test a connection (ping with a tiny prompt)
 *   - Set the active provider (persists to DB; loaded on server startup)
 *   - Get persisted key status per provider (masked — never returns plaintext key)
 *
 * Keys are stored in the `llm_settings` table, scoped to the authenticated user.
 * On server startup, `loadPersistedLlmSettings()` is called to hydrate process.env
 * from the owner's saved settings so the gateway uses the right keys immediately.
 */

import { z } from "zod";
import { eq, and } from "drizzle-orm";
import { llmGateway } from "../adapters/llm";
import { protectedProcedure, router } from "../_core/trpc";
import { getDb } from "../db";
import { llmSettings } from "../../drizzle/schema";

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Map a provider key to the env var names it uses for API key, base URL, and model. */
function providerEnvVars(providerKey: string): {
  apiKeyVar: string | null;
  baseUrlVar: string | null;
  modelVar: string | null;
} {
  switch (providerKey) {
    case "openai":
      return { apiKeyVar: "OPENAI_API_KEY", baseUrlVar: null, modelVar: "OPENAI_MODEL" };
    case "anthropic":
      return { apiKeyVar: "ANTHROPIC_API_KEY", baseUrlVar: null, modelVar: "ANTHROPIC_MODEL" };
    case "ollama":
      return { apiKeyVar: null, baseUrlVar: "OLLAMA_BASE_URL", modelVar: "OLLAMA_MODEL" };
    case "openai-compat":
      return { apiKeyVar: "OPENAI_COMPAT_API_KEY", baseUrlVar: "OPENAI_COMPAT_BASE_URL", modelVar: "OPENAI_COMPAT_MODEL" };
    default:
      return { apiKeyVar: null, baseUrlVar: null, modelVar: null };
  }
}

/** Inject a saved LLM setting row into process.env so the gateway picks it up. */
function applySettingToEnv(row: {
  providerKey: string;
  apiKey: string | null;
  baseUrl: string | null;
  model: string | null;
  customName: string | null;
  isActive: boolean;
}) {
  const vars = providerEnvVars(row.providerKey);
  if (vars.apiKeyVar && row.apiKey) process.env[vars.apiKeyVar] = row.apiKey;
  if (vars.baseUrlVar && row.baseUrl) process.env[vars.baseUrlVar] = row.baseUrl;
  if (vars.modelVar && row.model) process.env[vars.modelVar] = row.model;
  if (row.providerKey === "openai-compat" && row.customName) {
    process.env.OPENAI_COMPAT_NAME = row.customName;
  }
  if (row.isActive) {
    process.env.LLM_PROVIDER = row.providerKey;
  }
}

/**
 * Load persisted LLM settings from DB and inject into process.env.
 * Called once at server startup (from server/_core/index.ts).
 * Uses the owner's user ID (OWNER_OPEN_ID → users table lookup).
 */
export async function loadPersistedLlmSettings(): Promise<void> {
  try {
    const db = await getDb();
    if (!db) return;

    // Load all saved settings (we apply all, active one sets LLM_PROVIDER)
    const rows = await db.select().from(llmSettings).orderBy(llmSettings.updatedAt);
    for (const row of rows) {
      applySettingToEnv(row);
    }

    if (rows.length > 0) {
      const activeRow = rows.find((r) => r.isActive);
      console.log(
        `[LLM] Loaded ${rows.length} persisted provider setting(s) from DB.` +
        (activeRow ? ` Active: ${activeRow.providerKey}` : "")
      );
    }
  } catch (err) {
    // Non-fatal: fall back to env-only configuration
    console.warn("[LLM] Could not load persisted settings from DB:", err instanceof Error ? err.message : String(err));
  }
}

// ── Router ────────────────────────────────────────────────────────────────────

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

  /**
   * Get persisted key status per provider for the current user.
   * Returns masked status only — never the plaintext key.
   */
  getKeyStatus: protectedProcedure.query(async ({ ctx }) => {
    const db = await getDb();
    if (!db) return [];

    const userId = (ctx as { user?: { id: number } }).user?.id ?? 0;
    if (!userId) return [];

    const rows = await db
      .select({
        providerKey: llmSettings.providerKey,
        hasApiKey: llmSettings.apiKey,
        hasBaseUrl: llmSettings.baseUrl,
        model: llmSettings.model,
        customName: llmSettings.customName,
        isActive: llmSettings.isActive,
        updatedAt: llmSettings.updatedAt,
      })
      .from(llmSettings)
      .where(eq(llmSettings.userId, userId));

    // Mask: return boolean flags, not the actual key value
    return rows.map((r) => ({
      providerKey: r.providerKey,
      hasApiKey: !!r.hasApiKey,
      hasBaseUrl: !!r.hasBaseUrl,
      model: r.model ?? null,
      customName: r.customName ?? null,
      isActive: r.isActive,
      updatedAt: r.updatedAt,
    }));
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
   * Set the active provider at runtime AND persist to DB.
   * On next server restart, loadPersistedLlmSettings() will restore this configuration.
   */
  setActive: protectedProcedure
    .input(
      z.object({
        providerKey: z.string(),
        /** Optional credentials to persist */
        apiKey: z.string().optional(),
        baseUrl: z.string().optional(),
        model: z.string().optional(),
        /** Human-readable name for openai-compat custom providers */
        customName: z.string().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const userId = (ctx as { user?: { id: number } }).user?.id ?? 0;

      // ── Apply to process.env immediately (in-process, takes effect now) ──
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

      // ── Persist to DB (if we have a valid user) ──────────────────────────
      if (userId) {
        try {
          const db = await getDb();
          if (db) {
            // Mark all other providers as inactive for this user
            await db
              .update(llmSettings)
              .set({ isActive: false })
              .where(eq(llmSettings.userId, userId));

            // Upsert this provider's settings
            const existing = await db
              .select()
              .from(llmSettings)
              .where(and(eq(llmSettings.userId, userId), eq(llmSettings.providerKey, input.providerKey)))
              .limit(1);

            if (existing.length > 0) {
              await db
                .update(llmSettings)
                .set({
                  apiKey: input.apiKey ?? existing[0].apiKey,
                  baseUrl: input.baseUrl ?? existing[0].baseUrl,
                  model: input.model ?? existing[0].model,
                  customName: input.customName ?? existing[0].customName,
                  isActive: true,
                })
                .where(and(eq(llmSettings.userId, userId), eq(llmSettings.providerKey, input.providerKey)));
            } else {
              await db.insert(llmSettings).values({
                userId,
                providerKey: input.providerKey,
                apiKey: input.apiKey ?? null,
                baseUrl: input.baseUrl ?? null,
                model: input.model ?? null,
                customName: input.customName ?? null,
                isActive: true,
              });
            }
          }
        } catch (err) {
          // Non-fatal: in-process change already applied above
          console.warn("[LLM] Could not persist settings to DB:", err instanceof Error ? err.message : String(err));
        }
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
        persisted: !!userId,
        note: userId
          ? "Settings persisted to DB — will survive server restarts."
          : "In-process only (not authenticated) — set LLM_PROVIDER in your .env for permanent changes.",
      };
    }),

  /**
   * Clear persisted settings for a provider (removes the DB row).
   * In-process env vars are NOT cleared — they remain until server restart.
   */
  clearProvider: protectedProcedure
    .input(z.object({ providerKey: z.string() }))
    .mutation(async ({ input, ctx }) => {
      const userId = (ctx as { user?: { id: number } }).user?.id ?? 0;
      if (!userId) return { success: false, note: "Not authenticated" };

      const db = await getDb();
      if (!db) return { success: false, note: "Database not available" };

      await db
        .delete(llmSettings)
        .where(and(eq(llmSettings.userId, userId), eq(llmSettings.providerKey, input.providerKey)));

      return { success: true, note: `Cleared persisted settings for ${input.providerKey}` };
    }),
});
