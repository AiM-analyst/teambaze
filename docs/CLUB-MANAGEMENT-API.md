# Club Management API — Profile & Settings (Milestone 3)

Status: implemented, tested, uncommitted.
Scope: server API only. No frontend, no schema change, no RBAC change.

---

## 1. What was built

Four endpoints over the existing `clubs` row, all wrapped in
`withClubAccess()`:

| Method | Path | Permission | Purpose |
|---|---|---|---|
| `GET` | `/api/clubs/:clubId` | `club.view` | Read the club profile |
| `PATCH` | `/api/clubs/:clubId` | `club.manage` | Partial profile update |
| `GET` | `/api/clubs/:clubId/settings` | `club.view` | Read operational settings |
| `PATCH` | `/api/clubs/:clubId/settings` | `club.manage` | Partial settings update |

Both `PATCH` handlers are partial: only supplied fields change, everything
else is left untouched, and `updated_at` is bumped.

---

## 2. Schema assessment

`clubs` is the only club-scoped configuration table
(`packages/database/src/schema/clubs.ts`). There is **no** `club_settings`
table and **no** JSON settings blob anywhere in the schema.

Everything lives on one row:

| Group | Columns |
|---|---|
| Identity / system | `id`, `slug` (unique), `club_status`, `owner_user_id`, `created_at`, `updated_at` |
| Profile | `name`, `legal_name`, `description`, `logo_url`, `cover_image_url`, `primary_colour`, `secondary_colour`, `contact_email`, `contact_phone`, `website_url`, `address`, `city`, `state`, `country` |
| Settings | `timezone` (NOT NULL, default `Europe/London`), `currency` (NOT NULL, default `GBP`), `primary_sport_id` → `sports.id` |

**Consequence, stated plainly:** "settings" is a *field grouping* over the
same row, not a second store. The `/settings` path exists so those fields
have a stable address, a permission boundary of their own, and a single
place to move behind a real settings table later. It does not currently
persist anywhere different.

### Schema changes

**None.** No migration, no column, no index, no seed change.

### Gaps (not addressed, deliberately)

No columns exist for: locale/date formatting, notification preferences,
feature flags, membership-join policy, fiscal-year start, session defaults,
custom domains. Adding any of these requires a real schema decision
(new table vs `jsonb` column) and is out of scope here.

---

## 3. Permissions

No permission was added. Both already exist in the seeded catalogue
(`packages/database/src/seed/index.ts`):

| Permission | Description | Granted to |
|---|---|---|
| `club.view` | View club dashboard | every club role (owner, admin, webmaster, finance_officer, coach, team_manager, player, parent, fan, general_member) |
| `club.manage` | "Manage club settings" | `club_owner`, `club_admin` (and `*` holders) |

`club.manage` covers both profile and settings because they share one row
and one intent. Splitting into `club.profile.manage` would invent
granularity the RBAC model does not yet need.

`resolvePermissions` is deny-wins, so a revoked `club.manage` blocks writes
even for a club owner — verified by test (`a deny override on club.manage
blocks even a club_admin`).

---

## 4. Security controls

### 4.1 Authorization — one path, no exceptions

Every handler delegates to `withClubAccess(clubId, perms, handler)`, which
calls `requireClubAccess()`:

1. authenticated user → else **401**
2. ACTIVE membership in `:clubId` → else **403**
3. required permission (deny-wins) → else **403**
4. handler receives the authorised `clubId` in its context

The path parameter is only a lookup key. It is never treated as proof of
access, and it is never re-read inside the handler.

### 4.2 Tenant scoping

Every read and write carries an explicit club filter built from the
context value:

```ts
.where(eq(clubs.id, clubId))          // GET
.where(eq(clubs.id, clubId))          // PATCH
```

A client cannot re-target the tenant from the body: `clubId` and `id` in a
PATCH payload are rejected as unknown/protected fields (tested).

### 4.3 Protected fields

Rejected with **400**, never silently ignored, on both endpoints:

`id`, `slug`, `clubStatus`, `ownerUserId`, `createdAt`, `updatedAt`

Rationale per field:

- `id`, `createdAt`, `updatedAt` — system columns
- `slug` — unique and externally addressable; renaming is a
  redirect/migration problem, not a profile edit
- `clubStatus` — suspend/archive is a platform-operator action; a club
  admin must not be able to reactivate a suspended club
- `ownerUserId` — ownership transfer is a separate audited flow

### 4.4 Validation and sanitisation

Hand-rolled — no new dependency (no `zod` in the tree, none added).

- whitespace collapsed and trimmed; line breaks preserved for
  `description`/`address`; CRLF normalised
- control characters stripped
- every value capped at its column's declared length
- `contactEmail` reuses `isValidEmail()` from `@teambaze/auth`
- URLs must parse and use `http:`/`https:` — blocks `javascript:`,
  `data:`, `file:`, relative paths
- colours must be `#RGB` / `#RRGGBB` / `#RRGGBBAA`
- `country` must be 2 letters, upper-cased; `currency` must be 3 letters,
  upper-cased
- `timezone` validated by constructing `Intl.DateTimeFormat` (real IANA
  check, no dependency)
- `primarySportId` must be a UUID **and** match an `active` row in `sports`
  (global reference data, not club data)
- `timezone`/`currency` cannot be cleared (NOT NULL columns)
- unknown fields and cross-endpoint fields are rejected with a message
  naming the correct endpoint
- all-or-nothing: one bad field fails the whole request, so a caller never
  gets a half-applied update

Stored text is **not** HTML-escaped. Escaping belongs at render; mangling a
club called "Smith & Sons" on the way in would corrupt real data.

### 4.5 Response shape

Read and update return an explicit whitelist projection — never `select *`
straight to the client. `changed` timestamps are ISO strings.

Errors: `{ error, message, fields?: [{ field, message }] }`.

- `400 invalid_request` — bad JSON, empty body, validation failure
- `401 unauthenticated`
- `403 forbidden`
- `404 not_found`

Note: a non-member requesting a club that does not exist gets **403**, not
404 — deliberately indistinguishable from "exists but you are not a member",
so the endpoint leaks nothing about club existence.

---

## 5. Files

**New**

- `apps/web/lib/club-config.ts` — field whitelists, protected-field list,
  validators, sanitisers, serialisers. Pure: no `next/*`, no DB.
- `apps/web/lib/club-config.test.ts` — 34 unit tests for the above.
- `apps/web/vitest.config.ts` — unit-test runner for `apps/web` pure modules.
- `apps/web/app/api/clubs/[clubId]/route.ts` — `GET` + `PATCH` profile.
- `apps/web/app/api/clubs/[clubId]/settings/route.ts` — `GET` + `PATCH` settings.
- `packages/database/tests/club-profile-route.test.ts` — 13 data-layer
  contract tests.
- `docs/CLUB-MANAGEMENT-API.md` — this document.

**Modified**

- `apps/web/package.json` — added `"test": "vitest run"` and
  `"vitest": "^3.0.0"` to devDependencies. Vitest was already installed and
  hoisted at the workspace root via `packages/database`; nothing new is
  downloaded.

No change to `packages/database/src`, the schema, the seed, migrations, the
auth/RBAC code, or any existing route.

---

## 6. Test results

### Unit tests (`apps/web`, new runner)

```
apps/web/lib/club-config.test.ts   34 passed
```

Covers: sanitisation, URL scheme blocking, IANA time zones, non-object
bodies, empty bodies, every protected field, client-supplied club id,
unknown/cross-group fields, null vs empty-string clearing, all format
checks, length caps, wrong types, multi-error collection.

### Data-layer contract tests (`packages/database`)

```
tests/club-profile-route.test.ts   13 passed   (new)
tests/rbac-permissions.test.ts     11 passed
tests/auth-integration.test.ts      7 passed
tests/tenant-isolation.test.ts      6 passed
tests/club-teams-route.test.ts      5 passed
tests/security.test.ts              7 passed
tests/rbac.test.ts                  3 passed
---------------------------------------------
Total                              52 passed
```

The 39 pre-existing tests still pass — no regression.

### Live HTTP verification

40 checks against a production build (`next start`) pointed at
`teambaze_test`, with real sign-in cookies for four fixture accounts.

| Case | Result |
|---|---|
| Unauthenticated GET/PATCH profile, GET settings | `401` |
| Authenticated, no membership | `403 no active membership` |
| Suspended membership | `403 no active membership` |
| Member with `club.view` only — reads | `200` |
| Member with `club.view` only — PATCH profile / settings | `403 missing permission "club.manage"` |
| Club admin PATCH profile (valid) | `200`, values normalised |
| Club admin PATCH settings (valid) | `200`, currency upper-cased |
| Protected fields: `clubStatus`, `slug`, `id`, `clubId`, `ownerUserId`, `updatedAt` | `400` each |
| Invalid JSON / empty body / empty name / bad email / `javascript:` URL / bad colour / unknown field / cross-group field / overlong name | `400` each |
| Settings: bad tz, null tz, unknown sport, inactive sport | `400` each |
| Cross-club GET/PATCH profile and settings (owner of A → B) | `403` each |
| Malformed club id | `400` |

Post-update database state confirmed: club A's `name`, `city`, `country`,
`primary_colour`, `timezone`, `currency` changed and `updated_at` bumped;
`club_status` still `active` despite the attempt; **club B completely
untouched** (still schema defaults). A second partial PATCH changed only
`name` and left `description`, `city` and colours intact.

### Typechecks and build

```
packages/database  tsc --noEmit   clean
apps/web           tsc --noEmit   clean
apps/web           next build     ✓ Compiled successfully, 28/28 pages
```

`/api/clubs/[clubId]`, `/api/clubs/[clubId]/settings` and the existing
`/api/clubs/[clubId]/teams` all appear in the route manifest.

---

## 7. Remaining limitations

1. **`currency` is shape-only.** `ZZZ` passes. An ISO 4217 allowlist is a
   hand-maintained constant that was not added; say the word and it is a
   ten-line change.
2. **`country` is shape-only.** Two letters is not an ISO 3166-1 check;
   `ZZ` passes.
3. **No optimistic concurrency.** Two admins editing the same club: last
   write wins. `updated_at` is returned, so an `If-Match` guard is
   implementable without a schema change.
4. **No audit logging on write.** `audit_logs` exists (append-only by
   intent) and a profile/settings PATCH is exactly the kind of change worth
   recording. Left out to keep this change focused — recommended next,
   as its own small change.
5. **"Settings" has no storage of its own.** The path is a grouping over the
   `clubs` row, as described in §2.
6. **`apps/web` tests cover pure modules only.** Route handlers need a
   Next request context; they are covered by the data-layer contract tests
   plus live HTTP checks, not by automated route-level tests.
7. **No rate limiting on writes.** Reads and writes share the generic
   session check; nothing throttles repeated `PATCH` attempts.
8. **No ownership/role check inside the settings handler.** `club.manage`
   is the only gate — correct for the current RBAC model, but worth knowing
   if per-field permissions are ever introduced.

## 8. Suggested next steps

1. Apply the same pattern to the next resource (`/members` or `/fixtures`) —
   the wrapper and `club-config.ts` shape are reusable. *(`/members` read
   surface done — see [CLUB-MEMBERS-API.md](./CLUB-MEMBERS-API.md).)*
2. Add audit-log writes for club mutations.
3. Add `If-Match` on `updatedAt` before building the settings UI.
4. Build the settings frontend against these endpoints when the API is
   approved.
