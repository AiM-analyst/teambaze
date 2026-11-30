# Club Admin Demonstration — Stakeholder Pack

Demo of the Club Admin workspace. All data on screen is illustrative Figma
sample content — no backend, auth, or live integrations. Every dashboard page
carries a "Demonstration workspace" banner saying so.

## 1. QA results

### Repair pass (this update)

- Shell commands remain **blocked in this session** (a third attempt —
  typecheck after the Table-boundary fix — was denied by the auto-mode
  classifier). Not bypassed; **manual QA required** (commands below).
- `Table` (`packages/ui/src/Table.tsx`) is now a **Server Component** (the
  `"use client"` line was removed, with a NOTE comment explaining why).
  Table renders static markup only — no state, effects, or event handlers —
  so losing client status changes nothing visually. All five table pages
  (members, fixtures, seasons, payments, reports) pass their `columns`
  (`render` closures, including `<Badge>` cells) and `getRowId` within that
  server render, which is allowed: Server Components may freely call
  functions and render Client children like `<Badge>` as long as they do not
  pass functions *as props to Client Components*.
- Why the earlier report's diagnosis was incomplete: every interactive
  primitive (`Badge`, `Card`, `Chip`, `SearchInput`, `Select`, `Alert`,
  `StatCard`, `Tabs`, `Modal`, `Drawer`, `ProgressBar`, `DropdownMenu`,
  `Sidebar`, `Topbar`, `AppShell`) is still `"use client"` — and correctly
  so, since they need interactivity or are rendered inside interactive trees.
  Client children of a Server Component are fine; only function-valued
  props *into* Client Components break serialization. The table pages never
  pass callbacks to those interactive components — the demo search/filters
  are intentionally static — so they are the only pages affected by the fix.
- `settings/page.tsx` keeps passing a `tabs` array with JSX `panel` nodes to
  `<Tabs>` (a Client Component). JSX element props are serializable (they are
  data, not closures), and this matches the pattern already in use elsewhere,
  but if the build flags it, the fallback is the same recipe: keep the page a
  Server Component and restructure `Tabs` to accept serializable descriptors.
- Also verified by inspection: no `onClick`/`onSelect`/handler props are
  passed from any dashboard page into any Client Component; the only
  function-valued props in the tree are `columns`/`getRowId` into the
  now-Server `Table`.
- `Table` imports stay type-safe: generic `Column<T>`/`TableProps<T>` keep
  strict TS inference for each page's row type; `render` still returns
  `React.ReactNode`, so `<Badge tone={r.tone}>` cells typecheck unchanged.
- Screenshots: **not captured** — no shell, no dev server, no headless
  browser in this environment. Capture manually after `npm run dev`.

### Manual QA commands

```bash
cd /Users/mac/Desktop/teambaze
npm run typecheck --workspace=@teambaze/web
npm run build --workspace=@teambaze/web
npm run dev --workspace=@teambaze/web    # then open / , /overview … /ask-ai, /entry-points
```

Screenshot checklist: `/` landing and `/overview` at 1440px + 390px; one pass
through all 10 workspace pages + `/entry-points` at 1440px; mobile drawer open
state at 390px. Compare against Figma Dashboard (1:836) for layout parity.

## 2. Working vs placeholder

**Working (real UI, static content):** responsive AppShell (sidebar ↔ drawer
under 1024px), per-route titles + nav highlight, breadcrumbs, search input
shell, notification bell, profile menu, AI banner slot, KPI cards, tables,
tabs, filters (visual only), dual-entry explainer page, landing page.
**Placeholder (labeled DEMO):** every figure, name, fixture, transaction, and
report row (Figma sample values); all search/filter/export/edit actions;
Ask TeamBaze AI answers; login/registration (no auth system built — by design).

## 3. Remaining technical blockers

1. Shell execution denied in this session → typecheck/build/screenshots manual.
2. No headless browser → screenshots need `npx playwright install chromium` or equivalent.
3. Figma MCP rate-limited → facts from saved extraction; second visual pass later.
4. `next/font` fetches Google Fonts at build time — needs network on build host.

## 4. Stakeholder demonstration sequence (~12 min)

1. **Landing (2 min)** — `/`: hero, features, audiences, footer. "This is what
   the public sees."
2. **Dual entry (2 min)** — `/entry-points`: walk A (central portal) → B (club
   site, same workspace) → C (other roles get their own workspaces). "Same app,
   same login, no duplicate accounts."
3. **Overview (2 min)** — `/overview`: AI banner, 4 KPI cards, fixtures,
   availability, payments, activity. Point out the demo banner: figures are
   Figma samples, not live data.
4. **Walk the workspace (4 min)** — `/members` (search/filters/table),
   `/teams`, `/fixtures` (matchday briefing), `/calendar` (clash alert),
   `/payments` (ledger + outstanding), `/reports`, `/website` (published
   pages), `/settings` (club profile + roles), `/ask-ai` (assistant preview).
5. **Mobile (1 min)** — 390px: hamburger → drawer nav; stacked cards.
6. **Close (1 min)** — recap: one app, two entries, role workspaces in Phase 3;
   stop for review before Phase 1. No auth/DB/payments built, per scope.
