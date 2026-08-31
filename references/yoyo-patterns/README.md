# yoyo-evolve Patterns — Reference Files

Source: github.com/yologdev/yoyo-evolve (MIT licence)
Extracted: 2026-08-31
Genre: Self-evolving Rust CLI agent — different stack, same philosophy

## What these are

Selected files from yoyo-evolve — a coding agent that writes its own commits.
Started at 200 lines of Rust, now 158k+ lines, every commit agent-written, 5,400+ tests.

These are **reference patterns only** — not installed, not running.

## Files

### Philosophy / Agent Identity
- **`IDENTITY.md`** — Agent rules: one thing at a time, tests before features, journal every session, explain WHY not just what. Worth adapting for Sandwich's agent prompt design.
- **`DREAM.md`** — Agent's self-understanding and long-term goal framing. Interesting for agent identity design.

### Repurposable Workflows
- **`repurposable-workflows/evolve.yml`** — The 3-phase GitHub Actions pipeline: plan → implement → respond. Runs on a cron schedule, reads own source, picks improvements, implements, commits if tests pass. Could be adapted for Sandwich's autonomous improvement loop or any CI-driven agent pipeline.

## Key patterns worth borrowing

From IDENTITY.md:
- "One thing at a time, done well" — good rule for Sandwich agent prompts
- "Write tests before adding features" — already in Sandwich's QA agent design
- "I write a journal entry every session. Honest." — worth adding to Sandwich's build log design
- "I explain WHY, not just what. Every change has a reason." — good for agent log messages

From evolve.yml:
- 3-phase loop: plan → implement → respond
- Flat time gap between runs (prevents runaway loops)
- CI gate before commit (tests must pass)
- Self-contained: reads own source, no external context needed
