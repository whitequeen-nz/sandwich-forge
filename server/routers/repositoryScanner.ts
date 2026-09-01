import { TRPCError } from "@trpc/server";
import { protectedProcedure, router } from "../_core/trpc";
import { repositoryScanInputSchema, scanGitHubRepository } from "../repositoryScanner";

export const repositoryScannerRouter = router({
  scan: protectedProcedure.input(repositoryScanInputSchema).mutation(async ({ input }) => {
    try {
      return await scanGitHubRepository(input);
    } catch (error) {
      throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof Error ? error.message : "Repository scan failed." });
    }
  }),
});
