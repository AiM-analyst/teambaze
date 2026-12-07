# TeamBaze — Milestone 3 Completion Report

**Date:** 2026-12-01  
**Scope:** Real Club Onboarding and Organisation Creation, with branding/media and club admin continuity.  
**Status:** Core journey implemented and verified over HTTP. Browser-pane walkthrough blocked by the local install; see limitations. Nothing committed or pushed.

## 1. What was implemented

### Database and migrations

- `packages/database/drizzle/0002_onboarding_branding.sql` adds nullable club fields for organisation type, short name, history, favicon/cover asset references, home venue, social profiles and onboarding draft progress. Existing logo URL, cover URL and colour columns remain the source of truth.
- `packages/database/drizzle/0003_onboarding_drafts.sql` adds a small user-scoped `onboarding_drafts` table for the choice made before a club exists.
- `packages/database/drizzle/0004_restore_active_membership_unique.sql` restores the partial unique index that prevents duplicate active memberships. This index had been dropped by a schema push during implementation; restoring it preserves the existing tenant-integrity rule.
- `packages/database/src/onboarding.ts` adds transactional helpers for club creation with owner membership and `club_owner`, pre-club and club draft persistence, review data, team creation, invitations, invitation acceptance, code-based joining and onboarding completion.

### APIs

- `GET /api/onboarding/state` — real user, draft, draft clubs, active clubs and pending invitations.
- `PATCH /api/onboarding/draft` — user-scoped pre-club choices.
- `POST /api/onboarding/clubs` — creates the tenant, active owner membership, `club_owner` role and audit rows in one transaction; sets the active club cookie.
- `GET/PATCH /api/clubs/:clubId/branding` — persists real branding fields and checks that media references belong to the club.
- `POST /api/clubs/:clubId/teams` — creates a real cricket team, audit row and draft progress marker.
- `GET/POST /api/clubs/:clubId/invitations` — lists and creates hashed, expiring staff invitations.
- `POST /api/invitations/:token/accept` and `POST /api/clubs/join` — acceptance/join create pending memberships without granting roles.
- `GET /api/onboarding/review` — reads actual saved club, teams, invitations and readiness flags.
- `POST /api/onboarding/launch` — verifies identity/ownership, completes onboarding and opens the real Club Admin dashboard.
- `GET/POST /api/clubs/:clubId/media`, `PATCH/DELETE /api/clubs/:clubId/media/:assetId` — upload/list/replace/remove club branding assets.
- `GET /api/media/local/[...key]` and `GET /api/media/club/:assetId` — development and authorised retrieval of stored media.
- Existing club profile, settings, members and team read APIs were preserved and reused.

### Storage

A new `@teambaze/storage` workspace implements an R2-compatible S3 Signature-V4 adapter using Node’s built-in crypto and fetch — no new npm dependency. Production requires `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` and `R2_PUBLIC_BASE_URL`; when `NODE_ENV=production` and these are absent, the adapter throws instead of silently falling back. A local-disk adapter is used only in development/testing and writes under `.data/media`; a memory adapter is used in unit tests.

Uploads enforce PNG/JPEG/WebP MIME and magic-byte signatures, a 5 MB limit, authorised club ownership, club-scoped object keys and public/club/private visibility. Failed database writes delete the newly uploaded object; failed replacement/deletion restores the previous metadata so records and files remain addressable.

### Onboarding UI

The previous demonstration components were removed (`DemoForm`, `ClubShell`, `OrgTypePicker`, `JoinModal`, `JoinTabs`). The welcome, org-type, club identity, branding, rosters, staff, review and join pages now render real client forms that call the APIs above. `OnboardingShell` now shows the real signed-in user. The visual classes and Figma-aligned styling are preserved.

## 2. Verification results

### Automated

- Full suite: **387 tests passed** across web (178), auth (64), database (134), notifications (10) and storage (1).
- Root typecheck: passed.
- `npx next build` in `apps/web`: passed.
- Database: `teambaze_test` only.
- No production data was modified. No commit or push was made.

### Live HTTP walkthrough against `teambaze_test`

A verified demo owner signed in and:

1. Saved organisation type `club` and created **Stakeholder Cricket Club** (`SCC`).
2. Received an active membership and `club_owner` role; review reported `identity: true`, `owner: true`.
3. Uploaded a 55-byte PNG through the media API and retrieved byte-identical content from the local adapter.
4. Saved branding colours/logo URL through the branding API.
5. Created a real cricket team “First XI” (age group `Senior`).
6. Created a staff invitation for `coach@scc.test` with the `coach` role.
7. Reviewed the saved club, team and invitation through the review API.
8. Launched into the real Club Admin workspace (`/overview`, HTTP 200).
9. Created a member from an existing account; the member started `pending`.
10. Approved the member through the existing Members API; status changed to `active`.
11. Confirmed an unrelated signed-in user received HTTP 403 from club Members and onboarding review APIs.
12. Restarted the application and confirmed the club, team, invitation and logo file persisted; the downloaded logo was byte-identical.

`Overview` and `Members` both returned HTTP 200 with the active club after launch.

## 3. Known limitations and blockers

1. **Browser-pane walkthrough blocked:** the in-app Browser preview is not enabled in this installation. A command-based preview configuration was attempted and rejected by the tool; URL attachment was also rejected. Verification used live HTTP requests, server-rendered responses, database inspection and a server restart instead. A manual browser walkthrough is still required for UI-level confirmation.
2. **R2 delivery not verified:** no R2 credentials are configured, so no claim is made that R2 accepted an object. Local persistent storage was used for the isolated development demonstration only; production does not fall back to it.
3. **Email**: an earlier verified Resend test showed provider acceptance for `delivered@resend.dev`. During this milestone, a signup to an unauthorised recipient returned `email_delivery_failed`; test accounts were marked verified inside `teambaze_test` for the journey. No verification rules were changed.
4. **Staff invitations** create pending memberships and display a shareable token link; a full email template and admin approval UI were not added because they were outside the time-boxed journey.
5. **Website configuration** remains outside this milestone; website publication is not automatic.
6. The seeded demo user and club are test fixtures in `teambaze_test`, not live application data.

## 4. Stakeholder demonstration state

The final test run truncates `teambaze_test`, so a clean demo owner was restored afterwards:

- Site: `http://localhost:3101`
- Email: `demo.owner@teambaze.test`
- Password: `CorrectHorse9!`
- Verified sign-in was confirmed; the app redirects to `/welcome`.

The full journey was verified over HTTP before the final test run and the demonstration account was restored afterwards. The in-app Browser pane remains unavailable, so the UI itself still needs a manual browser check.

## 5. Acceptance assessment

- Real club creation, ownership, owner permissions and audit: **verified**.
- Identity and settings persistence: **verified**.
- Resumable draft: **data layer verified by tests**; browser resume needs manual confirmation.
- Logo upload/retrieval and restart persistence: **verified with local adapter**.
- Cricket team creation: **verified**.
- Staff invitations: **API verified**.
- Review from actual records: **verified**.
- Launch to real dashboard: **verified**.
- Members create and manage: **verified**.
- Cross-club access rejection: **verified**.
- Production R2: **not verified — credentials absent**.
- Browser-level walkthrough: **blocked by install configuration**.
