# Repository Scanner: Local Integration Guide

The scanner work is based on checkpoint `73eb6992`, with parent `02acf6d3`. Because your local build contains additional changes, do not overwrite your local branch or copy the entire project directory. Apply the new files first, then merge the integration hunks selectively.

## Files added

| File | Purpose |
|---|---|
| `server/repositoryScanner.ts` | Deterministic GitHub scanner. Validates URLs, reads a bounded tree and selected metadata files, detects stack layers, reports evidence and gaps, and never calls an LLM. |
| `server/routers/repositoryScanner.ts` | Protected tRPC mutation at `trpc.repository.scan`. It accepts a GitHub URL and optional PAT and returns the scan result. |
| `server/repositoryScanner.test.ts` | Unit tests for URL validation, deterministic detection, and inaccessible repositories. |

## Existing files changed

| File | Merge responsibility |
|---|---|
| `server/routers.ts` | Registers `repository: repositoryScannerRouter`. |
| `server/routers/forge.ts` | Adds the validated `repositoryScan` input schema and injects scan evidence into the Architect context. Preserve your local prompt and orchestrator additions around the changed lines. |
| `client/src/lib/wizardData.ts` | Adds `RepositoryScanLayer`, `RepositoryScanResult`, and optional `repositoryScan` wizard state. |
| `client/src/contexts/WizardContext.tsx` | Adds `setRepositoryScan`; changing the URL clears an old scan. |
| `client/src/pages/wizard/Step0Mode.tsx` | Replaces hardcoded detection and fake delays with the protected mutation and renders evidence-backed results. This is the most likely conflict file. |
| `client/src/pages/wizard/Step5Review.tsx` | Carries `repositoryScan` into saved recipe and build payload serialization. |

`todo.md` was also changed in the project checkpoint, but it is tracking metadata only. Keep your local TODO history and add the scanner items manually if needed.

## Recommended application sequence

First make a safety branch and preserve any uncommitted work:

```bash
git status
git switch -c integrate-repository-scanner
git add -A && git commit -m "checkpoint local additions before repository scanner"
```

If your local build is based on the same repository history, copy the two patch files into the repository. Apply the new-file patch first:

```bash
git apply --check repository-scanner-new-files.patch
git apply repository-scanner-new-files.patch
```

Then apply the integration patch as a three-way merge. This preserves surrounding local changes where Git can do so automatically:

```bash
git apply --3way --check repository-scanner-integration.patch
git apply --3way repository-scanner-integration.patch
```

If the local build is not based on the same commit, use the new-file patch and manually port the integration changes from the table above. In particular, do not replace all of `Step0Mode.tsx`; retain your local UI additions and replace only the existing-app scan handler, simulated constants, scan console condition, and reconcile panel.

## PAT and access behavior

Public repositories can be scanned without a PAT. Private repositories require a GitHub token with read access to the repository. The current UI reuses the existing session storage key `sandwich_github_pat` when present; the server also supports the configured `GITHUB_TOKEN`. Tokens are sent only to the server-side GitHub request and are not included in the returned scan result. Do not commit a token or place it in `.env.example` with a real value.

The scanner is deliberately limited to `https://github.com/owner/repository` URLs, a bounded tree, and a small set of high-value files. It does not clone arbitrary URLs, execute repository code, inspect secrets, or invoke a model during intake.

## Validation

Run these commands from the local project root:

```bash
pnpm install
pnpm test --run
npx tsc --noEmit
pnpm build
```

Expected scanner-specific coverage includes the new `server/repositoryScanner.test.ts` file. After logging in, select **Existing App**, enter a GitHub repository URL, and press **Scan**. The UI should show the real repository name, default branch, inspected file count, detected layers, and explicit gaps. The build review should carry the scan result into the Architect request.

## Important local-build caveat

The scanner only provides evidence to the Architect; it does not automatically merge files from the scanned repository into the generated output. A later brownfield import stage would be needed if you want file-level preservation or patch generation. The current implementation is therefore safe for analysis and gap-filling, but it remains read-only with respect to the scanned repository.
