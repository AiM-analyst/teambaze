# Milestone 3 — Real Club Onboarding and Organisation Creation (proposed)

**Status:** Proposed only. Awaiting approval. No code, schema or configuration changes have been made for this milestone.
**Depends on:** `docs/TEAMBAZE-PRODUCT-FUNCTIONALITY-AUDIT.md`.

## 1. Objective and scope

Turn the current `/welcome/*` demonstration into a real, persisted onboarding flow:

1. Account registration and email verification — **already functional**.
2. Welcome / onboarding gateway.
3. Create a club, join a club, or accept a genuine invitation.
4. Save club identity and settings.
5. Upload club branding assets and configure identity/website basics.
6. Create the first teams and squads.
7. Invite staff and record intended roles.
8. Review actual saved records and resume an incomplete draft.
9. Launch into the real Club Admin workspace. Website publication remains a separate explicit action.

Every screen must read and write PostgreSQL through permission-checked APIs. No `DemoForm`, `DemoBanner`, hardcoded identity, sample club or fake readiness state may remain in this flow.

### In scope

- Real, resumable club creation with owner membership and correct `club_owner` role.
- Organisation-type persistence or explicit removal of the step.
- Club identity/settings forms wired to the existing club APIs.
- Branding asset uploads through the planned R2-compatible storage layer (M4 foundation used by M3): logo/crest, cover, favicon and variants, stored as `media_assets` with club-scoped references.
- Basic website configuration draft saved to `club_websites` and `website_pages`; **not published**.
- Minimal real team creation so the roster step is not a demonstration.
- Real invitation creation and acceptance/request paths that **do not grant permissions by themselves**.
- DB-backed review page, resume support and launch action that sets the real active club.
- Authenticated guards, validation, loading/empty/error/success states, audit records, tests.

### Out of scope

- Full team/roster management (M5), staff invitation system (M6), full website editor/publication (M7), public website rendering (M8), fixtures/results integration (M9), finance/reports (M10), role workspaces and external AI (M11). The M3 storage work is the minimum required for onboarding branding and is expanded in M4.
- Internal League/Association module — explicitly excluded by the agreed architecture.
- Changes to auth security rules or email verification.
- Changes to production data, migrations beyond the small onboarding/branding fields described below, or any commit/push.

## 2. Architecture decisions applied

- One central SaaS application; a **club is the tenant**.
- `clubs`, `club_memberships`, `membership_roles`, `roles`, `permissions`, `teams`, `invitations`, `registration_codes` already provide the domain model.
- The initial owner is created transactionally by a dedicated onboarding operation. The member role-assignment endpoint stays protected against `club_owner` changes.
- Registration codes and invitations select a route into a club; they never attach privileged roles. Acceptance creates a pending membership/access request; a club administrator approves and assigns roles explicitly.
- All club APIs use `withClubAccess()` and query with the authorised `clubId`; client checks are display-only.
- Cricket is the first sport via `sports.primary_sport_id`; no separate league application or module.

## 3. Schema changes

### Required minimum

No new domain tables are required. Clubs, memberships, roles, teams and invitations already exist.

### Proposed small migrations

`packages/database/drizzle/0002_onboarding_fields.sql`:

```sql
ALTER TABLE clubs
  ADD COLUMN IF NOT EXISTS organisation_type varchar(32);
```

Allowed values stored server-side: `club`, `academy`, `franchise`. The current `league` option must be removed because the agreed architecture excludes a league module. If stakeholders prefer zero schema change, drop the organisation-type step entirely and do not pretend to save it; do not encode it in an unrelated field.

`packages/database/drizzle/0003_branding_fields.sql`:

```sql
ALTER TABLE clubs
  ADD COLUMN IF NOT EXISTS short_name varchar(64),
  ADD COLUMN IF NOT EXISTS history text,
  ADD COLUMN IF NOT EXISTS logo_variants jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS favicon_asset_id uuid REFERENCES media_assets(id),
  ADD COLUMN IF NOT EXISTS cover_asset_id uuid REFERENCES media_assets(id),
  ADD COLUMN IF NOT EXISTS home_venue_id uuid REFERENCES venues(id),
  ADD COLUMN IF NOT EXISTS social_profiles jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS onboarding_draft jsonb NOT NULL DEFAULT '{}'::jsonb;
```

This keeps a single source of truth: `logoUrl`/`coverImageUrl`/colour fields remain usable, and new asset/reference columns point to `media_assets` and `venues`. `onboarding_draft` stores step progress only; every completed step also writes its real domain row so users can leave and resume. If a separate draft table is preferred, it must still be club-scoped and audited. No `onboarding_completed_at` column is proposed initially: readiness can be derived from saved records.

## 4. API work

| API | Method | Permission / gate | Behaviour |
| --- | --- | --- | --- |
| `/api/onboarding/state` | GET | Authenticated, verified user | Returns central user summary, active club, existing active memberships, pending invitations and the saved draft progress. Generic/no data for unverified users. |
| `/api/onboarding/clubs` | POST | Authenticated, verified user | Transaction: validate payload with the existing `club-config.ts` rules; generate a unique slug; insert `clubs` with `clubStatus = "draft"`, `ownerUserId`, `organisationType`, `primarySportId`; insert active `club_memberships` row with generated membership number; attach `club_owner` role; write audit rows; set `tb_active_club`; return the saved club. Reject client-supplied `clubId`, `ownerUserId`, `membershipId` and role commands. |
| `/api/clubs/:clubId` and `/settings` | PATCH | `club.manage` | Existing APIs; onboarding forms call them for identity/settings. Extend validators for new branding fields; add audit writes for these updates. |
| `/api/clubs/:clubId/media` | GET, POST | `club.manage` | List club media and upload an image through the R2-compatible adapter. Validate MIME, size and club ownership; insert `media_assets`. |
| `/api/clubs/:clubId/media/:assetId` | PATCH, DELETE | `club.manage` | Replace/remove a branding asset and update club references atomically; never expose another tenant's object. |
| `/api/clubs/:clubId/branding` | PATCH | `club.manage` | Set logo/crest, variants, cover, favicon, colours, short name, history, social profiles and home venue from saved `media_assets` references. |
| `/api/clubs/:clubId/website` | GET, PATCH | `website.manage` | Create/update the draft `club_websites` record and homepage `website_pages` basics during onboarding. No publish action. |
| `/api/clubs/:clubId/teams` | POST | `teams.manage` | Minimal create-only operation for onboarding: validate name/slug/sport/age group; tenant-scoped insert into `teams`; audit. Full edit/archive lands in M5. |
| `/api/clubs/:clubId/invitations` | POST, GET | `invitations.manage` | Create hashed, expiring, single-use invitation with `intendedRole` and optional `intendedTeamId`; list invitations for the club. Never attach a role. |
| `/api/invitations/:token/lookup` | GET | Authenticated user | Look up a pending invitation by hash, without revealing other tenants' data. |
| `/api/invitations/:token/accept` | POST | Authenticated user whose normalized email matches | Consume invitation in a transaction, create a `pending` membership, audit. No role grant. |
| `/api/clubs/join` | POST | Authenticated user | Existing-user join by active registration code: create `pending` membership, record `registrationCodeId`, audit. No privileged role. |
| `/api/onboarding/review?clubId=` | GET | `club.view` | Return actual saved club profile/settings, `organisation_type`, teams and invitations, plus readiness flags. |
| `/api/onboarding/launch` | POST | `club.manage` | Verify readiness (club identity saved, owner membership active, at least no blocking errors), set `tb_active_club` only if membership is active, return `next: /overview`. |

## 5. Database helpers

Add `packages/database/src/onboarding.ts` and export from `packages/database/src/index.ts`:

- `createClubWithOwner(db, input)` — one transaction, rollback-safe, slug collision handling, audit writes.
- `getOnboardingState(db, userId)`.
- `getOnboardingReview(db, clubId)`.
- `createClubTeam(db, input)` — tenant-scoped, minimal create-only.
- `createClubInvitation(db, input)` — hashed token, expiry, status.
- `acceptClubInvitation(db, input)` — transactional, email match, single-use, pending membership only.
- `joinClubWithCode(db, input)` — hashed code lookup, pending membership only, no role grant.

Reuse `resolvePermissions`, `requireActiveMembership`, `writeAuditLog`, `findUserByEmail`, `membershipPrefix` and `formatMembershipNumber` rather than duplicating logic.

## 6. Frontend and file changes

| File | Change |
| --- | --- |
| `apps/web/app/welcome/page.tsx` | Server guard (session + verified email); render real user, memberships and invitations; remove hardcoded identity/invitation. |
| `apps/web/components/onboarding/WelcomeGateway.tsx` | New client component for create/join/accept actions with loading, empty, error and success states. |
| `apps/web/app/welcome/org-type/OrgTypePicker.tsx` | Replace `DemoForm` with a real controlled selection; remove `league`; carry choice into club creation. |
| `apps/web/app/welcome/club/page.tsx` | Real club identity form; call `POST /api/onboarding/clubs` then existing PATCH APIs. Persist progress for resume. |
| `apps/web/app/welcome/club/branding/page.tsx` | New step: upload/preview/replace/remove logo, variants, cover and favicon; save colours and social/home-ground details through branding APIs. |
| `apps/web/app/welcome/club/website/page.tsx` | New step: configure draft website identity/homepage basics and media references; explicitly state that publication happens later. |
| `apps/web/app/welcome/club/rosters/page.tsx` | Real team creation form backed by `POST /api/clubs/:clubId/teams`; list saved teams. |
| `apps/web/app/welcome/club/staff/page.tsx` | Real invitation form; list saved invitations; show hashed-token link copy and expiry; no role grant. |
| `apps/web/app/welcome/club/review/page.tsx` | Fetch `GET /api/onboarding/review`; render actual saved records and readiness. |
| `apps/web/app/welcome/club/ClubShell.tsx` | Accept real `clubId` and saved progress; remove demo navigation label. |
| `apps/web/app/welcome/join/*` | Replace `DemoForm` instances with invite lookup/accept and join-by-code forms. |
| `apps/web/components/onboarding/OnboardingForm.tsx` | New shared client form primitive with validation/messages; `DemoForm` remains only for non-M3 demo pages until their own milestones. |
| `apps/web/lib/onboarding-api.ts` | Typed API client for all new endpoints; server-provided club id only. |
| `apps/web/lib/onboarding-validation.ts` | Pure validators for org type, club payload, invitation role, team payload; unit tested. |
| `apps/web/app/api/onboarding/*`, `apps/web/app/api/invitations/*`, `apps/web/app/api/clubs/join` | New route handlers using `withClubAccess`/session guards as appropriate. |
| `packages/database/tests/onboarding.test.ts` | Integration tests for transactional club creation and invitation/code safety. |
| `docs/*` | Update milestone completion report after implementation. |

## 7. Validation and security rules

- Verify email before onboarding writes; reuse sign-in's verification gate.
- No client-supplied club id, owner id, membership id, status, membership number, role assignment or audit fields.
- Validate name, slug, country code, timezone, currency, colour, URLs, emails and lengths with the existing pure validators.
- Generate unique slugs server-side; on collision, suffix deterministically and retry the transaction.
- Branding uploads use server-only storage credentials, deterministic club-scoped keys, an image allow-list (PNG/JPEG/WebP/SVG only where safe), maximum file size, thumbnails/optimisation, and public/club/private visibility. Private media is never returned by public website endpoints.
- Public website records are not published during onboarding; `website.publish` remains an explicit later action. Domain verification checks DNS ownership and never grants access.
- `club_owner` may only be attached by the creation transaction; never through invitation acceptance, registration code or role-assignment API.
- Invitation tokens and registration codes are hashed at rest, expire, and are single-use/usage-limited.
- Every onboarding mutation writes `audit_logs` with actor, club, action and resource ids.
- All club-scoped reads/writes filter by the authorised `clubId`; cross-club ids return 404/403.

## 8. Tests and verification

1. **Unit:** `onboarding-validation.test.ts`, slug generation, org-type allow-list, invitation role rules.
2. **Database integration (`teambaze_test`):** owner club creation creates exactly one active membership and `club_owner` role; rollback on failure; duplicate slug; invite token single-use/email match; registration code creates pending membership with no roles; cross-tenant reads fail.
3. **API/HTTP live sequence:** signup → verify → sign-in → welcome state → create club → identity/settings PATCH → team create → invitation create → review GET → launch; inspect PostgreSQL rows and `audit_logs` after each step.
4. **Failure paths:** unverified user, duplicate slug, invalid country/timezone/currency, mismatched invite email, expired/consumed token, cross-club membership, permission denial. Confirm UI messages are specific and no fake data is shown.
5. **Full checks:** root `npm test`, `npm run typecheck`, `npx next build`.
6. **Browser-level:** complete the flow in a real browser against `teambaze_test`, checking loading, empty, error and success states. The in-app Browser pane could not attach in this environment, so an external browser or Playwright run is required; record the limitation if unavailable.

## 9. Acceptance criteria

- A newly verified account can create a club and lands with an active owner membership and `club_owner` role in PostgreSQL.
- `/welcome` shows that account's real data, not `ahmed.director@apexacademy.org`.
- Onboarding progress can be resumed after leaving and returning.
- Identity/settings, branding assets, team, invitation and draft website configuration steps persist and retrieve records from PostgreSQL.
- Image uploads are club-scoped, validated, previewable, replaceable and removable; references are shared by admin/member/invitation surfaces.
- Review page shows only saved records; launch opens `/overview` for the created club with no DemoBanner. Nothing is publicly published by launch.
- Joining by code or accepting an invitation creates a pending membership and grants no roles/permissions.
- All server permission and tenant-isolation checks pass; audit rows exist for mutations.
- No demo data appears in the onboarding flow; no other milestone is implemented in this change.

## 10. Approval gate

Per the implementation controls, work starts only after this plan and the audit are approved for M3. The next step after approval is a focused inspection of the exact files above, followed by implementation in this order: schema helper → APIs → validation tests → onboarding UI → integration tests → verification.
