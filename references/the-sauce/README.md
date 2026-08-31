# The Sauce — In-App Templates

**"I create a repo with one of my HTML prototype designs. Paste the GitHub URL and our agents wire up the whole damn thing — looks and functions exactly as I dreamed."**

That's the Sandwich pitch. The Sauce is what makes it complete.

## What The Sauce is

Ready-made UI template sections that agents wire up (routes, components, stub functions) so they exist and work structurally in the built repo. The builder uses them however they want. No custom coding required for the boilerplate parts — auth flows, admin panels, settings pages, legal pages, all the "door handle" stuff no one thinks about until it's missing.

## Why it matters

Every app needs:
- A login screen
- A profile/settings page
- An admin area
- Error pages
- Legal pages
- Notification preferences

Nobody prototypes these. They're invisible until they're not there. The Sauce adds them automatically, wired up and working, so the builder can focus on what makes their app unique.

## The name

Every sandwich needs a sauce. This is ours.

## Files

- `spec.md` — full spec for all 14 templates (v1)
- `prototype.html` — fully interactive HTML prototype showing all templates

## Templates (14 total)

Build order: 7 → 5 → 1 → 2/3/4 → 6 → 8 → 9 → 10 → 11 → 12 → 13 → 14

| # | Name | Notes |
|---|---|---|
| 1 | User Profile Panel | Binds to auth adapter |
| 2 | Admin Panel shell | Contains tabs 3+4 |
| 3 | Admin — API/Connectors | Tab inside Admin |
| 4 | Admin — LLM/BYOK | Tab inside Admin |
| 5 | Login Screen | Auth-provider agnostic |
| 6 | Onboarding Flow | Content-driven |
| 7 | Design System | **Always included** — freeform key:value brand input, drives all other templates |
| 8 | SEO & Growth | Module-based, toggle per sub-module |
| 9 | Security & Sessions | Binds to auth adapter |
| 10 | Notifications & Comms | Per-event prefs + email templates |
| 11 | Legal & Compliance | Cross-refs active connectors |
| 12 | Workspace & Team | Multi-tenant layer above Admin |
| 13 | Developer (API & Webhooks) | Gated: only if app has public API |
| 14 | Error & Empty States | Most skipped, highest value/effort ratio |

## Dependency groups

| If you pick... | Auto-includes... |
|---|---|
| Anything | Design System (7) — always |
| Profile (1) | Login (5) |
| Admin shell (2) | API/Connectors tab (3) |
| LLM/BYOK (4) | Admin (2) + Connectors (3) |
| Security (9) | Profile (1) + Login (5) |
| Legal (11) | Connectors (3) — for cookie consent cross-ref |
| Developer (13) | Gated by "does this app have a public API?" in wizard |

## Wizard placement

New step **"The Sauce"** added between Features and Packages:

```
Step 0: Mode
Step 1: Stack  
Step 2: Features
Step 2.5: The Sauce  ← HERE
Step 3: Packages
Step 4: Crew
Step 5: Review
Step 6: Build
Step 7: Done
```

## UI structure in wizard

```
┌─────────────────────────────────────────────┐
│  🥫 Full Bundle — The Complete Sauce        │
│  All 14 templates, wired together,          │  ← recommended, pre-selected
│  dependencies auto-resolved, build order    │
│  handled. Most apps need all of these.      │
└─────────────────────────────────────────────┘

              — or choose individually —

[ 🎨 Design System ] [ 👤 Profile ] [ 🔐 Login ] [ 🛡️ Admin ]
[ 🚀 Onboarding ] [ 📈 SEO & Growth ] [ 🔒 Security ] ...

Each tile shows:
- What it does (one line)
- What it auto-includes (dependency chips)
- Stub / Fully wired toggle
```

## Works across all three modes

- **Fresh** — added as new files
- **Frame It** — added as stubs
- **Existing App** — agents check what's already there first, only add what's missing (preservation-first)

## Future extension

Once The Sauce is wired and working, extend agents to match the brand schema to the builder's app — reading the builder's design choices (colours, fonts, spacing from the Design System template's freeform input) and applying them automatically across all generated templates.
