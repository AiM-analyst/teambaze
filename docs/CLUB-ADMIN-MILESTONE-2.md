# Club Admin — Milestone 2: Members Management

**Date:** 2026-12-01  
**Status:** Implemented and verified; no commit made.  
**Scope:** Connect the Club Admin Members page to the existing, tested member APIs without architectural changes, new npm dependencies, new permissions, or changes to financial seeds.

## 1. Inspection findings

The backend already contained the complete member write/read API and the permission system required by the milestone. The gap was in the web layer.

- `GET /api/clubs/:clubId/members` accepts `status`, `type`, `q`, `limit`, `offset`; unknown query keys are rejected. Its response is `{ ok, clubId, page: { limit, offset, total }, members }`. There is no `search` or `page` parameter and no `totalPages` field.
- `serialiseMember()` in `apps/web/lib/club-members.ts` emits `membershipId`, `type`, `joinedAt`, `approvedAt`, `createdAt`, `user` and `roles`. `user.email` is `null` unless the caller holds a PII-capable permission; `user.emailMasked` is always present.
- `POST /members` adds an **existing account** by email. It never creates an account and always creates a `pending` membership; status, membership number and dates are server-owned.
- `approve`, `suspend`, `reinstate` and `PATCH .../roles` already enforce permissions, legal status transitions, `club_owner` protection, self-edit protection and club scoping.
- No endpoint existed to list roles for the role picker. The roles resource already existed for `PATCH`, so a permission-gated `GET` was added to that route rather than inventing a new permission or a new authorization path.
- The initial frontend client assumed different field names and query parameters (`search`, `page`, `id`, `membershipType`, `totalPages`) and called a non-existent `/api/clubs/:clubId/roles`. Live HTTP checks exposed these mismatches; the client and components were aligned to the real contracts.
- Several components had been written against UI props that do not exist (`SelectInput`, `Modal size`, `Button tone`, string-only `Table columns`). They now use `Select`, `Modal`, `Button variant` and typed `Table<Member>` columns.

## 2. Implementation

### Files added

| File | Purpose |
| --- | --- |
| `apps/web/lib/member-ui.ts` | Pure status/type/role labels, badge tones, permission-driven action availability, safe error messages, pagination copy, date/name formatting. No authorization logic. |
| `apps/web/lib/member-api.ts` | Typed fetch wrapper for all member endpoints; URLs always use the server-provided club id; normalized error/field-error results. |
| `apps/web/lib/member-ui.test.ts` | Pure helper tests. |
| `apps/web/lib/member-api.test.ts` | URL construction, response shape, error mapping, network failure and request-body tests. |
| `apps/web/components/members/MembersWorkspace.tsx` | Real-time list with debounced search, status/type filters, offset pagination, loading/empty/error states, action confirmations and dialogs. |
| `apps/web/components/members/MemberDialogs.tsx` | Add-member, confirm-action, member-details and roles dialogs. |
| `apps/web/components/members/members.css` | Responsive layout, table and dialog styling, skeleton loading. |
| `packages/database/tests/role-catalog.test.ts` | Catalogue excludes protected and platform role keys. |

### Files modified

| File | Change |
| --- | --- |
| `apps/web/app/(dashboard)/members/page.tsx` | Server component resolves workspace, requires `members.view`, passes only `clubId` and resolved permissions to the client. No demo data. |
| `apps/web/app/api/clubs/[clubId]/members/[membershipId]/roles/route.ts` | Added `GET` for the assignable-role catalogue, gated by `roles.manage`; validates the membership belongs to the club. `PATCH` is unchanged. |
| `packages/database/src/permissions.ts` | Added `listAssignableClubRoles(db)`: club-scoped roles, excluding `club_owner` and platform role keys. |
| `packages/database/src/index.ts` | Exports the new helper. |
| `apps/web/lib/club-members.test.ts` | Corrected two stale expectations that required stripping Gmail `+tag` characters; normalization only trims and lowercases, so distinct addresses are not merged. |

No existing auth, RBAC, design-system, financial-seed or migration files were changed. The temporary verification seed script was inspected, confirmed untracked and unreferenced, and removed.

## 3. API and permission contracts

| Operation | Endpoint | Permission | Notes |
| --- | --- | --- | --- |
| List | `GET /api/clubs/:clubId/members?q=&status=&type=&limit=&offset=` | `members.view` | Stable order; masked email for viewers, real email only for PII-capable callers. |
| Detail | `GET /api/clubs/:clubId/members/:membershipId` | `members.view` | 404 for another club's membership. |
| Add | `POST /api/clubs/:clubId/members` | `members.create` | Existing account by email only; always `pending`; 404 for unknown email, 409 for duplicate. |
| Approve | `POST .../approve` | `members.approve` | `pending → active`; 409 for invalid transitions. |
| Suspend | `POST .../suspend` | `members.suspend` | `active → suspended`; optional reason. |
| Reinstate | `POST .../reinstate` | `members.suspend` | `suspended → active`. |
| Role catalogue | `GET .../roles` | `roles.manage` | Assignable club roles only; membership is club-checked. |
| Grant/revoke roles | `PATCH .../roles` | `roles.manage` | `{ grant, revoke }`; blocks `club_owner`, platform roles, self-edit and cross-club ids. |

`members.view` also gates the page on the server. `members.create`, `members.approve`, `members.suspend` and `roles.manage` only control whether controls are rendered in the UI; the API re-checks every mutation. The server resolves permissions with deny-wins semantics.

## 4. Test results

Final suite run with `DATABASE_URL=postgresql://teambaze:test123@localhost:5432/teambaze_test`:

| Workspace | Tests |
| --- | ---: |
| web | 171 passed |
| auth | 64 passed |
| database | 127 passed |
| notifications | 10 passed |
| **Total** | **372 passed** |

Root `npm run typecheck`: clean. `npx next build` in `apps/web`: succeeds. No commit or push was made.

## 5. Live HTTP verification

Verified against a production build on `teambaze_test` using real records in temporary test accounts and memberships:

- Unauthenticated API request: `401`; page: redirect to sign-in.
- List: 27 real memberships, 25 rows on the first page, `offset=20` returns the remaining 7; `status`, `type` and `q` filters return only matching rows.
- Search by display name and by email returned exactly the seeded records.
- Detail returned the caller-authorized email; a viewer with `members.view` only saw `email: null` plus a masked address.
- Create: `201` with `status: pending`; unknown email `404`; duplicate `409`; malformed email `400` with a field-level error.
- Approve/suspend/reinstate succeeded in legal order; a second approve returned `409`.
- Role catalogue returned assignable roles; grant/revoke changed roles; `club_owner` returned `400`; self-edit and low-permission calls were refused.
- A user whose only role lacked `members.view` received `403`; a viewer could list but not create; a user with access to another club received `403` for this club, and a cross-club membership id returned `404`.
- Server-rendered `/members` showed the working workspace for an authorized admin, the permission notice for a low-privilege user, and no demo/placeholder member rows.

## 6. Known limitations and demo readiness

- The in-app Browser pane could not attach to the local verification server on this install. Verification used live HTTP requests and server-rendered HTML; a stakeholder can still use a normal browser against the server started with `DATABASE_URL=...teambaze_test`.
- Adding a member requires an existing registered account; invitations and account creation remain out of scope, as specified by the existing API.
- The test harness truncates tables — including financial tables — in `teambaze_test`. No financial **seed source** (`packages/database/src/seed/index.ts`) was changed and no production database was touched, but financial rows in the disposable test database are not preserved across full test runs.
- Demo data exists only in the disposable `teambaze_test` database; the Members UI itself renders API records only.
- Nothing remains committed or pushed; all pre-existing uncommitted work is preserved.
