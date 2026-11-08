# TeamBaze Architecture

Modular monolith (TypeScript). No microservices without a clear technical requirement.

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

## Data flow (request lifecycle)

1. Authenticate user → 2. Resolve active club → 3. Verify membership →
4. Check permission → 5. Scope query to club → 6. Execute → 7. Audit-log.
