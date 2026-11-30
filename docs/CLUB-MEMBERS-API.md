# Club Members API (Milestone 3, second resource)

Status: implemented, tested, uncommitted.
Scope: server API only — **read surface**. No frontend, no schema change, no
RBAC change.

Pattern: the same one used for club profile/settings — a route under
`apps/web/app/api/clubs/[clubId]/…` wrapped in `withClubAccess()`, with a
pure validation/serialisation module in `apps/web/lib/` and a data-layer
contract test in `packages/database/tests/`. See
[CLUB-MANAGEMENT-API.md](./CLUB-MANAGEMENT-API.md) for the shared rules.

---

## 1. Endpoints

| Method | Path | Permission | Purpose |
|---|---|---|---|
| `GET` | `/api/clubs/:clubId/members` | `members.view` | Paginated, filterable member directory |
| `GET` | `/api/clubs/:clubId/members/:membershipId` | `members.view` | One membership |

No write endpoints yet — see §7.

### `GET /members` query parameters

| Param | Values | Default |
|---|---|---|
| `status` | `pending` \| `active` \| `rejected` \| `suspended` \| `inactive` | all |
| `type` | `player` \| `parent` \| `staff` \| `fan` \| `general` | all |
| `q` | 2–100 chars; matches display name, first/last name, email | none |
| `limit` | 1–100 | 25 |
| `offset` | 0–10 000 | 0 |

Parsing is **strict**: an unknown parameter is a `400`, not silently
ignored, so a typo (`?staus=active`) can never return unfiltered data.
LIKE metacharacters in `q` are escaped, so `?q=100%25` matches the literal
string `100%` instead of matching every row.

Response:

```json
{
  "ok": true,
  "clubId": "…",
  "page": { "limit": 25, "offset": 0, "total": 9 },
  "members": [
    {
      "membershipId": "…",
      "membershipNumber": "APEX-0001",
      "status": "active",
      "type": "player",
      "joinedAt": null,
      "approvedAt": "2026-11-30T20:50:49.389Z",
      "createdAt": "2026-11-30T20:50:49.389Z",
      "user": {
        "id": "…",
        "displayName": "Jane Doe",
        "firstName": null,
        "lastName": null,
        "profileImageUrl": null,
        "email": null,
        "emailMasked": "j•••@membershttp.local"
      },
      "roles": ["player"]
    }
  ]
}
```

The detail endpoint returns the same object under `member`.

---

## 2. Data model used

Memberships, not users, are the unit of the directory:

`club_memberships` (`id`, `club_id`, `user_id`, `membership_number`,
`membership_status`, `membership_type`, `joined_at`, `approved_at`,
`created_at`) joined to `users` (`deleted_at` filtered out). Role keys are
**not** on the membership row; they come from
`membership_roles → roles.key` via a second query batched over the page's
membership ids (no N+1).

Ordering is `created_at ASC, id ASC` — stable, so pages never shuffle or
duplicate rows between requests.

Schema changes: **none**. No migration, column, index or seed change.

---

## 3. Authorization and tenant scoping

Unchanged single engine: `withClubAccess()` → `requireClubAccess()`.

1. authenticated → else **401**
2. ACTIVE membership in `:clubId` → else **403**
3. `members.view` (deny overrides win) → else **403**
4. handler receives the authorised `clubId`

Every query is additionally filtered by the authorised `clubId`. The detail
lookup filters on **both** `membership_id` and `club_id`, so another club's
membership id returns `404` — identical to an id that does not exist, which
makes the endpoint useless for probing membership ids across tenants.

A club-scoping attempt in the query string (`?clubId=…`) is rejected with
`400` rather than ignored.

---

## 4. PII rule — member emails

A member directory is personal data. The rule is **fail-closed**:

- `members.view` alone → directory (name, roles, status, dates), but
  `email: null` and only `emailMasked` (`j•••@example.org`).
- `members.create`, `members.approve` or `members.suspend` (any one) →
  the full address is returned as well.

Consequence: the coach views the squad list without harvesting addresses;
club admins, who must contact or approve people, see them. A new role
granted only `members.view` cannot leak addresses by accident. The masked
form is always present, so the UI has something to render in both cases.

This is a deliberate product decision made without a spec — if members
should see each other's addresses, that is a one-line change to
`EMAIL_VISIBLE_PERMISSIONS` in `apps/web/lib/club-members.ts`, but say so
explicitly first.

---

## 5. Validation and safety

- `status` / `type` must be exact enum members (case-sensitive — no silent
  coercion)
- `limit` / `offset` must be whole numbers inside their bounds; nothing
  allows an unbounded scan
- `q` is trimmed, whitespace-collapsed, stripped of control characters,
  length-bounded, and LIKE-escaped
- `:membershipId` must be a UUID, checked before any query (`400`)
- soft-deleted users never appear in a listing or a detail
- withdrawals: no SQL string building anywhere; all values are bound
  parameters through Drizzle

---

## 6. Tests

### Unit — `apps/web/lib/club-members.test.ts` (44 tests)

Query parsing (enums, unknown params, bounds, `q` rules, escaping),
`isMembershipId`, `canSeeMemberEmail`, and serialisation (whitelisted
projection, ISO dates, role sorting, email masked/absent).

```
apps/web/lib/club-members.test.ts  44 passed
apps/web/lib/club-config.test.ts   34 passed
```

### Data-layer contract — `packages/database/tests/members-route.test.ts` (31 tests)

Membership recognition and denial (no membership, suspended), `members.view`
resolution, deny-override wins and restores, cross-club denial, list
isolation, detail cross-club → no row, soft-deleted exclusion, status/type
filters, name/email search, the LIKE-escape control check (an unescaped `%`
matches more rows than the escaped search), tenant-bounded search,
pagination stability and total, batched role lookup, PII permission
difference, no duplicate rows, read-only leave-nothing-behind.

```
tests/members-route.test.ts        31 passed   (new)
tests/rbac-permissions.test.ts     11 passed
tests/club-profile-route.test.ts   13 passed
tests/auth-integration.test.ts      7 passed
tests/security.test.ts              7 passed
tests/tenant-isolation.test.ts      6 passed
tests/club-teams-route.test.ts      5 passed
tests/rbac.test.ts                  3 passed
---------------------------------------------
Total                              83 passed
```

The 52 pre-existing tests still pass — no regression.

### Typechecks and build

```
packages/database  tsc --noEmit   clean
apps/web           tsc --noEmit   clean
apps/web           next build     succeeded
```

### Live HTTP verification

Production build (`next start`) against `teambaze_test` with six fixture
accounts (club admin, coach, plain member, suspended member, outsider, a
second club's admin).

| Case | Result |
|---|---|
| Unauthenticated list / detail | `401` |
| No membership; suspended membership | `403 no active membership` |
| Member without `members.view` (player) | `403 missing permission "members.view"` |
| Coach (`members.view` only) list + detail | `200`, `email: null`, `emailMasked` present |
| Club admin list + detail | `200`, full `email` present |
| `status=active` / `status=pending` / `type=player` | `200`, totals 7 / 1 / 3 |
| `q=Jane`, `q=100%25` (escaped wildcard) | `200`, 1 row each |
| `limit=2` across offsets 0/2/4 | no overlap, stable order, total 9 |
| Unknown param, bad status/type, `limit=0`, `limit=101`, `offset=abc`, `q=a`, `?clubId=…` | `400` each |
| Detail of another club's membership id | `404` |
| Detail unknown UUID | `404` |
| Detail malformed id | `400` |
| Club A admin listing club B, and vice versa | `403` each |
| Second club's admin listing own club | `200`, only that club's two rows |
| Malformed club id | `400` |

Post-check payloads confirmed: coach saw `"email": null` for every row,
admin saw full addresses, and club B's listing contained no club A data.

---

## 7. Write endpoints — see the Milestone 4 doc

The write surface this section listed as "not built" now exists:

* `POST   /members` — add an existing account by email (starts `pending`)
* `POST   /members/:membershipId/approve` — `pending → active`
* `POST   /members/:membershipId/suspend` — `active → suspended` (+ reason)
* `POST   /members/:membershipId/reinstate` — `suspended → active`
* `PATCH  /members/:membershipId/roles` — grant / revoke club roles

Full contract, permissions, status codes, business rules, tests and the
deliberate follow-ups (notifications, applications → membership bridge,
suspension-reason column, ownership transfer, frontend):
**[CLUB-MEMBER-WRITES-API.md](./CLUB-MEMBER-WRITES-API.md)**.

The read contract in this document is unchanged — no schema change was
needed, and this API's payloads are the same shape the write endpoints
return.

---

## 8. Files

**New**

- `apps/web/lib/club-members.ts` — query parsing, LIKE escaping, PII rule,
  serialisation. Pure: no `next/*`, no DB.
- `apps/web/lib/club-members.test.ts` — 44 unit tests.
- `apps/web/app/api/clubs/[clubId]/members/route.ts` — `GET` list.
- `apps/web/app/api/clubs/[clubId]/members/[membershipId]/route.ts` —
  `GET` detail.
- `packages/database/tests/members-route.test.ts` — 31 contract tests.
- `docs/CLUB-MEMBERS-API.md` — this document.

**Modified**

None. No change to `packages/database/src`, the schema, the seed,
migrations, the auth/RBAC code, or any existing route or test.

---

## 9. Remaining limitations

1. **No pagination cursor.** Offset paging is stable *within* a snapshot;
   a membership inserted mid-scroll can shift one row. Fine at club scale
   (hundreds), revisit at thousands.
2. **No sorting parameter.** Fixed `created_at` order. A `sort=name|joined`
   parameter is a small add if the UI needs it.
3. **Search is ILIKE-based.** No index backs it; with the current table
   sizes that is irrelevant, but a trigram index is the eventual answer —
   a schema change, so not made here.
4. **No membership counts by status** in one call. The UI can request each
   status with `limit=1` and read `page.total`, but a `?counts=true` option
   would save three round trips.
5. **Email visibility is per-permission, not per-field.** `members.view`
   holders see the phone/address columns not at all — those columns are not
   exposed by this endpoint yet; when they are, each needs the same decision.
6. **No route-level automated tests.** Route handlers need a Next request
   context; they are covered by the contract tests plus live HTTP checks.
