---
name: teambaze-ui
description: >
  Design and build TeamBaze pages with the component, dashboard, and landing
  patterns distilled from shadcn/ui, next-shadcn-dashboard-starter,
  shadcn-admin, and Magic UI — translated onto TeamBaze brand tokens with
  zero new dependencies. Use for any landing, dashboard, auth, or workspace
  page work in this repo.
---

# teambaze-ui

Patterns from four reference repos, adapted to this repo's constraints:
hand-rolled CSS + brand tokens (`apps/web/styles/tokens.css`), no Tailwind,
no Radix, no framer-motion. Approved Figma frames stay authoritative for
layout; this skill governs *how* to build.

Source repos: `shadcn-ui/ui` (copy-paste primitives, cva-style variants),
`Kiranism/next-shadcn-dashboard-starter` (Next.js dashboard IA),
`itsnyein/shadcn-admin` (admin tables/tabs/dialogs/theme),
`magicuidesign/magicui` (landing motion, CSS-only translations here).
`tebrunner/ui-repo` is unrecognised — if the user clarifies what it is,
fold its patterns into the relevant section below.

## 1. Token mapping (never hardcode)

| shadcn / Tailwind concept | TeamBaze equivalent |
|---|---|
| `bg-background` / surface | `var(--tb-surface-card)`, page `var(--tb-surface-page)` |
| `bg-muted` / subtle fill | `var(--tb-surface-dark-2)` on dark, `var(--tb-slate-100)` on light |
| `primary` action | `var(--tb-mint)` bg + `var(--tb-midnight)` text (mint pill) |
| `secondary` / brand accent | `var(--tb-periwinkle-600)` |
| `destructive` | `var(--tb-crimson)` / `var(--tb-danger-bg)` |
| `muted-foreground` | `var(--tb-text-muted)`; on dark `var(--tb-text-on-dark-muted)` |
| `border` | `var(--tb-border-default)`; on dark `var(--tb-border-dark)` |
| radius / shadow / type | `var(--tb-radius-*)`, `var(--tb-shadow-card)`, Space Grotesk headings + Inter body |
| dark section bg | `var(--tb-midnight)` with mint/periwinkle glow blobs |

Fonts load once in `apps/web/app/layout.tsx` (`next/font`). Never add
`<link>` font tags or a Tailwind CDN script — production builds must not
depend on CDN runtime.

## 2. Primitive patterns (from shadcn/ui + shadcn-admin)

Copy-paste into `packages/ui/src/*.{tsx,css}`, one file per component,
styles imported once via `all.css` → layout. Conventions:

- Variants as union props with `tb-<comp>--<variant>` classes
  (cva-style, no library): `Button` `primary|secondary|ghost|destructive|social`,
  sizes `sm|md|lg`; `Badge` tones `mint|periwinkle|slate|danger`.
- `forwardRef` + `displayName` on interactive primitives; `aria-busy` on
  loading buttons, `role="region"` + `<caption>` on tables, labelled dialogs.
- **Server/Client boundary (Next.js, critical):** `Table` stays a Server
  Component — dashboard pages pass `render` closures + `getRowId` which cannot
  cross into Client Components. Only add `"use client"` where state/effects
  demand it (Drawer, Modal, DropdownMenu, Tabs). Never pass JSX panel nodes
  into a Client component from a Server page — map tab ids to content on the
  client side instead.
- Forms: labelled `TextInput`/`Textarea`/`Select` + `SearchInput`; error text
  uses danger tone, never colour alone (include icon/text).
- Feedback: `Alert` (info/success/warning/danger), `EmptyState` for zero rows,
  `Spinner`/`ProgressBar` for async, `StatCard` for KPIs (big tabular value +
  caption + tone).

## 3. Dashboard patterns (from dashboard starters)

- Shell: dark sidebar (`Sidebar` + `nav-config.ts` groups), topbar
  (breadcrumbs, date pill, Ask-AI → `/ask-ai`, bell → `/reports`, profile
  `DropdownMenu`), `Drawer` nav under 1024px. `role` prop selects nav only —
  no permission logic in components (see `docs/SECURITY.md`).
- Overview recipe: 4 `StatCard` KPIs → 2-column split (`tb-split`): left
  fixtures list + availability `ProgressBar`s, right payments `dl.kv` +
  activity feed. Every demo page carries `DemoBanner` + honest placeholder
  labelling; never fake auth/data/persistence.
- Tables: sticky header, numeric right-align (`tb-table__num`), empty-message
  row, caption for screen readers. Links between pages use plain anchors.

## 4. Landing motion patterns (from Magic UI, CSS-only)

No animation libraries. Approved effects, all pure CSS:

- **Glow blobs:** absolutely-positioned radial mint/periwinkle blurs
  (`blur(100px+)`, low opacity) inside `overflow:hidden` dark sections.
- **Pill nav:** floating rounded-full bar, backdrop blur, mint CTA pill with
  halo hover (`var(--tb-shadow-halo)`).
- **Reveal:** `fade-up` keyframes on hero + section cards; honour
  `prefers-reduced-motion` (disable transforms/animations).
- **Shimmer/gradient headline:** mint gradient span on one headline phrase;
  keep body copy at 60–70ch, left-aligned sections, centred closing CTA.
- **Dashboard mockup:** static CSS mock of the workspace (window dots,
  sidebar, KPI row, fixture rows, quick actions) — pure markup, no images.
- **No external images:** never hotlink `googleusercontent`/CDN art;
  gradients + CSS shapes only. No Material Symbols dependency — use text
  glyphs (`→`, `✓`) with `aria-hidden`.

## 5. Page recipes

**Landing (`apps/web/app/page.tsx` + `app/landing.css`):**
pill nav (brand, section links, Sign in → `/sign-in`, CTA → `/entry-points`)
→ dark hero (pill badge, 64px headline with mint accent phrase, sub 18px,
dual CTA: primary → `/entry-points`, ghost → `#matrix`, trust micro-copy)
→ dashboard mockup → operations matrix (6 cards: Org, Team, League*,
Fixtures, Comms, Payments — *marketing copy only, league backend out of
MVP scope) → sport-specific (Football/Basketball/Cricket) → stakeholder
pyramid (4 personas) → dark sideline module (3 cards) → closing CTA banner
(`Enter the Club Admin demo` → `/entry-points`, `Create your club` →
`/sign-up`) → footer (Product/Solutions/Sports/Resources + legal bar).
Copy comes from the approved design extraction — do not truncate or
paraphrase marketing claims.

**Dashboard (`app/(dashboard)/*/page.tsx`):** `DemoBanner` + `AiBanner`
(optional) → KPI row → `tb-split` content → tables/lists with empty states.
All nav hrefs must resolve; audit with `docs/PHASE-1-NAVIGATION-AUDIT.md`.

## 6. Constraints (binding)

- Zero new npm dependencies without explicit user approval (replaces or
  augments the hand-rolled system — a one-way door).
- `club context resolves tenant only, never authorization`; league features
  are marketing copy until Phase 6 — no league backend, routes, or claims.
- After touching pages: `npm run typecheck --workspace=@teambaze/web`,
  then `npm run build --workspace=@teambaze/web`; click-through
  `/` → `/entry-points` → `/overview` → `/sign-in` at 1440px and 390px.
