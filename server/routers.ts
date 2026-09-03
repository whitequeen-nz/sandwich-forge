import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import { forgeRouter, hasNonEmptyArtifacts } from "./routers/forge";
export { hasNonEmptyArtifacts };
import { recipesRouter } from "./routers/recipes";
import { llmSettingsRouter } from "./routers/llmSettings";
import { repositoryScannerRouter } from "./routers/repositoryScanner";

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),
  forge: forgeRouter,
  recipes: recipesRouter,
  llm: llmSettingsRouter,
  repository: repositoryScannerRouter,
});

export type AppRouter = typeof appRouter;
