# CoreCoder Patterns — Reference Files

Source: whitequeen-nz/ferris-corecoder (forked from he-yufeng/CoreCoder)
Extracted: 2026-08-31
License: MIT

## What these are

Cherry-picked source files from CoreCoder — a minimal 1,081-line Python coding agent.
These are **reference patterns only** — not installed, not running. No litellm dependency.

## Why they're here

Sandwich's "Existing App" scan is currently fake (hardcoded demo output from Manus).
These files show how to build a **real codebase reader** — the patterns we need for
Sandwich's Architect agent to actually read, understand, and act on an existing repo.

## Files

### Core loop
- **`agent.py`** — the main agent loop: read → think → edit → execute → report. 162 lines.
- **`context.py`** — how it builds and manages context from a codebase (file tree, contents)
- **`prompt.py`** — system prompt construction for the coding agent
- **`llm.py`** — LLM call wrapper with streaming + tool call handling (ignore litellm parts, keep the streaming pattern)

### Tools (primitives for codebase interaction)
- **`tools/read.py`** — read files from a repo with line numbers, truncation handling
- **`tools/write.py`** — write/create files, create directories
- **`tools/bash.py`** — execute shell commands safely
- **`tools/grep.py`** — search file contents with regex
- **`tools/glob_tool.py`** — find files by pattern
- **`tools/base.py`** — base tool class, tool registration pattern

## How to use these

When building Sandwich's real scan (replacing the fake scan in `server/routers/forge.ts`):

1. Read `tools/read.py` and `tools/grep.py` — these are the primitives for reading a repo
2. Read `agent.py` — the loop structure shows how to sequence: discover → read → understand → act
3. Read `context.py` — shows how to build a structured picture of a codebase from its files
4. Adapt the patterns into TypeScript for the Architect agent's real scan prompt

## What NOT to do

- Do not install or run these files
- Do not use litellm (no aggregators rule)
- Do not copy wholesale — adapt the patterns to TypeScript + the Sandwich stack
