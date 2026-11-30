# Club Member Writes API (Milestone 4)

Five write endpoints over the existing membership tables. No schema change,
no auth/RBAC rebuild, no new npm dependency, no frontend.

---

## 1. Endpoints

| Method | Path | Permission | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/clubs/:clubId/members` | `members.create` | Add an **existing** account by email (starts `pending`) |
| `POST` | `/api/clubs/:clubId/members/:membershipId/approve` | `members.approve` | `pending → active` |
| `POST` | `/api/clubs/:clubId/members/:membershipId/suspend` | `members.suspend` | `active → suspended` (optional reason) |
| `POST` | `/api/clubs/:clubId/members/:membershipId/reinstate` | `members.suspend` | `suspended → active` |
| `PATCH` | `/api/clubs/:clubId/members/:membershipId/roles` | `roles.manage` | Grant / revoke club roles |

Permissions are **existing** catalogue entries — nothing new was invented.
`members.*` and `roles.manage` are already seeded and granted to `club_admin`
and `club_owner`; deny overrides still win (resolution lives in
`requireClubAccess`).

Every endpoint is wrapped in `withClubAccess()`, which supplies the
**authorised** `clubId`, the actor `user.id` and the actor's
`access.membershipId`; every statement filters on that `clubId`.

---

## 2. Request shapes

### `POST /members`

```json
{ "email": "coach@example.com", "membershipType": "player" }
```

* `email` — required, normalised (trim + lower-case) before lookup.
* `membershipType` — optional; one of `player | parent | staff | fan | general`.
  Omitted → column default (`general`).

**Rejected with 400, never silently ignored:** `clubId`, `id`, `userId`,
`status`, `membershipStatus`, `membershipNumber`, `joinedAt`, `approvedAt`,
`approvedBy`, `role(s)`, and any other unknown field. Each gets its own
explanatory message.

**No account → 404 `user_not_found`.** This endpoint does not create users
and does not send invitations.

### `POST …/suspend`

```json
{ "reason": "missed three payments" }
```

Body is optional. `reason` ≤ 500 chars, control characters stripped. It is
stored in `audit_logs.metadata.reason` only — there is no suspension-reason
column, and adding one was out of scope for this milestone.

### `PATCH …/roles`

```json
{ "grant": ["coach"], "revoke": ["team_manager"] }
```

* Both keys optional, at least one non-empty, max 20 keys each.
* Keys must look like role keys (`lower_snake_case`); the same role may not
  appear in both lists.
* Granted rows record `granted_by = actor user id`; grant is idempotent.

---

## 3. Status codes

| Code | When |
| --- | --- |
| 200 | Transition / role change applied |
| 201 | Membership created |
| 400 | Malformed body, bad `:membershipId` UUID, unknown/oversized fields, invalid or protected role |
| 401 | Not authenticated |
| 403 | No active membership in `:clubId`, missing permission, or **self-role-edit** |
| 404 | Unknown club; unknown membership **in this club**; no account for that email |
| 409 | Duplicate active/pending/suspended membership; illegal state transition |

A membership id belonging to another club is indistinguishable from a
missing one (404). The response never confirms that another tenant's id
exists, and never writes across clubs.

---

## 4. Business rules as implemented

**Creation**
* Status is always `pending`; `joined_at` stays `null` until approval.
* Duplicate guard: `active | pending | suspended` all block a second
  membership in the same club; `rejected | inactive` do not (re-apply works).
* Membership number: `<PREFIX>-0001`, allocated **at creation** under a
  per-club transaction advisory lock (`pg_advisory_xact_lock(hashtext(clubId))`).
  The prefix is the club slug upper-cased, non-alphanumerics removed, max 12
  chars, fallback `MEM`. Gaps are accepted (a rolled-back transaction burns
  a number) — numbers are identifiers, not counts.
* The advisory lock exists because only `active` rows are DB-unique; two
  `pending` rows are legal to the schema, so the duplicate check needs
  serialisation.

**Transitions**
* Implemented as one conditional `UPDATE … WHERE id = $1 AND club_id = $2
  AND membership_status = <from> RETURNING *`. No row → re-read to
  distinguish `not_found` from `invalid_transition` (409 carries the current
  status).
* This is also the concurrency answer: of two simultaneous approvals exactly
  one matches the expected status; the loser gets 409 and writes no audit row.
* Approval stamps `approved_at`, `approved_by`, and `joined_at` (via
  `COALESCE`, so an existing join date is never overwritten).
* Suspension does **not** revoke roles: `suspended` fails the
  active-membership check in `requireClubAccess`, which is what removes
  access to club resources. Stripping roles would also make the "do not
  restore revoked roles" rule unimplementable.
* Reinstatement restores nothing automatically — a role revoked while
  suspended stays revoked.

**Roles**
* Only club-scoped roles from the `roles` catalogue may be assigned; any
  unknown key or `scope = 'platform'` key → 400 `invalid_role`.
* `club_owner` is protected: grant **and** revoke are refused with 400
  `protected_role`. Ownership transfer is a separate, deliberate flow.
* `club_admin` remains grantable by a `roles.manage` holder — that is what
  the existing security model authorises. The rule lives in one constant
  (`PROTECTED_CLUB_ROLES`) if it should be tightened later.
* An actor may not change roles on **their own** membership → 403
  `self_edit_forbidden`. This blocks self-escalation and self-lockout.

**Audit**
Every mutation writes one `audit_logs` row **in the same transaction**:
`member.created`, `member.approved`, `member.suspended` (`metadata.reason`),
`member.reinstated`, `member.roles.changed` (`oldValues.roles` /
`newValues.roles` / `metadata.grant|revoke`). `resourceType` is
`club_membership`, `resourceId` is the membership id; actor, club, IP and
user agent are recorded. The table is append-only by convention — no update
or delete path exists here.

---

## 5. Tests

* `apps/web/lib/club-member-writes.test.ts` — 41 unit tests over the pure
  validators (`parseCreateMemberBody`, `parseSuspendBody`, `parseRolesBody`,
  transition table, protected-role classification). No DB, no network.
* `packages/database/tests/member-write-route.test.ts` — 30 integration
  tests against `teambaze_test`: creation defaults and numbering, duplicates
  (`active`/`pending`/`suspended`), re-apply after `rejected`/`inactive`,
  club-scoped duplicate check, concurrent create and concurrent approve,
  approval stamps, illegal transitions, suspension reason in the audit row,
  reinstatement preserving roles, revoked-while-suspended stays revoked,
  cross-club ids → `not_found`, role escalation attempts (unknown,
  platform, `club_owner`, self-edit), `granted_by`, idempotent grants, audit
  contents, response loader scoping, user lookup.

Run:

```bash
cd packages/database && DATABASE_URL='postgresql://teambaze:test123@localhost:5432/teambaze_test' npx vitest run
cd apps/web && npx vitest run
```

Full database suite: **113 passed** (83 pre-existing + 30 new). Web suite:
**119 passed**. Both `tsc --noEmit` clean; `next build` succeeds.

### Live HTTP verification (port 3100, `teambaze_test`)

Exercised with temporary fixtures (seeded then deleted; no dev-database or
seed-file changes):

| Case | Result |
| --- | --- |
| No cookie | 401 |
| No membership in club | 403 |
| Missing `members.create` / `members.approve` / `roles.manage` | 403 |
| Create unknown email | 404 |
| Create with `status` / `clubId` in body | 400 with a per-field reason |
| Create | 201, `pending`, `VERIFYCLUB-0001`, `joinedAt: null` |
| Create duplicate | 409 with the existing membership id |
| Approve | 200, `active`, `approvedAt` + `joinedAt` set |
| Approve again | 409 with current status |
| Suspend (reason) / suspend again | 200 / 409 |
| Suspend while `pending` | 409 |
| Reinstate / reinstate again | 200 / 409 |
| Cross-club membership id | 404 |
| Malformed `membershipId` | 400 |
| Reason > 500 chars | 400 |
| Role grant / revoke | 200 with sorted role keys |
| Unknown role / `platform_admin` | 400 `invalid_role` |
| `club_owner` grant and revoke | 400 `protected_role` |
| Role edit on own membership | 403 |
| Grant + revoke same role, or empty body | 400 |
| Suspended member reading club resources | 403 → 200 after reinstatement |
| `audit_logs` rows | one per mutation, with old/new values and reason |

---

## 6. Deliberate follow-ups (not built)

1. **Registration applications → membership.** Signup creates
   `registration_applications`; this API creates memberships directly. The
   bridge between them is still missing.
2. **Notifications.** No email template exists for "added / approved /
   suspended". Delivery must never gate a mutation, and nothing here waits
   on it.
3. **Suspension reason column.** Lives only in audit metadata; a first-class
   column (with UI) is a schema change.
4. **Number prefix after a slug rename.** A club that renames keeps issuing
   numbers under its old prefix. Fixing it needs a `membership_prefix`
   column.
5. **Ownership transfer.** `club_owner` assignment/removal needs its own
   endpoint with its own authorisation story.
6. **Frontend.** None of these endpoints has UI yet.

---

## 7. Files

| File | Role |
| --- | --- |
| `packages/database/src/member-management.ts` | Data layer: creation, transitions, roles, response loader |
| `packages/database/src/audit.ts` | Transaction-aware audit writer (added this milestone) |
| `packages/database/src/index.ts` | Package exports |
| `apps/web/lib/club-member-writes.ts` | Pure payload validators, transition table, protected-role rule |
| `apps/web/lib/club-write-http.ts` | Body reader, request metadata, shared 400/404 helpers |
| `apps/web/app/api/clubs/[clubId]/members/route.ts` | `GET` (unchanged) + `POST` |
| `apps/web/app/api/clubs/[clubId]/members/[membershipId]/approve/route.ts` | `POST` |
| `apps/web/app/api/clubs/[clubId]/members/[membershipId]/suspend/route.ts` | `POST` |
| `apps/web/app/api/clubs/[clubId]/members/[membershipId]/reinstate/route.ts` | `POST` |
| `apps/web/app/api/clubs/[clubId]/members/[membershipId]/roles/route.ts` | `PATCH` |
| `apps/web/lib/club-member-writes.test.ts` | Validator unit tests |
| `packages/database/tests/member-write-route.test.ts` | Data-layer contract tests |
