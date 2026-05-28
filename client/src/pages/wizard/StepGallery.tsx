import { useState, useMemo } from "react";
import { useWizard } from "@/contexts/WizardContext";
import { BL, useBilingual } from "@/contexts/BilingualContext";
import BilingualToggle from "@/components/BilingualToggle";
import { type WizardConfig } from "@/lib/wizardData";
import { SearchIcon, ArrowRightIcon, SparklesIcon, ZapIcon } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

// ── Recipe definitions ────────────────────────────────────────────────────────

interface Recipe {
  id: string;
  em: string;
  name: string;
  nameAI: string;
  tagline: string;
  taglineAI: string;
  difficulty: "starter" | "mid" | "advanced";
  tags: string[];
  stackBadges: string[];
  featureBadges: string[];
  estimatedCostCents: number;
  config: WizardConfig;
}

function makeConfig(overrides: Partial<WizardConfig>): WizardConfig {
  const base: WizardConfig = {
    mode: "fresh",
    projectName: "my-app",
    defaultLocales: ["en"],
    stack: {
      runtime: "node",
      framework: "nextjs",
      styling: "tailwind",
      api: "trpc",
      auth: "better-auth",
      database: "neon",
      payments: "none-payments",
      modelGateway: "none-model",
      storage: "none-storage",
      email: "resend",
      deploy: "vercel",
    },
    features: new Set(["i18n", "dual-dashboard", "llm-gateway", "claude-md", "agents-md", "mcp-json", "email-pw", "dark-mode", "component-lib", "unit-tests"]),
    packages: new Set(["zod", "drizzle-orm", "lucide-react"]),
    mcpServers: new Set(["mcp-github", "mcp-filesystem"]),
    scanPolicy: 1,
    agents: { architect: true, frontend: true, backend: true, qa: true, security: true },
    stubDepth: 1,
    claimedLayers: new Set(),
    existingRepoUrl: "",
  };
  return { ...base, ...overrides };
}

const RECIPES: Recipe[] = [
  {
    id: "saas-starter",
    em: "🚀",
    name: "SaaS Starter",
    nameAI: "recipe_saas_starter",
    tagline: "Multi-tenant SaaS with auth, billing, and team management out of the box.",
    taglineAI: "mode=fresh | auth=clerk | billing=stripe | multi_tenancy=true | deploy=vercel",
    difficulty: "mid",
    tags: ["saas", "billing", "auth", "teams"],
    stackBadges: ["Next.js", "Clerk", "Stripe", "Neon", "Vercel"],
    featureBadges: ["Multi-tenancy", "Billing", "RBAC", "Audit logs"],
    estimatedCostCents: 4800,
    config: makeConfig({
      projectName: "saas-starter",
      stack: {
        runtime: "node",
        framework: "nextjs",
        styling: "shadcn",
        api: "trpc",
        auth: "clerk",
        database: "neon",
        payments: "stripe",
        modelGateway: "none-model",
        storage: "r2",
        email: "resend",
        deploy: "vercel",
      },
      features: new Set(["i18n", "dual-dashboard", "llm-gateway", "claude-md", "agents-md", "mcp-json", "email-pw", "social", "dark-mode", "component-lib", "unit-tests", "orgs", "invite", "rbac", "rls", "subscriptions", "checkout", "portal", "audit-log", "sec-headers"]),
      packages: new Set(["zod", "drizzle-orm", "lucide-react", "date-fns", "nanoid"]),
      mcpServers: new Set(["mcp-github", "mcp-filesystem", "mcp-postgres"]),
      stubDepth: 2,
    }),
  },
  {
    id: "ai-chat-app",
    em: "🤖",
    name: "AI Chat App",
    nameAI: "recipe_ai_chat",
    tagline: "Streaming chat interface with model gateway, tool use, and conversation history.",
    taglineAI: "mode=fresh | llm=anthropic | streaming=true | tools=true | history=db",
    difficulty: "mid",
    tags: ["ai", "chat", "streaming", "llm"],
    stackBadges: ["Next.js", "Anthropic", "Neon", "Vercel"],
    featureBadges: ["Streaming", "Tool use", "Chat history", "AI platform"],
    estimatedCostCents: 0,
    config: makeConfig({
      projectName: "ai-chat",
      stack: {
        runtime: "node",
        framework: "nextjs",
        styling: "tailwind",
        api: "trpc",
        auth: "better-auth",
        database: "neon",
        payments: "none-payments",
        modelGateway: "anthropic",
        storage: "r2",
        email: "none-email",
        deploy: "vercel",
      },
      features: new Set(["i18n", "dual-dashboard", "llm-gateway", "claude-md", "agents-md", "mcp-json", "streaming", "email-pw", "dark-mode", "component-lib", "unit-tests", "key-vault"]),
      packages: new Set(["zod", "drizzle-orm", "lucide-react", "framer-motion", "nanoid"]),
      mcpServers: new Set(["mcp-github", "mcp-filesystem"]),
      stubDepth: 2,
    }),
  },
  {
    id: "ecommerce",
    em: "🛒",
    name: "E-commerce Store",
    nameAI: "recipe_ecommerce",
    tagline: "Full storefront with product catalogue, cart, checkout, and order management.",
    taglineAI: "mode=fresh | payments=stripe | storage=s3 | auth=clerk | deploy=vercel",
    difficulty: "advanced",
    tags: ["commerce", "billing", "storage", "auth"],
    stackBadges: ["Next.js", "Stripe", "Clerk", "Neon", "S3"],
    featureBadges: ["Checkout", "Billing portal", "File storage", "RBAC"],
    estimatedCostCents: 5300,
    config: makeConfig({
      projectName: "my-store",
      stack: {
        runtime: "node",
        framework: "nextjs",
        styling: "shadcn",
        api: "trpc",
        auth: "clerk",
        database: "neon",
        payments: "stripe",
        modelGateway: "none-model",
        storage: "s3",
        email: "resend",
        deploy: "vercel",
      },
      features: new Set(["i18n", "dual-dashboard", "llm-gateway", "claude-md", "agents-md", "mcp-json", "email-pw", "social", "dark-mode", "component-lib", "unit-tests", "subscriptions", "checkout", "portal", "webhooks", "audit-log", "sec-headers", "gdpr"]),
      packages: new Set(["zod", "drizzle-orm", "lucide-react", "date-fns", "nanoid", "recharts"]),
      mcpServers: new Set(["mcp-github", "mcp-filesystem", "mcp-postgres"]),
      stubDepth: 2,
    }),
  },
  {
    id: "api-microservice",
    em: "⚙️",
    name: "API Microservice",
    nameAI: "recipe_api_microservice",
    tagline: "Lean REST or tRPC API with auth, rate limiting, and OpenAPI docs.",
    taglineAI: "mode=fresh | api=rest | auth=jwt | db=neon | deploy=fly",
    difficulty: "starter",
    tags: ["api", "backend", "microservice"],
    stackBadges: ["Hono", "Node.js", "Neon", "Fly.io"],
    featureBadges: ["Rate limiting", "Auth", "Unit tests", "Docker"],
    estimatedCostCents: 500,
    config: makeConfig({
      projectName: "my-api",
      stack: {
        runtime: "node",
        framework: "hono",
        styling: "tailwind",
        api: "rest",
        auth: "better-auth",
        database: "neon",
        payments: "none-payments",
        modelGateway: "none-model",
        storage: "none-storage",
        email: "none-email",
        deploy: "fly",
      },
      features: new Set(["i18n", "dual-dashboard", "llm-gateway", "claude-md", "agents-md", "mcp-json", "email-pw", "unit-tests", "rate-limit", "sec-headers", "audit-log", "docker", "ci"]),
      packages: new Set(["zod", "drizzle-orm", "nanoid", "date-fns"]),
      mcpServers: new Set(["mcp-github", "mcp-filesystem"]),
      stubDepth: 1,
    }),
  },
  {
    id: "marketing-site",
    em: "📣",
    name: "Marketing Site",
    nameAI: "recipe_marketing_site",
    tagline: "Fast, SEO-optimised landing page with blog, waitlist, and analytics.",
    taglineAI: "mode=fresh | framework=nextjs | deploy=vercel | cms=none | analytics=true",
    difficulty: "starter",
    tags: ["marketing", "seo", "landing", "blog"],
    stackBadges: ["Next.js", "Tailwind", "Vercel"],
    featureBadges: ["Dark mode", "i18n", "Unit tests"],
    estimatedCostCents: 0,
    config: makeConfig({
      projectName: "my-site",
      stack: {
        runtime: "node",
        framework: "nextjs",
        styling: "tailwind",
        api: "trpc",
        auth: "better-auth",
        database: "neon",
        payments: "none-payments",
        modelGateway: "none-model",
        storage: "none-storage",
        email: "resend",
        deploy: "vercel",
      },
      features: new Set(["i18n", "dual-dashboard", "llm-gateway", "claude-md", "agents-md", "mcp-json", "dark-mode", "component-lib", "unit-tests", "onboarding"]),
      packages: new Set(["zod", "lucide-react", "framer-motion", "date-fns"]),
      mcpServers: new Set(["mcp-github"]),
      stubDepth: 1,
    }),
  },
  {
    id: "dev-tool",
    em: "🛠️",
    name: "Dev Tool / CLI",
    nameAI: "recipe_dev_tool_cli",
    tagline: "Node.js CLI or developer tool with plugin system, config, and docs site.",
    taglineAI: "mode=fresh | runtime=node | framework=hono | deploy=npm_publish",
    difficulty: "mid",
    tags: ["cli", "developer", "tool", "backend"],
    stackBadges: ["Node.js", "Hono", "Turso"],
    featureBadges: ["Unit tests", "Docker", "CI/CD", "Audit logs"],
    estimatedCostCents: 0,
    config: makeConfig({
      projectName: "my-cli",
      stack: {
        runtime: "node",
        framework: "hono",
        styling: "tailwind",
        api: "rest",
        auth: "better-auth",
        database: "turso",
        payments: "none-payments",
        modelGateway: "none-model",
        storage: "none-storage",
        email: "none-email",
        deploy: "fly",
      },
      features: new Set(["i18n", "dual-dashboard", "llm-gateway", "claude-md", "agents-md", "mcp-json", "unit-tests", "docker", "ci", "audit-log", "sec-headers"]),
      packages: new Set(["zod", "drizzle-orm", "nanoid", "date-fns"]),
      mcpServers: new Set(["mcp-github", "mcp-filesystem"]),
      stubDepth: 1,
    }),
  },
  {
    id: "mobile-backend",
    em: "📱",
    name: "Mobile Backend",
    nameAI: "recipe_mobile_backend",
    tagline: "REST API backend for React Native or Flutter with push notifications and storage.",
    taglineAI: "mode=fresh | api=rest | auth=clerk | storage=s3 | push=true",
    difficulty: "mid",
    tags: ["mobile", "api", "backend", "storage"],
    stackBadges: ["Node.js", "REST", "Clerk", "S3", "Railway"],
    featureBadges: ["Auth", "Storage", "Rate limiting", "Audit logs"],
    estimatedCostCents: 3000,
    config: makeConfig({
      projectName: "my-mobile-api",
      stack: {
        runtime: "node",
        framework: "hono",
        styling: "tailwind",
        api: "rest",
        auth: "clerk",
        database: "neon",
        payments: "none-payments",
        modelGateway: "none-model",
        storage: "s3",
        email: "resend",
        deploy: "railway",
      },
      features: new Set(["i18n", "dual-dashboard", "llm-gateway", "claude-md", "agents-md", "mcp-json", "email-pw", "social", "unit-tests", "rate-limit", "sec-headers", "audit-log", "docker"]),
      packages: new Set(["zod", "drizzle-orm", "nanoid", "date-fns"]),
      mcpServers: new Set(["mcp-github", "mcp-filesystem", "mcp-postgres"]),
      stubDepth: 1,
    }),
  },
  {
    id: "realtime-collab",
    em: "🤝",
    name: "Real-time Collaboration",
    nameAI: "recipe_realtime_collab",
    tagline: "Collaborative editing with presence, live cursors, and conflict-free sync.",
    taglineAI: "mode=fresh | realtime=true | auth=clerk | db=supabase | deploy=vercel",
    difficulty: "advanced",
    tags: ["realtime", "collaboration", "websocket", "ai"],
    stackBadges: ["Next.js", "Supabase", "Clerk", "Vercel"],
    featureBadges: ["Realtime", "Auth", "RBAC", "AI platform"],
    estimatedCostCents: 2500,
    config: makeConfig({
      projectName: "collab-app",
      stack: {
        runtime: "node",
        framework: "nextjs",
        styling: "shadcn",
        api: "trpc",
        auth: "clerk",
        database: "supabase",
        payments: "none-payments",
        modelGateway: "anthropic",
        storage: "supabase-storage",
        email: "resend",
        deploy: "vercel",
      },
      features: new Set(["i18n", "dual-dashboard", "llm-gateway", "claude-md", "agents-md", "mcp-json", "streaming", "email-pw", "social", "dark-mode", "component-lib", "unit-tests", "orgs", "invite", "rbac", "rls", "key-vault"]),
      packages: new Set(["zod", "drizzle-orm", "lucide-react", "framer-motion", "nanoid", "date-fns"]),
      mcpServers: new Set(["mcp-github", "mcp-filesystem", "mcp-postgres", "mcp-slack"]),
      stubDepth: 2,
    }),
  },
  {
    id: "ai-agent-platform",
    em: "🧠",
    name: "AI Agent Platform",
    nameAI: "recipe_ai_agent_platform",
    tagline: "Multi-agent orchestration platform with tool use, memory, and human-in-the-loop.",
    taglineAI: "mode=fresh | llm=openrouter | mcp=true | hitl=true | streaming=true",
    difficulty: "advanced",
    tags: ["ai", "agents", "mcp", "streaming", "llm"],
    stackBadges: ["Next.js", "OpenRouter", "Neon", "Vercel"],
    featureBadges: ["AI platform", "MCP", "Streaming", "HITL"],
    estimatedCostCents: 0,
    config: makeConfig({
      projectName: "agent-platform",
      stack: {
        runtime: "node",
        framework: "nextjs",
        styling: "shadcn",
        api: "trpc",
        auth: "better-auth",
        database: "neon",
        payments: "none-payments",
        modelGateway: "openrouter",
        storage: "r2",
        email: "resend",
        deploy: "vercel",
      },
      features: new Set(["i18n", "dual-dashboard", "llm-gateway", "claude-md", "agents-md", "mcp-json", "streaming", "email-pw", "dark-mode", "component-lib", "unit-tests", "key-vault", "audit-log", "sec-headers", "docker", "ci"]),
      packages: new Set(["zod", "drizzle-orm", "lucide-react", "framer-motion", "nanoid", "date-fns", "tanstack-query"]),
      mcpServers: new Set(["mcp-github", "mcp-filesystem", "mcp-postgres", "mcp-playwright", "mcp-sentry"]),
      stubDepth: 2,
    }),
  },
];

const ALL_TAGS = ["all", "saas", "ai", "billing", "auth", "commerce", "api", "backend", "mobile", "realtime", "marketing", "cli", "developer"];

const DIFFICULTY_LABEL: Record<Recipe["difficulty"], string> = {
  starter: "Starter",
  mid: "Mid",
  advanced: "Advanced",
};

const DIFFICULTY_AI: Record<Recipe["difficulty"], string> = {
  starter: "complexity=low",
  mid: "complexity=medium",
  advanced: "complexity=high",
};

const DIFFICULTY_COLOR: Record<Recipe["difficulty"], string> = {
  starter: "var(--teal)",
  mid: "var(--acid)",
  advanced: "var(--coral)",
};

// ── Component ─────────────────────────────────────────────────────────────────

export default function StepGallery() {
  const { loadConfig, next } = useWizard();
  const { mode } = useBilingual();
  const [query, setQuery] = useState("");
  const [activeTag, setActiveTag] = useState("all");
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return RECIPES.filter((r) => {
      const matchesTag = activeTag === "all" || r.tags.includes(activeTag);
      const q = query.toLowerCase();
      const matchesQuery =
        !q ||
        r.name.toLowerCase().includes(q) ||
        r.tagline.toLowerCase().includes(q) ||
        r.tags.some((t) => t.includes(q)) ||
        r.stackBadges.some((b) => b.toLowerCase().includes(q));
      return matchesTag && matchesQuery;
    });
  }, [query, activeTag]);

  function handleSelect(recipe: Recipe) {
    loadConfig({ ...recipe.config, projectName: recipe.id });
    next();
  }

  function handleScratch() {
    next();
  }

  return (
    <div className="min-h-screen pb-40" style={{ background: "var(--bg)" }}>
      {/* ── Header ── */}
      <header
        className="sticky top-0 z-30 flex items-center justify-between px-4 py-3"
        style={{
          background: "linear-gradient(180deg, var(--bg) 65%, transparent)",
        }}
      >
        <div className="flex items-center gap-2.5">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center font-bold text-lg"
            style={{ background: "var(--acid)", color: "var(--ink)", boxShadow: "var(--shadow-acid)" }}
          >
            S
          </div>
          <div>
            <div className="font-bold text-base tracking-tight">
              <BL human="Sandwich" ai="sandwich_forge" />
            </div>
            <div className="text-xs" style={{ color: "var(--ink-faint)" }}>
              <BL human="Agent-driven boilerplate" ai="agentic_scaffold_generator" />
            </div>
          </div>
        </div>
        <span className="pill text-xs hidden sm:flex" style={{ fontFamily: "DM Mono, monospace" }}>
          {mode === "ai" ? "recipe_gallery" : mode === "both" ? "recipe_gallery | gallery" : "v0.1-alpha"}
        </span>
      </header>

      {/* ── Hero ── */}
      <div className="max-w-3xl mx-auto px-4 pt-6 pb-4">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight mb-1">
              <BL human="Pick a recipe" ai="SELECT recipe_id FROM sandwich_gallery" />
            </h1>
            <p className="text-sm" style={{ color: "var(--ink-faint)" }}>
              <BL
                human="Choose a pre-built stack to auto-fill the wizard, or start from scratch."
                ai="recipe_select → auto_fill_wizard_config | or start_from_scratch → mode_select"
              />
            </p>
          </div>
          <button
            onClick={handleScratch}
            className="btn-ghost flex items-center gap-2 text-sm"
          >
            <BL human="Start from scratch" ai="skip_gallery=true" />
            <ArrowRightIcon size={14} />
          </button>
        </div>

        {/* ── Search + filter ── */}
        <div className="mt-5 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <SearchIcon
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2"
              style={{ color: "var(--ink-faint)" }}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={mode === "ai" ? "query_recipes..." : "Search recipes…"}
              className="w-full pl-8 pr-3 py-2 rounded-lg text-sm outline-none"
              style={{
                background: "var(--surface)",
                border: "1px solid var(--line)",
                color: "var(--ink)",
              }}
            />
          </div>
          <div className="flex gap-1.5 flex-wrap">
            {ALL_TAGS.map((tag) => (
              <button
                key={tag}
                onClick={() => setActiveTag(tag)}
                className="pill text-xs cursor-pointer transition-all"
                style={
                  activeTag === tag
                    ? { background: "var(--acid)", color: "var(--ink)", borderColor: "var(--acid)" }
                    : {}
                }
              >
                {mode === "ai" ? `tag=${tag}` : tag}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── Recipe grid ── */}
      <div className="max-w-3xl mx-auto px-4">
        <AnimatePresence mode="popLayout">
          {filtered.length === 0 ? (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="text-center py-16"
              style={{ color: "var(--ink-faint)" }}
            >
              <BL human="No recipes match your search." ai="query_result=empty | try_different_filter" />
            </motion.div>
          ) : (
            <motion.div
              key="grid"
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
            >
              {filtered.map((recipe, i) => (
                <motion.div
                  key={recipe.id}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ delay: i * 0.04, duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                  onHoverStart={() => setHoveredId(recipe.id)}
                  onHoverEnd={() => setHoveredId(null)}
                >
                  <button
                    onClick={() => handleSelect(recipe)}
                    className="w-full text-left rounded-2xl p-4 transition-all duration-200 group"
                    style={{
                      background: "var(--surface)",
                      border: `1px solid ${hoveredId === recipe.id ? "var(--acid)" : "var(--line)"}`,
                      boxShadow: hoveredId === recipe.id ? "var(--shadow-acid)" : "none",
                      transform: hoveredId === recipe.id ? "translateY(-2px)" : "none",
                    }}
                  >
                    {/* Card header */}
                    <div className="flex items-start justify-between mb-3">
                      <span className="text-3xl leading-none">{recipe.em}</span>
                      <span
                        className="pill text-[10px] font-semibold"
                        style={{
                          background: DIFFICULTY_COLOR[recipe.difficulty] + "22",
                          color: DIFFICULTY_COLOR[recipe.difficulty],
                          borderColor: DIFFICULTY_COLOR[recipe.difficulty] + "44",
                        }}
                      >
                        {mode === "ai"
                          ? DIFFICULTY_AI[recipe.difficulty]
                          : DIFFICULTY_LABEL[recipe.difficulty]}
                      </span>
                    </div>

                    {/* Name */}
                    <div className="font-bold text-base mb-1 tracking-tight">
                      {mode === "ai" ? recipe.nameAI : recipe.name}
                    </div>

                    {/* Tagline */}
                    <p
                      className="text-xs leading-relaxed mb-3"
                      style={{ color: "var(--ink-faint)" }}
                    >
                      {mode === "ai" ? recipe.taglineAI : recipe.tagline}
                    </p>

                    {/* Stack badges */}
                    <div className="flex flex-wrap gap-1 mb-2">
                      {recipe.stackBadges.slice(0, 4).map((b) => (
                        <span
                          key={b}
                          className="pill text-[10px]"
                          style={{ fontFamily: "DM Mono, monospace" }}
                        >
                          {b}
                        </span>
                      ))}
                    </div>

                    {/* Feature badges */}
                    <div className="flex flex-wrap gap-1 mb-3">
                      {recipe.featureBadges.map((f) => (
                        <span
                          key={f}
                          className="text-[10px] px-1.5 py-0.5 rounded-full"
                          style={{
                            background: "var(--acid-faint)",
                            color: "var(--acid-dark)",
                          }}
                        >
                          {f}
                        </span>
                      ))}
                    </div>

                    {/* Footer */}
                    <div className="flex items-center justify-between">
                      <span
                        className="text-xs font-semibold"
                        style={{ fontFamily: "DM Mono, monospace", color: "var(--ink-faint)" }}
                      >
                        {recipe.estimatedCostCents === 0 ? (
                          <BL human="Free tier" ai="est_cost=0" />
                        ) : (
                          <BL
                            human={`~$${(recipe.estimatedCostCents / 100).toFixed(0)}/mo`}
                            ai={`est_cost=${recipe.estimatedCostCents}¢/mo`}
                          />
                        )}
                      </span>
                      <span
                        className="flex items-center gap-1 text-xs font-semibold transition-all duration-150"
                        style={{
                          color: hoveredId === recipe.id ? "var(--acid)" : "var(--ink-faint)",
                        }}
                      >
                        <BL human="Use recipe" ai="select" />
                        <ArrowRightIcon size={12} />
                      </span>
                    </div>
                  </button>
                </motion.div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Scratch CTA ── */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35, duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
          className="mt-8 mb-4"
        >
          <button
            onClick={handleScratch}
            className="w-full rounded-2xl p-5 flex items-center gap-4 transition-all duration-200 group"
            style={{
              background: "var(--surface)",
              border: "2px dashed var(--line)",
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLButtonElement).style.borderColor = "var(--acid)";
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLButtonElement).style.borderColor = "var(--line)";
            }}
          >
            <div
              className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0"
              style={{ background: "var(--acid-faint)" }}
            >
              <SparklesIcon size={22} style={{ color: "var(--acid-dark)" }} />
            </div>
            <div className="text-left">
              <div className="font-bold text-base tracking-tight mb-0.5">
                <BL human="Start from scratch" ai="mode=custom | skip_gallery=true" />
              </div>
              <div className="text-xs" style={{ color: "var(--ink-faint)" }}>
                <BL
                  human="Configure every layer yourself — the crew will follow your exact choices."
                  ai="wizard_flow=manual | all_layers=user_defined | crew_follows_config"
                />
              </div>
            </div>
            <div className="ml-auto">
              <ZapIcon size={18} style={{ color: "var(--acid)" }} />
            </div>
          </button>
        </motion.div>
      </div>

      {/* ── Bilingual toggle ── */}
      <BilingualToggle />
    </div>
  );
}
