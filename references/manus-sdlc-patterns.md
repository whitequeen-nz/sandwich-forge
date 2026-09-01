# Manus SDLC patterns (cherry-pick)

Source: his outputs on `melbazpeach-source/sandwich-agentic-forge` (audit 31 Aug 2026, scanner 73eb699 / d4b19f6, transplant guide). Not our code. Do not treat this as a build ticket.

Van: learn his logic; he is strong at full general SDLC AI. Cherry-pick thinking, not install Manus.

---

## How he thinks (the shape)

1. **Name the job, then the limit.** “This is a planner, not a complete boilerplate.” Bottom line before the table.
2. **Evidence before opinion.** Every gap has a file:line. No vibe gaps.
3. **Prompt ≠ runtime.** If it only lives in a prompt or UI, it is not done.
4. **P0 is correctness/security, not polish.** Auth, tenant isolation, durable jobs, secrets, dropped artifacts, executing untrusted code on the host.
5. **Sequence is a dependency graph.** Authorization → durable execution → artifact handoff → credential isolation → real tools → ops. Do not skip to features.
6. **Deterministic first, LLM second.** Cheap inventory / scanners / tests as proof. LLM findings are triage, not proof of safety.
7. **Bounded + read-only + no execute.** GitHub URL only, tree cap, no clone-any-URL, no running repo code, no LLM on intake for pass one.
8. **Preserve vs invent.** Detected `keep` is a contract. Gaps only. Inferred facts need HITL. Do not silently replace personality, prompts, or behaviour.
9. **Two artifacts when the local tree has diverged:** new-files patch + integration patch + a guide that says “do not overwrite Step0; merge the handler.” Safety branch. `--3way`.
10. **Ask the intake question** before architecture: GitHub, ZIP/folder, or running URL — each recovers different truth (prompts vs UX).
11. **Definition of complete** is operational (auth tests, durable resume, merged artifacts, isolated tools), not “the wizard looks done.”
12. **When asked for analysis, do not sneak-ship product code.** He left the audit as analysis because Van asked for analysis.

---

## Hybrid brownfield scan (his later output)

Pass 1 — deterministic inventory (what we copied).  
Pass 2 — bounded excerpts + inventory → LLM **productDNA / behavioral spec**, not generated code.  
Optional pass 3 — runtime screenshots / preview vs the spec.  
Architect treats the spec as a **preservation contract**; pivot/clarify instead of silent replace.

Must capture: product intent, personality, UI behavior, **the app’s own AI** (not Sandwich’s builder LLM), domain logic, integration contract, fidelity risks (evidenced / inferred / HITL).

Gemini example: model names, `@google/generative-ai` / `@google/genai`, system instructions, safety, streaming, tools, grounding, history, UI copy. Detecting the word “Gemini” is not enough.

---

## What not to copy blindly

- His P0 list is against *his* checkpoint (`166eea54`), not necessarily our `dev` (we already have JWT, MariaDB, pause/stop, Telegram HITL). Re-verify on our tree before treating an item as ours.
- No aggregators. His multi-provider gateway is a cousin of that problem — we keep direct providers.
- Do not invent pass 2 until Van says go.
