import { eq, desc, and } from "drizzle-orm";
import { z } from "zod";
import { router, publicProcedure } from "../_core/trpc";
import { getDb } from "../db";
import { userRecipes } from "../../drizzle/schema";
import type { TrpcContext } from "../_core/context";

export const recipesRouter = router({
  /** List all recipes for the authenticated user */
  list: publicProcedure.query(async ({ ctx }) => {
    const userId = (ctx as TrpcContext).user?.id;
    if (!userId) return [];

    const db = await getDb();
    if (!db) return [];

    return db
      .select()
      .from(userRecipes)
      .where(eq(userRecipes.userId, userId))
      .orderBy(desc(userRecipes.createdAt));
  }),

  /** Save the current wizard config as a named recipe */
  save: publicProcedure
    .input(
      z.object({
        name: z.string().min(1).max(128),
        emoji: z.string().max(8).default("🥪"),
        tagline: z.string().max(256).optional(),
        tags: z.array(z.string()).default([]),
        difficulty: z.enum(["starter", "mid", "advanced"]).default("mid"),
        config: z.record(z.string(), z.unknown()),
        estimatedCostCents: z.number().int().min(0).default(0),
        sourceBuildId: z.number().int().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const userId = (ctx as TrpcContext).user?.id;
      if (!userId) throw new Error("Authentication required to save recipes");

      const db = await getDb();
      if (!db) throw new Error("Database not available");

      const [result] = await db.insert(userRecipes).values({
        userId,
        name: input.name,
        emoji: input.emoji,
        tagline: input.tagline ?? null,
        tags: input.tags,
        difficulty: input.difficulty,
        config: input.config,
        estimatedCostCents: input.estimatedCostCents,
        sourceBuildId: input.sourceBuildId ?? null,
        useCount: 0,
      });

      const insertId = (result as { insertId: number }).insertId;
      return { id: insertId, success: true };
    }),

  /** Delete a recipe owned by the current user */
  delete: publicProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ input, ctx }) => {
      const userId = (ctx as TrpcContext).user?.id;
      if (!userId) throw new Error("Authentication required");

      const db = await getDb();
      if (!db) throw new Error("Database not available");

      await db
        .delete(userRecipes)
        .where(and(eq(userRecipes.id, input.id), eq(userRecipes.userId, userId)));

      return { success: true };
    }),

  /** Increment use count when a recipe is selected */
  incrementUseCount: publicProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ input, ctx }) => {
      const userId = (ctx as TrpcContext).user?.id;
      if (!userId) return { success: false };

      const db = await getDb();
      if (!db) return { success: false };

      // Only increment for the owner's recipes
      const [recipe] = await db
        .select()
        .from(userRecipes)
        .where(and(eq(userRecipes.id, input.id), eq(userRecipes.userId, userId)))
        .limit(1);

      if (!recipe) return { success: false };

      await db
        .update(userRecipes)
        .set({ useCount: (recipe.useCount ?? 0) + 1 })
        .where(eq(userRecipes.id, input.id));

      return { success: true };
    }),

  /** Get a single recipe by ID (must be owned by current user) */
  get: publicProcedure
    .input(z.object({ id: z.number().int() }))
    .query(async ({ input, ctx }) => {
      const userId = (ctx as TrpcContext).user?.id;
      if (!userId) return null;

      const db = await getDb();
      if (!db) return null;

      const [recipe] = await db
        .select()
        .from(userRecipes)
        .where(and(eq(userRecipes.id, input.id), eq(userRecipes.userId, userId)))
        .limit(1);

      return recipe ?? null;
    }),
});
