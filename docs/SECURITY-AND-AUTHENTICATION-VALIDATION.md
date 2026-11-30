# TeamBaze Security & Authentication Validation

Date: 2026-11-30. Companion to `AUTHENTICATION-IMPLEMENTATION-REPORT.md` (auth flows)
and `AUTHENTICATION-DESIGN-AUDIT.md` (UI audit). This document covers the
database-backed security foundation: identity, membership, RBAC, tenancy.

## 1. Authentication architecture

- Opaque session tokens (`randomBytes(32)`) in an HTTP-only `SameSite=Lax`
  cookie (`tb_session`); only SHA-256 hashes stored in `sessions`.
- Passwords: scrypt N=16384/r=8/p=1, timing-safe compare. No new deps.
- Email verification: 6-digit OTP + link token, SHA-256 hashes, single-use,
  15-min TTL. Password reset: single-use token, 60-min TTL, revokes ALL
  sessions on use. Resend via `fetch` (no SDK); no API key → dev-logged.
- Lockout: 5 failures / 15-min window per account + per IP, from
  `login_security_events`. Generic error messages (no enumeration).
- Middleware checks cookie *presence* only; every handler re-validates
  session + revocation + expiry server-side.

## 2. Identity and membership resolution

- One central `users` row per email (`normalizedEmail` unique). Registration
  creates the user with **no memberships and no roles** (verified by test).
- Club association is via `club_memberships` (user ↔ club, status-gated).
  Signup with a club code writes a `registration_applications` row (route
  only) — never a role.
- Active membership resolution: `requireActiveMembership(db, {userId, clubId})`
  returns the row only when `membership_status = 'active'`; otherwise throws
  `Access denied`. Suspended/pending/inactive memberships grant nothing.
- Partial unique index (migration 0001) enforces one ACTIVE membership per
  user+club; duplicate ACTIVE inserts are rejected (tested).

## 3. RBAC architecture

- Catalogue: `roles` (scope `platform`|`club`), `permissions`
  (`resource.action`), `role_permissions` grants, `membership_roles`
  attachments, `permission_overrides` per-membership grant/deny.
- Effective permissions (`resolvePermissions` in
  `packages/database/src/permissions.ts`): role grants + explicit grants −
  explicit denies. **Deny wins** (tested).
- Role matrix (seed + tests): club_admin full; coach (training/attendance,
  no finance/members/roles); team_manager (attendance, no fixtures.manage);
  finance_officer (finance/reports, no teams/training); player/parent/fan
  read-only (`club.view`, `teams.view`, `fixtures.view`).
- `grantRole` refuses non-club-scoped roles — `platform_admin` can never be
  attached via the club path (tested).
- `requirePermission(db, {userId, clubId}, perm)` = membership check +
  permission check; throws on either failure. Web helper
  `requireClubAccess(clubId, [perms])` in `apps/web/lib/auth.ts` exposes this
  to route handlers with roles + permission set resolved.
- Gap (pre-existing, unchanged): `@teambaze/permissions.requirePermission`
  is still a Phase-2 stub that throws. The database-layer implementation is
  the canonical one; the stub package was not touched.

## 4. Multi-tenant security architecture

- No RLS (documented decision in `tenant.ts` + `MULTI-TENANT-SECURITY.md`):
  pooled connections make transaction-scoped settings leak-prone. Enforcement
  is application-level: every club query filters `club_id` after a
  membership check.
- Verified by tests: cross-club reads return nothing, cross-club membership
  resolution throws, team/finance rows are club-scoped, club-ID swap by an
  outsider is denied, team-scoped roles don't leak (membership-bound).
- Sensitive data: generic auth errors; forgot-password always returns the
  same message; error responses carry no hashes, tokens, or stack traces.

## 5. Test database configuration

- Isolated `teambaze_test` database (created 2026-11-30, migrations applied
  from `./drizzle`). Dev database `teambaze` never touched by tests.
- `tests/setup.ts` safety gate: suite refuses to run unless `DATABASE_URL`
  targets a database ending in `_test`.
- `vitest.config.ts`: `singleFork` pool — test files run sequentially so
  `TRUNCATE … CASCADE` in `beforeAll` cannot race across files.
- Helpers (`tests/helpers.ts`): `testDb()` defaults to `teambaze_test`;
  `truncateAll` wipes all tables in FK-safe order. Tests are repeatable.
- Run: `cd packages/database && DATABASE_URL="<dev-url-with-/teambaze_test>" npx vitest run`
  (derive from `.env` `DATABASE_URL` by swapping the db name; never commit it).
- Native-binary note: earlier "vitest broken" diagnosis was stale —
  `@esbuild/darwin-arm64` and `@rollup/rollup-darwin-arm64` are present and
  `vitest run` works. The actual blocker was the missing `teambaze_test`
  database (password-auth failure against a nonexistent DB).

## 6. Tests executed and results

Database suite (`packages/database`, against `teambaze_test`): **34 passed, 0 failed, 0 skipped.**

| File | Tests | Result |
|------|-------|--------|
| `rbac.test.ts` (pre-existing) | 3 | pass |
| `security.test.ts` (pre-existing) | 7 | pass |
| `tenant-isolation.test.ts` (pre-existing) | 6 | pass |
| `rbac-permissions.test.ts` (new) | 11 | pass |
| `auth-integration.test.ts` (new) | 7 | pass |

New coverage: per-role grant matrix (7 roles), deny-wins, explicit grant,
`requirePermission` rejection, club-ID swap rejection, platform-role grant
refusal, platform-admin orthogonality, registration-creates-bare-user, OTP
consume+stamp, normalized-email login, active-only membership lookup,
DB-sourced roles, session-revocation enforcement, no self-escalation.

Auth regression (live curl, dev server, 2026-11-30): 15 checks pass —
signup, duplicate 409, wrong-password generic + counter, OTP verify,
already-verified idempotency, signin→`/welcome`, session cookie→`/overview`
200, forgot generic, reset ok, old session 307, token reuse rejected, signin
with new password, signout + 307, 6-attempt lockout burst + correct-password
still locked. Typecheck (auth/database/notifications/web) passes; `next
build` passes (28 pages, 9 dynamic auth routes, middleware 26.7 kB).

## 7. Known limitations

- Permission helpers are wired into `apps/web/lib/auth.ts` but no
  club-scoped route handler calls `requireClubAccess` yet — there are no
  club-data routes beyond auth. First consumer must use it (fail-closed).
- `@teambaze/permissions` stub still throws; canonical logic lives in
  `@teambaze/database`. Consolidate when Phase-2 workspaces begin.
- Verify route's "expired" label fires when no candidates exist (minor,
  pre-existing); registration-code comparison is plain equality, not
  timing-safe (minor, pre-existing).
- Vitest `pool: "forks", singleFork` is required; parallel forks would race
  on TRUNCATE. Documented in config comment.

## 8. Outstanding integrations (unchanged, not live)

- **Resend**: no `RESEND_API_KEY` — sends dev-logged, API returns
  `emailSent:false`. Set key + `EMAIL_FROM` to go live. No code change.
- **Google OAuth**: UI disabled + "being configured" note. No client
  ID/secret, no callback route.
- **MFA**: not implemented, not claimed.
- **Role/workspace switcher**: routing hook (`/overview` vs `/welcome`)
  exists; per-role workspaces not built.

## 9. Security risks requiring future attention

1. First club-data route must call `requireClubAccess` — currently
   unenforced by absence of consumers, not by a guard. Consider a lint rule
   or wrapper for all `/api/*` club routes.
2. Registration-code comparison should use `timingSafeEqual`.
3. Verify-route "expired" vs "invalid_code" distinction leaks whether a
   code was ever issued for an email — low severity, but consider a uniform
   message.
4. `login_security_events` grows unboundedly — add retention pruning.
5. No retention policy on consumed tokens/sessions — add pruning job.
6. Rate limiting is per-app-instance (DB-backed counters, so multi-instance
   safe) but has no global IP blocklist — revisit before public launch.
