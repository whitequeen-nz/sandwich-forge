// ── Wizard Data ───────────────────────────────────────────────────────────────
// All static data driving the Sandwich wizard UI.

export type StackLayer =
  | "runtime"
  | "framework"
  | "styling"
  | "api"
  | "auth"
  | "database"
  | "payments"
  | "modelGateway"
  | "storage"
  | "email"
  | "deploy";

export interface StackOption {
  id: string;
  em: string;
  name: string;
  desc: string;
  price: string; // "free" | "$X/mo" | "usage"
  priceCents: number; // monthly USD cents
  tags?: string[];
  recommended?: boolean;
}

export const STACK: Record<StackLayer, { label: string; labelAI: string; options: StackOption[] }> =
  {
    runtime: {
      label: "Runtime",
      labelAI: "runtime_env",
      options: [
        {
          id: "none-runtime",
          em: "⊘",
          name: "None / Skip",
          desc: "Client-side only — no server runtime needed (e.g. React+Vite SPA, static site)",
          price: "free",
          priceCents: 0,
        },
        {
          id: "node",
          em: "🟢",
          name: "Node.js",
          desc: "V8-powered server runtime, npm ecosystem",
          price: "free",
          priceCents: 0,
          recommended: true,
        },
        {
          id: "bun",
          em: "🍞",
          name: "Bun",
          desc: "All-in-one JS runtime, fast native bundler",
          price: "free",
          priceCents: 0,
        },
        {
          id: "deno",
          em: "🦕",
          name: "Deno",
          desc: "Secure-by-default, TypeScript-native runtime",
          price: "free",
          priceCents: 0,
        },
        {
          id: "python",
          em: "🐍",
          name: "Python",
          desc: "FastAPI / Flask / Django — great for AI/ML backends",
          price: "free",
          priceCents: 0,
        },
        {
          id: "custom-runtime",
          em: "＋",
          name: "Add your own",
          desc: "Custom runtime — crew will pull docs and wire it in",
          price: "varies",
          priceCents: 0,
        },
      ],
    },
    framework: {
      label: "Framework",
      labelAI: "web_framework",
      options: [
        {
          id: "react-vite",
          em: "⚛️",
          name: "React + Vite",
          desc: "Pure SPA — React 19, Vite, TypeScript. No SSR, no server.",
          price: "free",
          priceCents: 0,
          recommended: true,
        },
        {
          id: "nextjs",
          em: "▲",
          name: "Next.js",
          desc: "React full-stack, App Router, RSC, SSR/SSG",
          price: "free",
          priceCents: 0,
        },
        {
          id: "remix",
          em: "💿",
          name: "Remix",
          desc: "Web-standards full-stack React framework",
          price: "free",
          priceCents: 0,
        },
        {
          id: "vue-vite",
          em: "💚",
          name: "Vue + Vite",
          desc: "Vue 3 SPA — Composition API, Vite, TypeScript",
          price: "free",
          priceCents: 0,
        },
        {
          id: "nuxt",
          em: "💚",
          name: "Nuxt",
          desc: "Vue full-stack, SSR/SSG/SPA hybrid",
          price: "free",
          priceCents: 0,
        },
        {
          id: "sveltekit",
          em: "🧡",
          name: "SvelteKit",
          desc: "Svelte full-stack, zero-runtime overhead",
          price: "free",
          priceCents: 0,
        },
        {
          id: "hono",
          em: "🔥",
          name: "Hono + Vite",
          desc: "Ultra-fast edge-first API + React frontend",
          price: "free",
          priceCents: 0,
        },
        {
          id: "vanilla-vite",
          em: "🍦",
          name: "Vanilla + Vite",
          desc: "Plain JS/TS, no framework — great for tools and demos",
          price: "free",
          priceCents: 0,
        },
        {
          id: "none-framework",
          em: "⊘",
          name: "None / Skip",
          desc: "API-only or custom — no UI framework",
          price: "free",
          priceCents: 0,
        },
        {
          id: "custom-framework",
          em: "＋",
          name: "Add your own",
          desc: "Custom framework — crew will pull docs and wire it in",
          price: "varies",
          priceCents: 0,
        },
      ],
    },
    styling: {
      label: "Styling",
      labelAI: "css_layer",
      options: [
        {
          id: "tailwind",
          em: "🌊",
          name: "Tailwind CSS",
          desc: "Utility-first, JIT, v4",
          price: "free",
          priceCents: 0,
          recommended: true,
        },
        {
          id: "shadcn",
          em: "🎨",
          name: "shadcn/ui",
          desc: "Radix primitives + Tailwind, copy-paste components",
          price: "free",
          priceCents: 0,
        },
        {
          id: "styled",
          em: "💅",
          name: "styled-components",
          desc: "CSS-in-JS, dynamic theming",
          price: "free",
          priceCents: 0,
        },
        {
          id: "custom-styling",
          em: "＋",
          name: "Add your own",
          desc: "Custom styling solution",
          price: "varies",
          priceCents: 0,
        },
      ],
    },
    api: {
      label: "API Layer",
      labelAI: "api_transport",
      options: [
        {
          id: "trpc",
          em: "🔗",
          name: "tRPC",
          desc: "End-to-end typesafe, no schema files",
          price: "free",
          priceCents: 0,
          recommended: true,
        },
        {
          id: "graphql",
          em: "◈",
          name: "GraphQL",
          desc: "Flexible query language, schema-first",
          price: "free",
          priceCents: 0,
        },
        {
          id: "rest",
          em: "🌐",
          name: "REST / OpenAPI",
          desc: "HTTP verbs, OpenAPI spec generation",
          price: "free",
          priceCents: 0,
        },
        {
          id: "custom-api",
          em: "＋",
          name: "Add your own",
          desc: "Custom API layer",
          price: "varies",
          priceCents: 0,
        },
      ],
    },
    auth: {
      label: "Auth",
      labelAI: "auth_provider",
      options: [
        {
          id: "none-auth",
          em: "⊘",
          name: "None / Skip",
          desc: "No auth — public app or you'll add it manually later",
          price: "free",
          priceCents: 0,
        },
        {
          id: "pin-gate",
          em: "🍑",
          name: "PIN-gate",
          desc: "Client-side AES-256-GCM + PBKDF2. You pick the PIN. Zero backend, zero dependencies.",
          price: "free",
          priceCents: 0,
        },
        {
          id: "better-auth",
          em: "🔐",
          name: "Better Auth",
          desc: "Self-hosted, your DB, full control",
          price: "free",
          priceCents: 0,
          recommended: true,
        },
        {
          id: "clerk",
          em: "🧑‍💼",
          name: "Clerk",
          desc: "Hosted auth, prebuilt UI, social login",
          price: "$25/mo",
          priceCents: 2500,
        },
        {
          id: "auth0",
          em: "🔒",
          name: "Auth0",
          desc: "Enterprise SSO, SAML, OIDC",
          price: "$23/mo",
          priceCents: 2300,
        },
        {
          id: "supabase-auth",
          em: "🟢",
          name: "Supabase Auth",
          desc: "Postgres-native auth, magic links, social login",
          price: "free",
          priceCents: 0,
        },
        {
          id: "custom-auth",
          em: "＋",
          name: "Add your own",
          desc: "Custom auth solution",
          price: "varies",
          priceCents: 0,
        },
      ],
    },
    database: {
      label: "Database",
      labelAI: "db_provider",
      options: [
        {
          id: "none-db",
          em: "⊘",
          name: "None / Skip",
          desc: "No database — static app, client-side only, or you'll wire it later",
          price: "free",
          priceCents: 0,
        },
        {
          id: "sqlite",
          em: "🗂️",
          name: "SQLite",
          desc: "Local file-based DB — perfect for self-hosted, offline, or simple apps",
          price: "free",
          priceCents: 0,
        },
        {
          id: "neon",
          em: "⚡",
          name: "Neon",
          desc: "Serverless Postgres, branching, autoscale",
          price: "free",
          priceCents: 0,
          recommended: true,
        },
        {
          id: "supabase-db",
          em: "🟢",
          name: "Supabase",
          desc: "Postgres + realtime + storage + edge functions",
          price: "free",
          priceCents: 0,
        },
        {
          id: "turso",
          em: "🦅",
          name: "Turso",
          desc: "Distributed SQLite, edge-native, low latency",
          price: "free",
          priceCents: 0,
        },
        {
          id: "mongodb",
          em: "🍃",
          name: "MongoDB Atlas",
          desc: "Document DB, flexible schema, full-text search",
          price: "free",
          priceCents: 0,
        },
        {
          id: "redis",
          em: "🔴",
          name: "Redis / Upstash",
          desc: "In-memory key-value, caching, pub/sub, rate limiting",
          price: "free",
          priceCents: 0,
        },
        {
          id: "planetscale",
          em: "🪐",
          name: "PlanetScale",
          desc: "MySQL-compatible, horizontal sharding",
          price: "$39/mo",
          priceCents: 3900,
        },
        {
          id: "custom-db",
          em: "＋",
          name: "Add your own",
          desc: "Custom database — crew will wire it in",
          price: "varies",
          priceCents: 0,
        },
      ],
    },
    payments: {
      label: "Payments",
      labelAI: "payment_provider",
      options: [
        {
          id: "stripe",
          em: "💳",
          name: "Stripe",
          desc: "Subscriptions, checkout, billing portal",
          price: "usage",
          priceCents: 0,
          recommended: true,
        },
        {
          id: "lemon",
          em: "🍋",
          name: "Lemon Squeezy",
          desc: "Merchant of record, global tax handling",
          price: "usage",
          priceCents: 0,
        },
        {
          id: "paddle",
          em: "🏓",
          name: "Paddle",
          desc: "B2B SaaS billing, VAT handling",
          price: "usage",
          priceCents: 0,
        },
        {
          id: "none-payments",
          em: "⊘",
          name: "None",
          desc: "Skip payments for now",
          price: "free",
          priceCents: 0,
        },
      ],
    },
    modelGateway: {
      label: "Model Gateway",
      labelAI: "llm_gateway",
      options: [
        {
          id: "anthropic",
          em: "🤖",
          name: "Anthropic",
          desc: "Claude Sonnet 4 / Opus 4, tool use, extended thinking",
          price: "usage",
          priceCents: 0,
          recommended: true,
        },
        {
          id: "openai",
          em: "🧠",
          name: "OpenAI",
          desc: "GPT-4o, o1, function calling",
          price: "usage",
          priceCents: 0,
        },
        {
          id: "gemini",
          em: "♊",
          name: "Google Gemini",
          desc: "Gemini 2.5 Pro / Flash, multimodal, long context",
          price: "usage",
          priceCents: 0,
        },
        {
          id: "ollama",
          em: "🦙",
          name: "Ollama (local)",
          desc: "Run models locally — Llama, Mistral, Phi, Gemma",
          price: "free",
          priceCents: 0,
        },
        {
          id: "openrouter",
          em: "🔀",
          name: "OpenRouter",
          desc: "Multi-model gateway, fallback routing",
          price: "usage",
          priceCents: 0,
        },
        {
          id: "none-model",
          em: "⊘",
          name: "None",
          desc: "No model gateway",
          price: "free",
          priceCents: 0,
        },
      ],
    },
    storage: {
      label: "Storage",
      labelAI: "object_storage",
      options: [
        {
          id: "s3",
          em: "🪣",
          name: "AWS S3",
          desc: "Object storage, global CDN",
          price: "usage",
          priceCents: 0,
          recommended: true,
        },
        {
          id: "r2",
          em: "☁️",
          name: "Cloudflare R2",
          desc: "Zero egress fees, S3-compatible",
          price: "usage",
          priceCents: 0,
        },
        {
          id: "supabase-storage",
          em: "🗄️",
          name: "Supabase Storage",
          desc: "Integrated with Supabase, RLS-aware",
          price: "free",
          priceCents: 0,
        },
        {
          id: "none-storage",
          em: "⊘",
          name: "None",
          desc: "No file storage",
          price: "free",
          priceCents: 0,
        },
      ],
    },
    email: {
      label: "Email",
      labelAI: "email_provider",
      options: [
        {
          id: "resend",
          em: "📧",
          name: "Resend",
          desc: "Developer-first transactional email",
          price: "free",
          priceCents: 0,
          recommended: true,
        },
        {
          id: "sendgrid",
          em: "📨",
          name: "SendGrid",
          desc: "High-volume, marketing + transactional",
          price: "free",
          priceCents: 0,
        },
        {
          id: "postmark",
          em: "📮",
          name: "Postmark",
          desc: "Reliable delivery, detailed analytics",
          price: "$15/mo",
          priceCents: 1500,
        },
        {
          id: "none-email",
          em: "⊘",
          name: "None",
          desc: "No email provider",
          price: "free",
          priceCents: 0,
        },
      ],
    },
    deploy: {
      label: "Deploy",
      labelAI: "deploy_target",
      options: [
        {
          id: "vercel",
          em: "▲",
          name: "Vercel",
          desc: "Edge-first, preview deploys, DX-optimized",
          price: "free",
          priceCents: 0,
          recommended: true,
        },
        {
          id: "cloudflare",
          em: "🌩️",
          name: "Cloudflare Pages",
          desc: "Global edge, Workers integration",
          price: "free",
          priceCents: 0,
        },
        {
          id: "fly",
          em: "🪰",
          name: "Fly.io",
          desc: "Docker-native, multi-region VMs",
          price: "$5/mo",
          priceCents: 500,
        },
        {
          id: "railway",
          em: "🚂",
          name: "Railway",
          desc: "Zero-config deployments, Postgres included",
          price: "$5/mo",
          priceCents: 500,
        },
        {
          id: "custom-deploy",
          em: "＋",
          name: "Add your own",
          desc: "Custom deploy target",
          price: "varies",
          priceCents: 0,
        },
      ],
    },
  };

// ── Features ──────────────────────────────────────────────────────────────────
export interface SubFeature {
  id: string;
  label: string;
  labelAI: string;
  locked?: boolean;
}

export interface FeatureModule {
  id: string;
  em: string;
  label: string;
  labelAI: string;
  desc: string;
  descAI: string;
  tech: string;
  locked?: boolean;
  subFeatures: SubFeature[];
}

export const FEATURES: FeatureModule[] = [
  {
    id: "ui-foundation",
    em: "🎨",
    label: "UI Foundation",
    labelAI: "ui_foundation",
    desc: "Component library, theming, dark mode, responsive layout, toast notifications",
    descAI: "shadcn/ui primitives, Tailwind tokens, next-themes, Sonner, responsive grid",
    tech: "shadcn/ui + Tailwind + next-themes",
    subFeatures: [
      { id: "dark-mode", label: "Dark mode", labelAI: "theme_dark" },
      { id: "component-lib", label: "Component library", labelAI: "component_registry" },
      { id: "toast", label: "Toast notifications", labelAI: "toast_notifications" },
      { id: "onboarding", label: "Onboarding flow", labelAI: "onboarding_wizard" },
      {
        id: "i18n",
        label: "Internationalisation",
        labelAI: "i18n_layer",
        locked: true,
      },
      {
        id: "dual-dashboard",
        label: "Dual dashboard (Human + AI)",
        labelAI: "dual_dashboard",
        locked: true,
      },
    ],
  },
  {
    id: "auth",
    em: "🔐",
    label: "Authentication",
    labelAI: "auth_module",
    desc: "Email/password, social login, OTP, 2FA, password recovery, rate limiting",
    descAI: "email_password | social_oauth | otp_verification | totp_2fa | brute_force_protection",
    tech: "Better Auth / Clerk / Auth0",
    subFeatures: [
      { id: "email-pw", label: "Email + password", labelAI: "email_password" },
      { id: "social", label: "Social login", labelAI: "social_oauth" },
      { id: "otp", label: "Email OTP verification", labelAI: "otp_verification" },
      { id: "2fa", label: "2FA + backup codes", labelAI: "totp_2fa" },
      { id: "pw-recovery", label: "Password recovery", labelAI: "password_recovery" },
      { id: "rate-limit", label: "Rate limiting", labelAI: "brute_force_protection" },
    ],
  },
  {
    id: "multi-tenancy",
    em: "🏢",
    label: "Multi-tenancy",
    labelAI: "multi_tenancy",
    desc: "Organisations, invite by email, RBAC, row-level security, data isolation",
    descAI: "org_model | email_invite | rbac | rls_postgres | data_isolation",
    tech: "Postgres RLS + Drizzle",
    subFeatures: [
      { id: "orgs", label: "Organisations / teams", labelAI: "org_model" },
      { id: "invite", label: "Invite by email", labelAI: "email_invite" },
      { id: "rbac", label: "Role-based access control", labelAI: "rbac" },
      { id: "rls", label: "Row-level security", labelAI: "rls_postgres" },
    ],
  },
  {
    id: "commerce",
    em: "💳",
    label: "Commerce",
    labelAI: "billing_module",
    desc: "Subscriptions, checkout, billing portal, usage metering, webhook handling",
    descAI: "stripe_subscriptions | checkout_session | billing_portal | usage_metering | webhooks",
    tech: "Stripe",
    subFeatures: [
      { id: "subscriptions", label: "Subscriptions", labelAI: "stripe_subscriptions" },
      { id: "checkout", label: "Checkout session", labelAI: "checkout_session" },
      { id: "portal", label: "Billing portal", labelAI: "billing_portal" },
      { id: "metering", label: "Usage metering", labelAI: "usage_metering" },
      { id: "webhooks", label: "Webhook handling", labelAI: "stripe_webhooks" },
    ],
  },
  {
    id: "ops",
    em: "🛡️",
    label: "Ops & Compliance",
    labelAI: "ops_compliance",
    desc: "Audit logs, security headers, key vault, GDPR data export, rate limiting",
    descAI: "audit_log | security_headers | key_vault | gdpr_export | api_rate_limit",
    tech: "Helmet + custom vault",
    subFeatures: [
      { id: "audit-log", label: "Audit logs", labelAI: "audit_log" },
      { id: "sec-headers", label: "Security headers", labelAI: "security_headers" },
      { id: "key-vault", label: "Key vault", labelAI: "key_vault", locked: true },
      { id: "gdpr", label: "GDPR data export", labelAI: "gdpr_export" },
    ],
  },
  {
    id: "ai-platform",
    em: "🤖",
    label: "AI & Platform",
    labelAI: "ai_platform",
    desc: "Model gateway, streaming completions, agent context files, MCP wiring",
    descAI: "llm_gateway | streaming_completions | claude_md | agents_md | mcp_json",
    tech: "Anthropic SDK + MCP",
    locked: false,
    subFeatures: [
      { id: "llm-gateway", label: "Model gateway", labelAI: "llm_gateway", locked: true },
      { id: "streaming", label: "Streaming completions", labelAI: "streaming_completions" },
      { id: "claude-md", label: "CLAUDE.md", labelAI: "claude_md", locked: true },
      { id: "agents-md", label: "AGENTS.md", labelAI: "agents_md", locked: true },
      { id: "mcp-json", label: ".mcp.json wiring", labelAI: "mcp_json", locked: true },
    ],
  },
  {
    id: "quality",
    em: "✅",
    label: "Quality & Infra",
    labelAI: "quality_infra",
    desc: "Unit tests, e2e Playwright, Docker Compose, CI/CD pipeline, database studio",
    descAI: "vitest | playwright_e2e | docker_compose | github_actions | db_studio",
    tech: "Vitest + Playwright + Docker",
    subFeatures: [
      { id: "unit-tests", label: "Unit tests (Vitest)", labelAI: "vitest" },
      { id: "e2e", label: "E2E tests (Playwright)", labelAI: "playwright_e2e" },
      { id: "docker", label: "Docker Compose", labelAI: "docker_compose" },
      { id: "ci", label: "CI/CD pipeline", labelAI: "github_actions" },
      { id: "db-studio", label: "Database studio", labelAI: "db_studio" },
    ],
  },
];

// ── Packages ──────────────────────────────────────────────────────────────────
export interface PackageItem {
  id: string;
  name: string;
  desc: string;
  descAI: string;
  registry: "npm" | "jsr" | "pypi";
  category: string;
}

export const PACKAGES: PackageItem[] = [
  {
    id: "zod",
    name: "zod",
    desc: "TypeScript-first schema validation",
    descAI: "schema_validation_ts",
    registry: "npm",
    category: "Validation",
  },
  {
    id: "drizzle-orm",
    name: "drizzle-orm",
    desc: "TypeScript ORM, SQL-like query builder",
    descAI: "orm_sql_builder",
    registry: "npm",
    category: "Database",
  },
  {
    id: "tanstack-query",
    name: "@tanstack/react-query",
    desc: "Async state management, caching, sync",
    descAI: "async_state_cache",
    registry: "npm",
    category: "State",
  },
  {
    id: "framer-motion",
    name: "framer-motion",
    desc: "Production-ready motion library for React",
    descAI: "animation_library",
    registry: "npm",
    category: "UI",
  },
  {
    id: "date-fns",
    name: "date-fns",
    desc: "Modular date utility library",
    descAI: "date_utils",
    registry: "npm",
    category: "Utilities",
  },
  {
    id: "nanoid",
    name: "nanoid",
    desc: "Tiny, secure URL-friendly unique IDs",
    descAI: "uid_generator",
    registry: "npm",
    category: "Utilities",
  },
  {
    id: "recharts",
    name: "recharts",
    desc: "Composable charting library for React",
    descAI: "charting_react",
    registry: "npm",
    category: "Charts",
  },
  {
    id: "lucide-react",
    name: "lucide-react",
    desc: "Beautiful & consistent icon library",
    descAI: "icon_library",
    registry: "npm",
    category: "UI",
  },
];

export interface McpServer {
  id: string;
  em: string;
  name: string;
  desc: string;
  descAI: string;
}

export const MCP_SERVERS: McpServer[] = [
  {
    id: "mcp-github",
    em: "🐙",
    name: "GitHub",
    desc: "Repo management, PRs, issues, code search",
    descAI: "github_mcp_server",
  },
  {
    id: "mcp-postgres",
    em: "🐘",
    name: "Postgres",
    desc: "Direct DB queries, schema introspection",
    descAI: "postgres_mcp_server",
  },
  {
    id: "mcp-filesystem",
    em: "📁",
    name: "Filesystem",
    desc: "Read/write project files in sandbox",
    descAI: "filesystem_mcp_server",
  },
  {
    id: "mcp-slack",
    em: "💬",
    name: "Slack",
    desc: "Send notifications, read channels",
    descAI: "slack_mcp_server",
  },
  {
    id: "mcp-jira",
    em: "📋",
    name: "JIRA / Linear",
    desc: "Create issues, update sprints",
    descAI: "jira_linear_mcp_server",
  },
  {
    id: "mcp-playwright",
    em: "🎭",
    name: "Playwright",
    desc: "Browser automation, e2e test runner",
    descAI: "playwright_mcp_server",
  },
  {
    id: "mcp-sentry",
    em: "🚨",
    name: "Sentry",
    desc: "Error tracking, performance monitoring",
    descAI: "sentry_mcp_server",
  },
];

// ── Agents ────────────────────────────────────────────────────────────────────
export interface AgentDef {
  id: string;
  em: string;
  name: string;
  nameAI: string;
  role: string;
  roleAI: string;
  desc: string;
  descAI: string;
  permissions: string[];
  permissionsAI: string[];
  locked: boolean;
  defaultOn: boolean;
  color: string;
}

export const AGENTS: AgentDef[] = [
  {
    id: "architect",
    em: "🗺️",
    name: "Architect",
    nameAI: "agent_architect",
    role: "Plans the structure and writes shared context files",
    roleAI: "plan_scaffold_write_rules",
    desc: "Runs first. Reads your stack and feature choices, lays out the file tree, and writes AGENTS.md plus project conventions — so every other agent builds on shared context rather than guessing.",
    descAI:
      "ROLE=architect | RUNS=first | WRITES=[CLAUDE.md,AGENTS.md,file_tree] | SETS=project_conventions | CONTEXT=shared_for_all_agents",
    permissions: ["Plan structure", "Scaffold file tree", "Write AGENTS.md", "Set conventions"],
    permissionsAI: ["plan", "scaffold_tree", "write_rules", "write_claude_md"],
    locked: false,
    defaultOn: true,
    color: "#ffd02f",
  },
  {
    id: "frontend",
    em: "🎨",
    name: "Frontend Eng",
    nameAI: "agent_frontend",
    role: "Builds UI, dashboards, i18n, and component library",
    roleAI: "build_ui_components_i18n",
    desc: "Builds the UI, the dual human + AI dashboards, i18n wiring, dark mode, and the component library from shadcn primitives.",
    descAI:
      "ROLE=frontend_engineer | BUILDS=[ui,dual_dashboard,i18n,dark_mode,components] | TOOLS=[read_schema,write_components,run_vite]",
    permissions: ["Read schema", "Write components", "Run Vite build"],
    permissionsAI: ["read_schema", "write_components", "run_vite"],
    locked: false,
    defaultOn: true,
    color: "#c9b8ff",
  },
  {
    id: "backend",
    em: "⚙️",
    name: "Backend Eng",
    nameAI: "agent_backend",
    role: "Deploys functions, runs migrations, configures auth and model gateway",
    roleAI: "deploy_migrate_configure",
    desc: "Deploys edge functions, runs DB migrations, creates storage buckets, and configures auth providers and the model gateway directly.",
    descAI:
      "ROLE=backend_engineer | OPS=[migrate_db,deploy_fn,config_auth,config_model_gateway] | TOOLS=[db,deploy,config,logs]",
    permissions: ["Migrate DB", "Deploy functions", "Config auth", "Read logs"],
    permissionsAI: ["migrate_db", "deploy_fn", "config_auth", "read_logs"],
    locked: false,
    defaultOn: true,
    color: "#0fbcb0",
  },
  {
    id: "devops",
    em: "🚀",
    name: "DevOps",
    nameAI: "agent_devops",
    role: "Generates CI/CD pipelines, Dockerfiles, and deployment manifests",
    roleAI: "generate_cicd_docker_deploy",
    desc: "Generates the full DevOps layer: GitHub Actions CI/CD workflows, multi-stage Dockerfile, docker-compose, deployment manifests for Vercel/Railway/Fly.io, health check endpoints, and a rollback runbook.",
    descAI:
      "ROLE=devops_agent | GENERATES=[github_actions,dockerfile,docker_compose,deploy_manifests,health_check,rollback_runbook] | TOOLS=[write_yaml,write_dockerfile,write_manifests]",
    permissions: ["Write CI/CD workflows", "Write Dockerfile", "Write deploy manifests", "Write rollback runbook"],
    permissionsAI: ["write_cicd", "write_dockerfile", "write_manifests", "write_runbook"],
    locked: false,
    defaultOn: true,
    color: "#4ade80",
  },
  {
    id: "qa",
    em: "🔍",
    name: "QA / Reviewer",
    nameAI: "agent_qa",
    role: "Reviews PRs, runs tests, flags risk, pauses for human sign-off",
    roleAI: "review_test_flag_hitl",
    desc: "Reviews every PR with fresh reasoning, runs the test suite, flags RLS and billing risk, and pauses for human sign-off on auth and data paths.",
    descAI:
      "ROLE=qa_reviewer | ACTIONS=[review_prs,run_tests,flag_rls_risk,flag_billing_risk] | GATE=hitl_on_auth_billing | TOOLS=[run_tests,read_state,hitl_gate]",
    permissions: ["Run tests", "Read state", "Raise HITL gate"],
    permissionsAI: ["run_tests", "read_state", "hitl_gate"],
    locked: false,
    defaultOn: true,
    color: "#ffb454",
  },
  {
    id: "security",
    em: "🛡️",
    name: "Security & Vulns",
    nameAI: "agent_security",
    role: "Audits deps, scans CVEs, pins versions, gates distribution",
    roleAI: "audit_scan_pin_gate",
    desc: "Always on. Audits the dependency tree for CVEs, typosquats and supply-chain hooks, pins and verifies signatures, quarantines anything risky, and signs off the distribution before it ships. Brackets the build: pre-flight scan and final gate.",
    descAI:
      "ROLE=security_agent | ALWAYS_ON=true | BRACKETS_BUILD=true | ACTIONS=[audit_deps,scan_cves,detect_typosquats,pin_versions,verify_sigs,quarantine,gate_distribution] | TOOLS=[audit,scan,verify,quarantine,gate]",
    permissions: ["Audit deps", "Scan CVEs", "Verify signatures", "Quarantine", "Gate distribution"],
    permissionsAI: ["audit_deps", "scan_cves", "verify_sigs", "quarantine", "gate_distribution"],
    locked: true,
    defaultOn: true,
    color: "#ff9999",
  },
];

// ── Build stages ──────────────────────────────────────────────────────────────
export const BUILD_STAGES = [
  { id: "planning", label: "Plan", labelAI: "STAGE=planning", agent: "architect" },
  { id: "scaffolding", label: "Scaffold", labelAI: "STAGE=scaffolding", agent: "architect" },
  { id: "securing", label: "Secure", labelAI: "STAGE=securing_preflight", agent: "security" },
  { id: "backend", label: "Backend", labelAI: "STAGE=backend", agent: "backend" },
  { id: "frontend", label: "Frontend", labelAI: "STAGE=frontend", agent: "frontend" },
  { id: "devops", label: "DevOps", labelAI: "STAGE=devops", agent: "devops" },
  { id: "verifying", label: "Verify", labelAI: "STAGE=verifying", agent: "qa" },
  { id: "human-gate", label: "Human Gate", labelAI: "STAGE=hitl_gate", agent: "qa" },
  { id: "finalizing", label: "Done", labelAI: "STAGE=finalizing", agent: "security" },
] as const;

// ── Wizard state type ─────────────────────────────────────────────────────────
export type WizardMode = "fresh" | "frame" | "existing";
export type StubDepth = 0 | 1 | 2; // bare | commented | example-filled

export interface RepositoryScanLayer {
  layer: string;
  detected: string;
  confidence: number;
  evidencePaths: string[];
  status: "keep" | "gap";
}

export interface RepositoryScanResult {
  repoUrl: string;
  fullName: string;
  defaultBranch: string;
  private: boolean;
  scannedAt: string;
  filesScanned: number;
  truncated: boolean;
  packageManagers: string[];
  languages: string[];
  scripts: string[];
  layers: RepositoryScanLayer[];
  missingCapabilities: string[];
  topLevelPaths: string[];
  evidence: Record<string, string>;
  productDNA?: {
    productPurpose: string;
    primaryUsers: string[];
    personality: { voice: string; visualLanguage: string; interactionFeel: string; copyExamples: string[] };
    coreFunctions: Array<{ name: string; description: string; evidencePaths: string[]; confidence: number }>;
    userJourneys: Array<{ name: string; steps: string[]; states: string[]; evidencePaths: string[]; confidence: number }>;
    domainRules: Array<{ rule: string; evidencePaths: string[]; confidence: number }>;
    aiBehavior: { usesAI: boolean; providers: string[]; models: string[]; systemInstructionEvidence: string[]; streaming: boolean; tools: string[]; grounding: string[]; memory: string[]; safetyControls: string[]; outputContracts: string[]; evidencePaths: string[]; confidence: number };
    architecture: { summary: string; entryPoints: Array<{ path: string; role: string }>; boundaries: Array<{ from: string; to: string; contract: string }>; dataFlow: string[]; runtimeDependencies: string[]; deploymentShape: string; confidence: number };
    preservationContract: { mustKeep: string[]; safeToChange: string[]; ambiguous: string[]; questionsForHuman: string[] };
    confidence: number;
  };
}

export interface WizardConfig {
  mode: WizardMode;
  projectName: string;
  defaultLocales: string[];
  stack: Partial<Record<StackLayer, string>>;
  features: Set<string>;
  packages: Set<string>;
  mcpServers: Set<string>;
  scanPolicy: 0 | 1 | 2; // permissive | balanced | strict
  agents: Record<string, boolean>;
  stubDepth: StubDepth;
  claimedLayers: Set<StackLayer>;
  existingRepoUrl: string;
  /** Deterministic evidence collected from the existing repository scanner. */
  repositoryScan?: RepositoryScanResult;
  /** Per-agent peer review toggles — key = agent id, value = enabled */
  peerReview: Record<string, boolean>;
  /** Compatibility constraints for version-flex autonomy */
  compatibility: CompatibilityConstraints;
}

export interface CompatibilityConstraints {
  /** Minimum Node.js version (e.g. "18", "20") */
  nodeVersion: string;
  /** Minimum browser support (e.g. "Chrome 90", "Safari 15") */
  browserTarget: string;
  /** Minimum iOS version (e.g. "15") */
  iosVersion: string;
  /** Minimum Android API level (e.g. "29") */
  androidVersion: string;
  /** Legacy mode — prefer LTS/stable over latest for all packages */
  legacyMode: boolean;
  /** Custom constraints as free text */
  customConstraints: string;
}

export function defaultWizardConfig(): WizardConfig {
  const agentDefaults: Record<string, boolean> = {};
  AGENTS.forEach((a) => {
    agentDefaults[a.id] = a.defaultOn;
  });

  // Default stack — recommended options
  const defaultStack: Partial<Record<StackLayer, string>> = {};
  (Object.keys(STACK) as StackLayer[]).forEach((layer) => {
    const rec = STACK[layer].options.find((o) => o.recommended);
    if (rec) defaultStack[layer] = rec.id;
  });

  return {
    mode: "fresh",
    projectName: "my-app",
    defaultLocales: ["en"],
    stack: defaultStack,
    features: new Set([
      "i18n",
      "dual-dashboard",
      "key-vault",
      "llm-gateway",
      "claude-md",
      "agents-md",
      "mcp-json",
      "email-pw",
      "dark-mode",
      "component-lib",
      "unit-tests",
    ]),
    packages: new Set(["zod", "drizzle-orm", "lucide-react"]),
    mcpServers: new Set(["mcp-github", "mcp-filesystem"]),
    scanPolicy: 1,
    agents: agentDefaults,
    stubDepth: 1,
    claimedLayers: new Set(),
    existingRepoUrl: "",
    repositoryScan: undefined,
    peerReview: Object.fromEntries(AGENTS.map((a) => [a.id, true])),
    compatibility: {
      nodeVersion: "",
      browserTarget: "",
      iosVersion: "",
      androidVersion: "",
      legacyMode: false,
      customConstraints: "",
    },
  };
}

// ── Cost estimator ────────────────────────────────────────────────────────────
export function estimateMonthlyCost(config: WizardConfig): {
  total: number;
  breakdown: { label: string; cost: number }[];
} {
  const breakdown: { label: string; cost: number }[] = [];

  (Object.keys(STACK) as StackLayer[]).forEach((layer) => {
    const selectedId = config.stack[layer];
    if (!selectedId) return;
    const opt = STACK[layer].options.find((o) => o.id === selectedId);
    if (opt && opt.priceCents > 0) {
      breakdown.push({ label: `${STACK[layer].label}: ${opt.name}`, cost: opt.priceCents });
    }
  });

  const total = breakdown.reduce((s, b) => s + b.cost, 0);
  return { total, breakdown };
}
