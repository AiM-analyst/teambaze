# TeamBaze Architecture

Modular monolith (TypeScript). No microservices without a clear technical requirement.

## Foundational decisions (binding)

### AD-001 — One application, many workspaces

TeamBaze is ONE multi-tenant SaaS application. It is NOT developed as separate
applications per role (club admin, coach, team manager, finance, player,
parent/guardian, webmaster, fan/member).

All users share: one codebase, one authentication/identity system, one backend,
one database architecture, one permission/authorization engine. Each role gets a
different workspace + navigation based on club membership, role assignments, and
permissions. Do not duplicate the application per club or per role; do not build
per-site authentication systems.

### AD-002 — Dual entry points into the same application

Two official entry points, same codebase/auth/DB/APIs/permissions:

1. **Central TeamBaze portal** (`teambase.co.uk` per spec — confirm canonical
   spelling vs `teambaze.co.uk`). Primary *administrative* entry for platform
   admins, club owners/admins, and multi-club users: register/sign in centrally,
   create or access clubs, configure settings, teams, seasons, fixtures, staff
   invites, registration codes, memberships, website builder, publishing, custom
   domains. Also serves club discovery/joining and central account management.
2. **Club-branded website** (e.g. `luditecricketclub.co.uk`, custom domain or
   TeamBaze-managed subdomain). Primary *everyday* entry for that club's
   ecosystem: public browsing (info, teams, fixtures, results, news, media,
   contact, join) plus club-branded login/registration into the internal
   workspace. Ordinary club users must NOT be forced through the central portal.

A user reaching the same workspace via either entry gets the same account and
workspace. Entry-point club context is preserved; multi-club users switch clubs
through an authorised switcher, never via duplicate accounts (one identity per
email globally).

## Layout

- `apps/web` — Next.js app: `(auth)`, `(dashboard)/*`, `(public-sites)`, `api` route handlers
- `packages/database` — schema, migrations, queries (`schema.sql` is the Phase 1 outline)
- `packages/auth` — authentication (Composio, subject to capability validation)
- `packages/permissions` — roles, permissions, tenant scoping (mandatory server-side)
- `packages/ui` — shared design-system components (shadcn/ui + Radix UI, brand tokens)
- `packages/shared-types` — cross-package types (clubs, memberships, payments, website blocks)
- `packages/website-engine` — structured-config website builder (draft vs published)
- `packages/payments` — provider abstraction; Stripe implementation in Phase 5
- `packages/notifications` — email/messaging dispatch via BullMQ
- `packages/ai` — TeamBaze AI tools (permission-aware, confirmation-gated)
- `workers/jobs` — BullMQ background jobs (Redis)

## Key decisions (to validate in audit)

1. Composio for auth — validate it supports required flows; propose alternative if not.
2. PostgreSQL Row-Level Security — evaluate as additional safeguard; app checks mandatory.
3. Payment provider abstraction — Stripe first, add providers without rewriting finance.
4. Website rendering from structured config — never hard-coded pages; unpublished stays private.
5. AI via permission-aware tools only — no direct DB access; confirm-before-act for
financial/publishing/messaging/permission actions.

## Domain and context resolution

Visiting a club website resolves the verified domain → club tenant → that club's
site (see `club_domains` in DATABASE.md). After login, the shared auth service
resolves identity → club membership → role assignments → permissions → workspace,
then redirects into the correct workspace. Resolution order: domain identifies
the *tenant context only*; it never grants authorization (see SECURITY.md).

Pre-implementation design checklist (before auth/domain routing): shared user
identity; club membership model; club-scoped roles; team-scoped assignments;
verified domain mapping; club context resolution; workspace resolution;
permission enforcement; multi-club switching; secure session/redirect handling.
No hard-coded domains or roles.

## Role workspaces

One shared app serves: Platform Admin, Club Owner, Club Admin, Webmaster,
Finance Officer, Coach, Team Manager, Player, Parent/Guardian, Fan/Supporter,
General Member. Each workspace is governed by club-scoped (and where applicable
team-scoped) permissions. The Webmaster manages the public site (branding, logo,
colours, pages, menus, news, fixtures/results publishing, teams/squads, media,
SEO, custom domains, preview/publish) from inside the same app, reading the same
club data behind publication controls.

## Data flow (request lifecycle)

1. Resolve domain → club tenant context → 2. Authenticate user →
3. Resolve membership + roles in that club → 4. Resolve workspace →
5. Check permission → 6. Scope query to club → 7. Execute → 8. Audit-log.
