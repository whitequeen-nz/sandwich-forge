# Empty Repository Recovery Fix — Local Integration Guide

This package applies the fix for the build-6 failure in which approving the Architect Human-in-the-Loop gate jumped directly to finalization. The result was a misleading `done` status with empty or nearly empty output. The package is deliberately selective so it can be applied to a locally modified Sandwich build without replacing unrelated work.

## Package contents

| File | Purpose |
|---|---|
| `empty-repository-recovery.patch` | Selective source patch for orchestration, export, status schema, and regression tests. |
| `empty-repository-recovery.sql` | Non-destructive MySQL/TiDB alteration adding the `devops` value to `builds.status`. |
| `empty-repository-recovery-integration.md` | This application and validation guide. |

The source patch changes only `drizzle/schema.ts`, `server/routers/forge.ts`, `server/routers.ts`, and `server/forge.test.ts`. It does not replace the repository scanner, Product DNA work, UI, local environment files, or any other local additions.

## Recommended application sequence

First create a safety branch and confirm that the working tree is understood. Do not use a hard reset.

```bash
git switch -c before-empty-recovery-fix
git status --short
git diff --stat
```

Copy `empty-repository-recovery.patch` and `empty-repository-recovery.sql` into the root of the local build, or provide their absolute paths to the commands below. Check whether the patch applies cleanly before changing anything:

```bash
git apply --check /path/to/empty-repository-recovery.patch
```

If the check succeeds, apply the patch:

```bash
git apply /path/to/empty-repository-recovery.patch
```

If the check reports conflicts, stop and preserve the conflict state. Do not overwrite the local files wholesale. The intended manual merge points are listed below.

| File | Required merge behavior |
|---|---|
| `server/routers/forge.ts` | Make HITL approval call the normal orchestration pipeline with only the Architect peer-review gate bypassed. Keep the non-empty artifact guard, truthful final-security fallback, DevOps output merge, and export refusal. Preserve local prompt and scanner changes. |
| `server/routers.ts` | Re-export `hasNonEmptyArtifacts` if the local test imports it from `server/routers`. |
| `server/forge.test.ts` | Add the two artifact invariant tests without removing local tests. |
| `drizzle/schema.ts` | Add `"devops"` to the `builds.status` enum. |

## Database update

After the TypeScript schema contains `devops`, apply the supplied SQL once against the same database used by the local build. It extends the enum and does not delete or rewrite existing status values.

```bash
mysql "$DATABASE_URL" < empty-repository-recovery.sql
```

If the local project uses a different migration mechanism, execute the one statement in the SQL file through that mechanism instead. Verify that existing rows remain unchanged and that the column accepts `devops`.

## Validation

From the local build root, run:

```bash
pnpm check
pnpm test --run
pnpm build
```

The patched source should report a clean TypeScript check, the artifact-invariant tests should pass, and the production build should complete. The reference build passed **21 tests**.

For a functional brownfield test, use a small repository and observe the following sequence after the Architect gate is approved:

```text
planning → scaffolding → securing → backend → frontend → devops → verifying → finalizing → done
```

The build must not become `done` if all generated contents are empty. A final security provider failure must produce a blocked/failed build rather than a false security pass. A successful build should persist backend, frontend, and DevOps files in its generated output.

## What changed behaviorally

The previous approval path called finalization directly. The corrected path starts the regular orchestrator again and bypasses only the already-approved Architect peer-review gate, allowing scaffolding and all downstream agents to run. This may repeat the Architect generation call once; it avoids silently accepting an incomplete build and keeps the implementation credit-frugal by not repeating the already-approved review.

Final security exhaustion is now fail-closed. The previous fallback claimed `signedOff: true` after all retries were exhausted. It now records an unavailable security review and blocks completion.

Finalization now requires at least one non-empty generated artifact. Repository export also refuses an empty file list instead of sending an invalid repository request. DevOps files are included in the persisted output, and the `devops` status is represented explicitly in the database schema.

## Rollback

If the local integration causes an unrelated conflict, restore the safety branch or use the local project’s normal branch workflow. Keep the original local branch intact. The packaged source checkpoint can also be restored from the supplied project version attachment.
