# Sandwich — Utility Templates Spec (v1)

**Concept:** "Door handle" templates — invisible until missing. Optional at build time, chosen in the wizard, then wired to live functions at runtime. Visual output is inherited from (a) the user's design.md if supplied, else (b) whatever Sandwich stack choices were picked (styling layer, component lib, etc.) — never hardcoded Sandwich branding in the shipped app.

**Shared rule for all templates:** every template ships as *structure + typed stubs* first (Frame It philosophy already in Sandwich), with a "fully wired" toggle if the user wants working auth/API calls immediately rather than stubs.

---

## 1. User Profile Panel
**Fields:** avatar (upload + crop), username, email, password (change w/ current-password confirm), reset-password flow (email link), delete/deactivate account.
**Best practice hooks:** optimistic UI on save, inline validation (email format, password strength meter), avatar fallback (initials), session invalidation on password change, "unsaved changes" guard.
**Wiring:** binds to whichever Auth tile was picked (Clerk/Supabase Auth/PIN/etc.) — panel is Auth-provider-agnostic; adapter layer maps generic `updateProfile()/changePassword()/resetPassword()` calls to the provider's SDK.

## 2. Admin Panel (shell)
**Standard sections:** Users (list/search/roles/suspend), Activity/Audit log, Settings, Billing (if commerce tiles active), Feature flags, Danger zone (data export/delete).
**Best practice hooks:** role-gated routes (admin/owner/viewer), audit-logged mutations, paginated tables, CSV export.
**Wiring:** shell is a tabbed layout; tabs 3 and 4 below plug into it as additional tabs.

## 3. Admin Tab — API / MCP / System Connectors
**Contents:** list of connected external services (REST APIs, MCP servers, webhooks), per-connector: status, last sync, scopes/permissions, reauth button, test-connection action.
**Best practice hooks:** secrets never rendered in plaintext after save (masked, "rotate" not "reveal"), connection health check on load, rate-limit/error surfacing per connector.
**Wiring:** generic `ConnectorAdapter` interface — new connector types register into this tab without UI changes.

**Sub-group — Social connectors:** split into two groups since scopes differ:
  - *Sign-in providers* (Google, Apple, X, etc.) — OAuth, minimal scope, feeds the Login Screen (template 5).
  - *Sharing/publishing providers* (X, Instagram, LinkedIn, etc.) — broader scopes for posting/sharing, kept separate so a builder can enable sign-in without granting posting rights or vice versa.

**Sub-group — Website / landing-page connector:** links the app to an existing marketing site/domain — DNS pointer, embed widget snippet, "powered by" badge injection, or CMS content pull. Reuses the same scan-and-detect pattern as Sandwich's repo scanner (and Theme Genie's site-ingestion) — point it at a URL, it detects what's there (CMS, hosting, DNS) and reports gaps, rather than a bespoke connector built from scratch.

## 4. Admin Tab — LLM / AI Connectors (BYOK)
**Contents:** provider list (Anthropic, OpenAI, Google, Groq, local/Ollama, OpenRouter as aggregator, + "add custom endpoint"), BYOK key entry per provider (masked/stored via secrets manager, not env-committed), default-model picker per use-case (chat/embedding/vision), plus attached skills/plugins/tools list (what this LLM is allowed to call).
**Best practice hooks:** key validation ping on save, cost/usage display if provider supports it, per-provider fallback ordering, kill switch per provider.
**Wiring:** shares the `ConnectorAdapter` pattern from tab 3, specialized with a `ModelCapabilities` shape (context window, vision, tool-use support) so the rest of the app can query capability rather than hardcode provider names.

## 5. Login Screen
**Contents:** email/password + provider's social/SSO options if configured, PIN-auth variant, "forgot password," optional marketing-image/illustration slot (user-swappable), legal links footer.
**Best practice hooks:** rate-limited attempts, clear error states (don't leak "email not found" vs "wrong password" distinctly — generic "invalid credentials"), remember-me, redirect-after-login preserved.
**Wiring:** image slot pulls from design.md's imagery treatment if present, else a neutral placeholder pattern (not stock photo default).

## 6. Onboarding Flow
**Contents:** step sequence builder — each step: image/screenshot slot, short text, optional embedded how-to video (link or upload), skip/progress indicator, "don't show again."
**Best practice hooks:** progress persisted (resume where left off), skippable but re-accessible from help menu later, mobile-safe media sizing.
**Wiring:** steps stored as ordered config array — builder edits content, not code; renders through whatever styling tile was picked.

## 7. Design System Template
**Contents:** colour palette (primary/secondary/semantic — success/warn/error), typography scale, spacing scale, radius/shadow tokens, and a **design.md ingestion field** — paste/upload a design.md and it maps directly onto these tokens, overriding Sandwich defaults globally.
**Best practice hooks:** live preview of tokens against the 6 templates above before committing, contrast-check warnings on colour pairs (accessibility), fallback to Sandwich's default token set if design.md is partial.
**Wiring:** this is the root theme provider — everything above (1–6) consumes tokens from here, nothing else.

## 8. SEO & Growth
**Concept:** module-based, not one-size-fits-all — the builder toggles on only the sub-modules a given app needs (a B2B SaaS might skip Local/GEO entirely; a multi-location business needs it front and centre).

**Sub-modules:**
- **Global SEO** — per-page meta title/description templates (with variable interpolation), sitemap.xml status + regenerate, robots.txt editor, canonical URL rules, Open Graph/Twitter card defaults.
- **Local / GEO** — business location list (multi-location support), Google Business Profile connector, NAP consistency checker (name/address/phone across listings), local schema markup.
- **AEO (Answer Engine Optimization)** — structured data / FAQ schema toggles, `llms.txt` generator, "AI answer readiness" checklist (is content extractable, is it quotable, does it answer the query directly).
- **Keywords** — tracked keyword list with rank position, search volume, difficulty, and which page targets each term.
- **Backlinks** — inbound link monitor (source, anchor text, follow/nofollow, date first seen), outreach tracker (contacted/pending/secured).
- **Affiliate links** — link cloaking/redirect table, per-link click count, network/program tag, disclosure-statement toggle (FTC-style compliance reminder).

**Connectors (this module leans on the same `ConnectorAdapter` pattern from Tab 3):** Google Search Console, Google Analytics, Google Business Profile, Bing Webmaster Tools, a generic rank-tracking/backlink API slot (Ahrefs/SEMrush-style), and affiliate network connectors (Amazon Associates, Impact, ShareASale, etc.).

**Best practice hooks:** module toggles persist per-project (not global to the builder's whole account), connector-sourced data (rank, backlinks, traffic) is always read-only display — never hand-edited, since it should reflect the real external source of truth; affiliate disclosure toggle should be genuinely required-by-default, not opt-in, to keep builders compliant without thinking about it.

**Wiring:** same theming inheritance as templates 1–6 — tables/toggles pull from the design-system tokens (7), and connector cards reuse Tab 3/4's `ConnectorAdapter` shape so no new connector plumbing is needed, just new provider entries.

---

## 9. Security & Sessions
**Contents:** 2FA setup (QR code + manual entry code + recovery codes on enable), active sessions/devices list (device, location, last active, "this device" tag), remote logout (single session or "log out everywhere").
**Best practice hooks:** recovery codes shown once, force re-auth before enabling/disabling 2FA, session list updates immediately on revoke, suspicious-login flag if location jumps unrealistically.
**Wiring:** binds to the same Auth adapter as Profile (template 1) — 2FA state and session list are provider-native where the chosen Auth tile supports it (e.g. Clerk/Supabase both expose this), otherwise Sandwich ships a fallback TOTP implementation.

## 10. Notifications & Comms
**Contents:** *Notification preferences* (per event type: in-app / email / push, on a per-user basis) and *Transactional email templates* (welcome, password-reset, invoice, invite — each with a live preview, not just raw HTML editing).
**Best practice hooks:** sensible per-category defaults (security emails can't be fully disabled, only channel-switched), template preview renders with real design-system tokens so it doesn't look like a generic default email, unsubscribe/preference-centre link auto-injected into every marketing-category template.
**Wiring:** template previews consume the design-system tokens (7) for colour/type so transactional emails match the app, not a generic ESP default.

## 11. Legal & Compliance
**Contents:** ToS / Privacy Policy / Cookie Policy pages (editable, versioned), cookie-consent banner config (categories: necessary/analytics/marketing, region-aware if geo-detection is on), data export request flow ("download my data" — different from account deletion in template 1) and its fulfilment status tracker.
**Best practice hooks:** banner only shows analytics/marketing toggles if those connectors are actually active elsewhere in the app (no cookie categories for services that aren't wired in), export requests are queued/logged, not instant-generated, since real data pulls take time.
**Wiring:** cookie categories cross-reference which connectors (Tab 3/4, SEO connectors) are actually enabled, so the banner never asks consent for a category with nothing behind it.

## 12. Workspace & Team
**Contents:** workspace/org switcher (for builders whose app is multi-tenant), create-new-workspace flow, per-workspace role scoping (distinct from the global Users table in Admin, which is per-workspace membership).
**Best practice hooks:** last-active workspace remembered per user, clear visual separation between "your personal account" and "a workspace you belong to," leaving-workspace vs deleting-workspace kept as distinct, confirmed actions.
**Wiring:** this is the layer *above* Admin (template 2) — Admin's Users/Connectors/LLM/SEO settings all become scoped to whichever workspace is currently active here.

## 13. Developer (API & Webhooks)
**Contents:** API key management (create/name/scope/revoke, last-used timestamp, never show full key again after creation), outbound webhook config (URL, event subscriptions, secret for signature verification, delivery log with retry status).
**Best practice hooks:** keys shown in full exactly once at creation, webhook secrets rotatable without deleting the endpoint, failed deliveries retried with backoff and surfaced in the log rather than failing silently.
**Wiring:** only relevant if the built app exposes its own API — the wizard should gate this template behind "does this app have a public API?" rather than showing it by default.

## 14. Error & Empty States (+ Help widget)
**Contents:** styled 404 and 500 pages, empty-state patterns for lists/tables with nothing in them yet (illustration/message/primary action), a docked help/support widget (FAQ search + contact/live-chat hook).
**Best practice hooks:** 404/500 pages never look like a dead end — always a way back (home link, search, or "report this"), empty states always pair a message with an action (not just "no data"), help widget stays out of the way until invoked (small docked bubble, not a modal that steals focus).
**Wiring:** all three consume design-system tokens (7) same as everything else — this is the template most likely to get skipped, so it's worth flagging to builders as high-value/low-effort during the wizard.

---
7 (design system) should land first since 1–6 all consume it. Then 5 (login) and 1 (profile) as the auth-adjacent pair, then 2/3/4 (admin shell + its two tabs) together since 3/4 are just tabs inside 2, then 6 (onboarding) last since it's the most content-driven and least structural.
