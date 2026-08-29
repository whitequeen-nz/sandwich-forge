# AGENTS — Sandwich Forge

Sandwich is an agentic boilerplate forge. A wizard captures stack/feature choices → a 5-agent crew (Architect, Backend, Frontend, QA, Security) runs real LLM calls to scaffold a Claude Code-native, MCP-ready repo → GitHub repo created with all files pushed.

## Build Commands
```bash
pnpm install
pnpm dev          # dev server (Vite + Express)
pnpm build        # production build
pnpm test         # Vitest
pnpm db:push      # apply Drizzle schema to DB
```

## Architecture
- **Frontend:** React 19 + Vite + Tailwind 4 + tRPC client (`client/`)
- **Backend:** Express + tRPC server + Drizzle ORM (`server/`)
- **DB:** SQLite via Drizzle (`drizzle/schema.ts`)
- **Orchestrator:** `server/routers/forge.ts` — sequences 6 LLM agents, SSE streaming, HITL gate
- **Agent scaffold:** `server/agentScaffold.ts` — generates provider-aware repo files
- **Recovery:** `server/agentRecovery.ts` — retry, quarantine, HITL escalation

## Engine Routing
- Complex orchestration changes → Claude Code
- Quick targeted fixes → Codex
- Deploy/monitor/notify → Hermes
- Never touch `server/_core/` without reading it first (Manus framework plumbing)

## Security
- Leave `BUILT_IN_FORGE_API_URL` and `BUILT_IN_FORGE_API_KEY` EMPTY — Manus telemetry, not needed
- Never commit `.env.local`
- HITL gate fires on auth/billing paths — always approve manually
