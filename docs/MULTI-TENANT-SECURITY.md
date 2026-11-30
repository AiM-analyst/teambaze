# TeamBaze Multi-Tenant Security

One shared SaaS, many club tenants. One central identity. Isolation is
enforced in application code on every protected operation.

## The four-step check

Every club-scoped request must validate, in order:

1. **Authenticated user** — session / provider identity resolved server-side.
2. **Active club** — resolved from verified app context (session, subdomain,
   or verified domain mapping). Never trust a raw client-supplied `clubId`
   without step 3.
3. **Membership** — `requireActiveMembership(db, { userId, clubId })` throws
   unless exactly one ACTIVE `club_memberships` row exists. Suspended,
   pending, rejected, and inactive rows grant nothing.
4. **Permission** — role grants via `membership_roles` → `role_permissions`,
   minus `permission_overrides` denies (deny wins). See
   `packages/permissions/src/index.ts` (Phase 2: wire to these tables).

Helpers: `requireActiveMembership` (throws), `getActiveMembership`
(UI gating only — re-check on mutation), `getUserClubIds` (switcher).

## Why not RLS (deliberate, documented)

PostgreSQL Row-Level Security was evaluated and **deferred**: with pooled
connections, a transaction-scoped `app.current_club` setting can leak between
requests if any path forgets to set/reset it, silently exposing or hiding
rows. Application-level scoping (membership check + `club_id` filter on every
query) is explicit, auditable, and test-covered. Revisit RLS only as
defence-in-depth with per-request `SET LOCAL` discipline and leak tests —
never as a substitute for step 3–4 checks.

## Rules

- Every club-owned query filters by `club_id` after the membership check.
- Joins must carry the tenant predicate on every club-owned leg.
- No IDOR: resource IDs are always re-scoped (`WHERE id = ? AND club_id = ?`).
- Unique constraints respect tenant boundaries (e.g. team slugs unique per
  club, invoice numbers unique per club).
- Global account status never substitutes for membership status.
- Parents resolve children only through verified
  `parent_guardian_relationships`; coaches only through assigned teams in
  their club; finance officers only within their club; fans hold no roles.
- Custom domains identify the tenant for routing only — never authorization.
- Secrets (passwords, tokens, API keys, card data) never appear in logs,
  audit rows, or client bundles.

## Tests

`packages/database/tests/`: cross-club denial, suspended denial, duplicate
active-membership rejection, scoped-query isolation, finance scoping, RBAC
multi-role/multi-club, deny-override, invitation expiry, token single-use,
route-only registration codes, parent linkage, fan privilege absence, audit
persistence, attendance dedupe. Run with a live DB; skipped without one.
