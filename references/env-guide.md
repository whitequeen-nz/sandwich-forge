# Environment Variable Guide — Sandwich Agentic Forge

This document lists every environment variable the app reads, grouped by adapter. Use this as a reference when self-hosting.

## Auth (`AUTH_DRIVER`)

| Variable | Default | Description |
|----------|---------|-------------|
| `AUTH_DRIVER` | `manus` | Auth provider: `manus` \| `better-auth` \| `lucia` \| `jwt` |
| `JWT_SECRET` | *(injected)* | Secret for signing session cookies |
| `VITE_APP_ID` | *(injected)* | Manus OAuth application ID |
| `OAUTH_SERVER_URL` | *(injected)* | Manus OAuth backend base URL |
| `VITE_OAUTH_PORTAL_URL` | *(injected)* | Manus login portal URL |

## LLM Gateway (`LLM_PROVIDER`)

| Variable | Default | Description |
|----------|---------|-------------|
| `LLM_PROVIDER` | `manus` | LLM backend: `manus` \| `openai` \| `anthropic` \| `ollama` \| `openai-compat` |
| `OPENAI_API_KEY` | — | OpenAI API key (required for `openai` driver) |
| `OPENAI_MODEL` | `gpt-4o` | OpenAI model override |
| `ANTHROPIC_API_KEY` | — | Anthropic API key (required for `anthropic` driver) |
| `ANTHROPIC_MODEL` | `claude-opus-4-5` | Anthropic model override |
| `OLLAMA_BASE_URL` | `http://localhost:11434` | Ollama server URL (required for `ollama` driver) |
| `OLLAMA_MODEL` | `hermes3` | Ollama model name |
| `OPENAI_COMPAT_BASE_URL` | — | Base URL for any OpenAI-compatible endpoint |
| `OPENAI_COMPAT_API_KEY` | — | API key for the compatible endpoint |
| `OPENAI_COMPAT_MODEL` | `default` | Model name for the compatible endpoint |
| `OPENAI_COMPAT_NAME` | `OpenAI-compatible endpoint` | Display name shown in the UI |

## Storage (`STORAGE_DRIVER`)

| Variable | Default | Description |
|----------|---------|-------------|
| `STORAGE_DRIVER` | `manus` | Storage backend: `manus` \| `s3` \| `r2` \| `local` |
| `AWS_ACCESS_KEY_ID` | — | AWS access key (required for `s3` driver) |
| `AWS_SECRET_ACCESS_KEY` | — | AWS secret key |
| `AWS_S3_BUCKET` | `sandwich-forge` | S3 bucket name |
| `AWS_REGION` | `us-east-1` | AWS region |
| `CF_ACCOUNT_ID` | — | Cloudflare account ID (required for `r2` driver) |
| `CF_R2_ACCESS_KEY` | — | R2 access key |
| `CF_R2_SECRET_KEY` | — | R2 secret key |
| `CF_R2_BUCKET` | `sandwich-forge` | R2 bucket name |

## Database (`DATABASE_DRIVER`)

| Variable | Default | Description |
|----------|---------|-------------|
| `DATABASE_URL` | *(injected)* | MySQL/TiDB connection string |
| `DATABASE_DRIVER` | `mysql` | DB driver: `mysql` \| `postgres` |

## GitHub Integration

| Variable | Default | Description |
|----------|---------|-------------|
| `GITHUB_TOKEN` | — | Personal access token (scopes: `repo`) |
| `GITHUB_ORG` | — | Default org/username for repo creation |

## Manus Platform (auto-injected)

These are injected automatically when running on the Manus platform. Set them manually when self-hosting.

| Variable | Description |
|----------|-------------|
| `BUILT_IN_FORGE_API_URL` | Manus built-in API base URL |
| `BUILT_IN_FORGE_API_KEY` | Manus built-in API key (server-side) |
| `VITE_FRONTEND_FORGE_API_KEY` | Manus built-in API key (client-side) |
| `VITE_FRONTEND_FORGE_API_URL` | Manus built-in API URL (client-side) |
| `OWNER_OPEN_ID` | Owner's Manus open ID |
| `OWNER_NAME` | Owner's display name |
| `VITE_APP_LOGO` | App logo URL |
| `VITE_APP_TITLE` | App title shown in the browser tab |
