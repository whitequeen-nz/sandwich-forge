# Fidelity Scanner: Local Integration Guide

This package contains only the semantic fidelity upgrade after the real deterministic scanner. It is based on scanner checkpoint `73eb6992` and fidelity checkpoint `5223fc17`. Because your local build has additional work, do not replace the project directory or overwrite the existing scanner wholesale.

## Files changed by the fidelity upgrade

| File | What changed |
|---|---|
| `server/repositoryScanner.ts` | Adds the optional single semantic LLM pass, bounded source excerpts, strict Product DNA schema, evidence-linked personality/function/journey/domain/AI/architecture extraction, Gemini/Google AI Studio detection rules, confidence, and preservation contract. |
| `server/repositoryScanner.test.ts` | Keeps deterministic tests explicitly `deepAnalysis: false` and verifies that this path does not call an LLM. |
| `server/routers/forge.ts` | Accepts Product DNA in the repository scan contract and injects a shared brownfield fidelity contract into Architect, Backend, Frontend, QA, Security, and DevOps prompts. |
| `client/src/lib/wizardData.ts` | Adds the typed Product DNA shape to wizard scan state. |
| `client/src/pages/wizard/Step0Mode.tsx` | Requests the explicit deep pass, reports semantic-analysis completion/confidence, and shows Product DNA summary, personality, core functions, and AI behavior. |

The previously added scanner files remain required: `server/repositoryScanner.ts`, `server/routers/repositoryScanner.ts`, and `server/repositoryScanner.test.ts`. The fidelity patch assumes those files already exist from checkpoint `73eb6992`; it is not a standalone patch for a project that has no deterministic scanner.

## Safe application sequence

First protect your local additions:

```bash
git status
git switch -c integrate-fidelity-scanner
git add -A && git commit -m "checkpoint local additions before fidelity scanner"
```

Copy `repository-scanner-fidelity.patch` into the local repository, then check and apply it against the scanner baseline:

```bash
git apply --check repository-scanner-fidelity.patch
git apply --3way repository-scanner-fidelity.patch
```

The patch changes five files and does not include `todo.md` or the earlier packaging patches. If your local scanner has diverged, apply the patch with `--reject` only after creating the safety commit, then merge the `.rej` hunks manually.

The most conflict-prone files are `server/repositoryScanner.ts`, `server/routers/forge.ts`, and `client/src/pages/wizard/Step0Mode.tsx`. Preserve local additions in those files. The essential semantic additions are:

1. `deepAnalysis` is an explicit scan input and defaults to enabled at the protected endpoint.
2. The deterministic inventory is passed into one bounded structured LLM request.
3. The returned `productDNA` includes personality, core functions, journeys, domain rules, AI behavior, architecture, preservation contract, and confidence.
4. The Architect and every downstream SDLC agent receive the same fidelity contract.
5. The UI exposes enough of the result for the user to catch a generic or low-confidence interpretation before building.

## Credit behavior

The structural GitHub scan makes no LLM call. The Existing App screen deliberately requests one semantic pass after the structural scan. The prompt limits the analysis to at most 24 selected files, 14,000 characters per excerpt, and approximately 110,000 total prompt characters. The semantic pass is not automatically retried by the scanner. Deterministic unit tests disable it, so the test suite consumes no model credits.

The semantic pass uses the app’s active provider through `llmGateway`, so it can use the configured Gemini, Claude, OpenAI, Ollama, or compatible provider. It uses strict JSON-schema output and a low temperature. For Gemini, the gateway’s normal `max_tokens` path is used; do not change it to GPT-specific `max_completion_tokens`.

## Validation

Run from the local project root:

```bash
pnpm install
pnpm test --run
npx tsc --noEmit
pnpm build
```

Then test the brownfield flow with a repository containing actual AI behavior. Confirm that the result names the real model/provider, identifies system instructions or their absence, detects streaming/tools/grounding/memory, lists actual core functions and user journeys, and presents a preservation contract before you start generation. If the Product DNA confidence is low or `questionsForHuman` is populated, treat that as a clarification gate rather than allowing a generic rebuild.

## Important boundary

This upgrade improves source understanding; it still does not execute the source app, crawl every route, render screenshots, or merge source files into the generated repository. A later runtime-observation pass and brownfield patch-generation stage would improve visual and behavioral fidelity further.
