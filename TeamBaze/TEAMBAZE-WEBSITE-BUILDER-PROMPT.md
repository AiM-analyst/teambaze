# TeamBaze — Club Website Builder (Puck) — Implementation Prompt

> Paste-ready prompt for building the visual website builder feature.
> Written against the real TeamBaze repo so nothing is invented or duplicated.

---

## Context you must respect (do not re-derive, do not contradict)

You are working in the TeamBaze monorepo:

- `apps/web` — Next.js App Router, React 19, server actions, TypeScript strict
- `packages/database` — Drizzle ORM (postgres-js), migrations in `packages/database/src/migrations/`, tests via Vitest against an isolated `teambaze_test` DB
- Auth: cookie-based sessions, server-side session resolution (`apps/web/lib/auth.ts`), club scoping via `requireClubAccess` / `withClubAccess`
- UI: **hand-rolled CSS with TeamBaze design tokens only — no Tailwind, no Radix, no framer-motion, no new npm dependencies without explicit approval**
- Permissions: deny-wins, enforced server-side on every request/mutation; audit-log sensitive writes
- There are existing website-related schema tables in the database package (check `packages/database/src/schema/` for anything website/page-related before designing new tables — inspect `club_websites`, `website_pages`, `website_navigation`, `website_publications`, `website_page_versions`, `website_domains`, `website_themes`, `website_navigation` first)

**Hard rules:**

1. Never touch the live demo database; automated tests run only against `teambaze_test`.
2. Every route and server action enforces club scoping + permission checks server-side. The cookie is a preference, never authorization.
3. All internal navigation hrefs must resolve. No inert buttons in operational areas.
4. No fake metrics or demo content in operational screens. The seed template may be clearly-labelled starter content.
5. Zero new npm dependencies unless explicitly approved in this conversation. `@puckeditor/core` requires explicit approval before install — check `apps/web/package.json` first; if Puck is already present, use it.
6. Loading / empty / error / success states on every screen.
7. Definition of Done: real persistence, validation, permissions, tenant isolation, audit for sensitive writes, isolated-DB tests, typecheck, production build, and browser verification.

## Task

Build a visual website builder inside TeamBaze for club public sites, using Puck (`@puckeditor/core`) **if and only if** it is approved or already installed. If not approved, first present the dependency request and the plan below, then implement.

### 1. Inspect before building

- `apps/web/package.json`, `apps/web/next.config.*`, styling setup, existing auth/session helpers, existing route groups.
- Existing website schema tables and any current website routes/pages in `apps/web`.
- Report findings briefly before writing code. Reuse or extend the existing website tables where they fit instead of creating parallel ones; only add a `team_pages`-style table if the existing schema genuinely lacks a per-team published-page store.

### 2. Puck configuration (`puck.config.tsx` in `apps/web`)

- Styled with TeamBaze tokens: bold high-contrast athletic aesthetic, sharp typography, dark/light contrast sections, team primary & accent colors applied via CSS custom properties.
- Reusable: one config consumed by both the editor route and the public render route.

### 3. Six sports-specific Puck blocks (mobile-responsive, hand-rolled CSS)

| Block | Contents |
|---|---|
| `MatchdayHero` | Full-width banner, background image overlay, team name, next opponent, date/time, venue, primary CTA (Get Tickets / Join Fan Club) |
| `FixturesAndResults` | Match card list: upcoming fixtures + recent scores (Home vs Away, scoreline, date, competition badge). Manual fields in Puck, with a clear code comment marking where live `fixtures` queries will be wired |
| `SquadRosterGrid` | Player card grid: photo, jersey number, full name, position (Forward/Midfielder/Defender/GK), key stats. Same comment convention for live roster wiring |
| `LeagueStandingsTable` | Compact table: Pos, Club, P, W, D, L, GD, Pts; host team row highlighted. Comment for live wiring |
| `SponsorsStrip` | Grayscale→color hover logo grid |
| `ClubNewsAndCTA` | Announcement/tryout cards + newsletter/membership signup banner |

### 4. Fan identity — reuse, don't scaffold

There is **no Supabase or NextAuth in this repo**. Do not scaffold either. The fan login/register surface must hook into the existing cookie-based auth system:

- Extend the existing membership/role model with a supporter/fan membership type consistent with how `club_memberships` / `team_memberships` already work (deny-wins permissions, server-side checks).
- Modal or route for fan sign-in / register; logged-in state shows a fan profile badge, "My Tickets / Club Perks" entry points, and logout.
- Global sticky navbar on the public team site: crest/logo, team name, Home / Fixtures / Squad / News links, prominent fan Login/Register icon+button on the right.

### 5. Persistence & routes

- Page-store table (extend existing website tables if they fit): `id`, `team_id`/`club_id` FK, `slug`, `theme_colors`, `puck_data` JSON, `published` boolean. Validate JSON server-side before save.
- `/builder/[teamId]` — protected (club admin/coach permissions, server-checked): Puck editor, live preview toggle, Publish action saving `puck_data` to the DB. Audit the publish mutation.
- `/team/[slug]` — public: navbar + `<Render config data />`. 404 for unpublished/unknown slugs; club-scoped lookups only.
- Seed a clearly-labelled "Starter Sports Club" template JSON so a new team opens the builder with a complete, good-looking, customizable homepage.

### 6. Verify

- Isolated-DB tests for the new table + publish/save server actions (permissions, tenant isolation, JSON validation).
- `npm run typecheck --workspace=@teambaze/web` and production build clean.
- Browser verification: builder route blocked for non-permitted users; publish → render round-trip; public route shows navbar and blocks; mobile widths; console/network clean.
- State honestly what could not be verified and why.

## Deliverables

1. Findings report on existing website schema/auth (short).
2. Dependency decision on Puck (approved/installed → proceed; otherwise ask).
3. Migration + data-layer functions + tests.
4. `puck.config.tsx`, six blocks, navbar, fan auth surface, `/builder/[teamId]`, `/team/[slug]`, starter template seed.
5. Verification results (typecheck, build, tests, browser) with limitations documented.