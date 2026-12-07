# TeamBaze — Product-Wide Functionality Audit

**Date:** 2026-12-01
**Type:** Inspection and planning only. No application code, schema, migration or configuration was changed.
**Method:** Repository-wide search for routes, API handlers, demo markers, forms, buttons and database access, followed by targeted reads of the relevant route, component, validation and schema files.

## Classification key

1. **Fully functional** — database-connected, permission-checked, real create/read/update flow.
2. **Partially functional** — real backend exists for part of the screen; the rest is static or demo.
3. **UI-only / demonstration** — static sample data, `DemoBanner`/`DemoForm`, or non-submitting controls.
4. **Not implemented** — no route or no operational backend/UI.
5. **Requires external integration** — provider/configuration outside this repository is needed.

## Executive summary

- Authentication is substantially real: signup, email verification, resend, sign-in, password recovery, MFA and session management all have API routes backed by PostgreSQL and Resend. Google OAuth is coded but unavailable without provider credentials (class 5).
- The Club Admin dashboard's **Overview** and **Members** pages are real and database-connected (class 1).
- **Settings** is partial: MFA is real; club profile and role directory are hardcoded demo copy even though `GET/PATCH /api/clubs/:clubId` and `/settings` already exist (class 2).
- **All onboarding routes are demonstrations** (class 3). They use `DemoForm`, which calls `preventDefault()` and posts nowhere. `/welcome` even displays a hardcoded signed-in identity and invitation. `/welcome/club/review` shows hardcoded club records and routes "launch" to `/overview` without creating anything.
- Nine dashboard areas — Ask AI, Calendar, Fixtures, Payments, Reports, Seasons, Teams, Website, and the profile/roles parts of Settings — are UI-only with sample figures and `DemoBanner` (class 3).
- `/entry-points` is still an illustrative explainer whose copy says authentication is "not implemented" and whose links open the demo workspace (class 3).
- There is **no club-creation API**, no team-write API, no invitation send/accept/revoke API, and no APIs for fixtures, training/calendar, finance, reports or website content. The database already contains most of the tables these flows need.
- Coach, member and league navigation groups are stubs pointing at `/overview`; no separate role workspaces exist. The league navigation conflicts with the agreed "no internal League/Association module" decision and should be removed from the product IA, not built out.

## Architecture alignment

Reviewing `docs/IMPLEMENTATION-MASTER-PROMPT.md`, `docs/SPORTS-DATA-INTEGRATION-ARCHITECTURE.md`, `packages/database/src/schema/clubs.ts` and the existing RBAC code confirms:

- TeamBaze is one central multi-tenant SaaS application. A **club is the tenant**; every operational table carries `club_id`.
- Users are central accounts. Club access comes from `club_memberships`, with roles attached through `membership_roles` and permission grants/denials resolved from `role_permissions` and `permission_overrides`.
- Cricket is the first sport; `sports` is seeded and `clubs.primary_sport_id` exists. Multi-sport support is a schema capability, not a reason to build separate applications.
- No internal League/Association management module. The current `/welcome/org-type` option "league" and `LEAGUE_ADMIN_NAV` are inconsistent with this decision.
- Registration codes and invitations must route people into a club; they must never independently grant permissions. Today registration codes only attach `registrationCodeId` to a user at signup, and no invitation acceptance endpoint exists — which is the safe starting point.
- Authorization is already centralised in `requireClubAccess()` (`apps/web/lib/auth.ts`) and `withClubAccess()` (`apps/web/lib/club-route.ts`); deny-wins resolution lives in `packages/database/src/permissions.ts`. The unused `packages/permissions` package still contains a `requirePermission()` that throws "not implemented" and must not be mistaken for the live RBAC implementation.

## Complete route inventory

### Public, authentication and onboarding

| Route | Class | Current behaviour | Existing backend | Database tables | Permissions | What must change |
| --- | --- | --- | --- | --- | --- | --- |
| `/` | 1 | Marketing landing page; "Get Started" opens `/sign-up`, which links to `/sign-in`. | None needed. | — | — | None for core flow. |
| `/sign-in` | 1 / 5 | Posts to `/api/auth/signin`; MFA challenge; redirects to `/overview` or `/welcome`. Google button is present but disabled by config. | `POST /api/auth/signin`, `/api/auth/mfa/verify`, `/api/auth/google/start` | `users`, `sessions`, `login_security_events` | Email verified; MFA when enabled | Provide Google OAuth credentials only if social sign-in is in scope. |
| `/sign-up` | 1 / 5 | Posts to `/api/auth/signup`; public account types only; sends verification email; registration-code path attaches a code id. | `POST /api/auth/signup` | `users`, `verification_tokens`, `registration_codes`, `audit_logs` | None (public); no privileged role at signup | None for core flow. |
| `/verify-email` | 1 | OTP + link verification, resend cooldown, change-email, explicit delivery feedback. | `/api/auth/verify`, `/verify/resend`, `/verify/change-email` | `users`, `verification_tokens`, `audit_logs` | Session/email proof | None. |
| `/forgot-password` | 1 | Posts to `/api/auth/password/forgot`; generic response. | `POST /api/auth/password/forgot` | `users`, `password_resets`, `email_delivery_logs` | None (public) | None. |
| `/reset-password` | 1 | Posts to `/api/auth/password/reset`. | `POST /api/auth/password/reset` | `users`, `password_resets`, `sessions`, `audit_logs` | Reset token | None. |
| `/entry-points` | 3 | Explainer with `DemoBanner`; copy says authentication is illustrative and links to the demo workspace. | None | — | — | Replace with real post-sign-in routing or remove from the product flow. |
| `/welcome` | 3 | Hardcoded "ahmed.director@apexacademy.org", hardcoded invitation, `DemoForm` cards; no auth guard or membership lookup. | None | `users`, `club_memberships`, `invitations` would be needed | Authenticated user required | Fetch real user, real invitations and real memberships; offer create/join/accept paths. |
| `/welcome/org-type` | 3 | `DemoForm`; selection saves nothing; includes "league" despite no league module. | None | Proposed `clubs.organisation_type` | Authenticated user | Persist the choice with club creation; restrict options to club/academy/franchise. |
| `/welcome/join` and `JoinModal.tsx` | 3 | Six `DemoForm` instances: code entry, invite link, directory search, access requests, re-issuance. No lookups. | None; signup only consumes registration codes | `invitations`, `registration_codes`, `registration_applications`, `club_memberships` | Authenticated user; explicit club approval | Add invitation lookup/accept and existing-user join-by-code APIs; never attach roles from a code alone. |
| `/welcome/club` | 3 | `DemoForm` with `defaultValue="Apex Athletic Club"`; no persistence. | None | `clubs` | Authenticated owner | POST create-club transaction: club row + active owner membership + `club_owner` role + audit + cookie. |
| `/welcome/club/rosters` | 3 | "Add discipline (demo)" `DemoForm`; no teams saved. | `GET /api/clubs/:clubId/teams` exists but is not used | `teams`, `team_memberships`, `sports` | `teams.manage` | Add team create/update/archive APIs and connect the form. |
| `/welcome/club/staff` | 3 | "Invite staff (demo)" `DemoForm`; hint says no invite is sent. | None | `invitations`, `roles`, `users` | `invitations.manage`, `roles.manage` | Add invitation create/list/revoke; hashed single-use token, expiry and intended role only. |
| `/welcome/club/review` | 3 | Hardcoded club, director, disciplines and readiness table; "Launch demo workspace" routes to `/overview`. | None | `clubs`, `teams`, `invitations`, `membership_roles` | `club.view` | Aggregate saved records from DB; validate readiness; launch sets active club cookie and opens the real workspace. |

### Club Admin dashboard

| Route | Class | Current behaviour | Existing backend | Database tables | Permissions | What must change |
| --- | --- | --- | --- | --- | --- | --- |
| `/overview` | 1 | Real metrics, counts, activity and links from `getClubDashboardData()`. No `DemoBanner`. | DB accessor, no dedicated HTTP API needed for server-rendered page | `clubs`, `club_memberships`, `teams`, `fixtures`, `audit_logs` | Active club membership | None. |
| `/members` | 1 | Real list, filters, search, pagination, details, creation, status actions, roles; loading/empty/error states. | Full member API suite | `club_memberships`, `users`, `membership_roles`, `roles` | `members.view/create/approve/suspend`, `roles.manage` | None. |
| `/settings` | 2 | Security/MFA tab is real (`MfaEnrollment`); Club Profile and Roles tabs are hardcoded "read-only demo". | `GET/PATCH /api/clubs/:clubId` and `/settings` exist, unused by this page | `clubs`, `users`, `roles`, `permissions`, `membership_roles` | `club.view`, `club.manage` for edits | Connect profile/settings forms to existing APIs; replace role directory with DB-backed role list; audit writes. |
| `/teams` | 3 | `DemoBanner` plus hardcoded squads. | `GET /api/clubs/:clubId/teams` exists | `teams`, `team_memberships`, `sports` | `teams.view`, `teams.manage` | Build create/edit/archive APIs and connect UI; enforce tenant scoping. |
| `/fixtures` | 3 | `DemoBanner`, sample rows, sample medical alert. | None | `fixtures`, `venues`, `teams`, `competition_*` | `fixtures.view`, `fixtures.manage` | Add fixture CRUD, result recording and validation; cricket-specific detail per architecture doc. |
| `/calendar` | 3 | `DemoBanner`, sample facility clash. | None | `training_sessions`, `attendance_records`, `fixtures` | `training.manage`, `attendance.manage`, `fixtures.view` | Add training/attendance APIs and calendar aggregation. |
| `/seasons` | 3 | `DemoBanner`, sample season ranges. | None | `seasons` | `club.view` or `fixtures.view` | Add season CRUD API and connect UI. |
| `/payments` | 3 | `DemoBanner`, sample transactions and outstanding figures. | None | `financial_categories`, `invoices`, `invoice_items`, `payments`, `payment_allocations`, `financial_transactions`, `payment_plans` | `finance.view`, `finance.manage` | Add finance APIs, real ledger views, reconciliation and audit. Do not use seed figures as live data. |
| `/reports` | 3 | `DemoBanner`, sample report rows. | None | Finance, membership, fixture and attendance tables | `reports.view` | Define report queries, aggregation API and export behaviour. |
| `/website` | 3 | `DemoBanner`, sample page list and tagline. | None | `club_websites`, `website_pages`, `website_page_versions`, `website_navigation`, `website_domains`, `website_publications` | `website.view/manage/publish` | Add website CRUD and publish APIs; connect editor. |
| `/ask-ai` | 3 / 5 | `DemoBanner`, sample conversation. | None | — | No platform permission defined | Requires an external AI provider and a new permission; do not present as operational until integrated. |

### Other role workspaces

| Surface | Class | Current behaviour | Existing backend | What must change |
| --- | --- | --- | --- | --- |
| Coach navigation (`COACH_NAV`) | 4 | Stub links all point to `/overview`; no dedicated routes. | Shared member/team/fixture APIs partially available | Build role-specific pages after club-admin flows; gate by real permissions. |
| Member navigation (`MEMBER_NAV`) | 4 | Stub links all point to `/overview`. | Shared APIs partially available | Same as above. |
| League admin navigation | 4 / conflict | Stub group exists in `nav-config.ts`; no routes. | None | Remove from product IA unless the agreed architecture changes; do not implement an internal league module. |

## Existing API inventory

| API | Methods | Permission gate | Status |
| --- | --- | --- | --- |
| `/api/auth/*` | POST/GET | Session or public proof | Real; Google requires external config. |
| `/api/clubs/switch` | POST | Active membership re-resolution | Real. |
| `/api/clubs/[clubId]` | GET, PATCH | `club.view`, `club.manage` | Real profile API; not used by Settings page. |
| `/api/clubs/[clubId]/settings` | GET, PATCH | `club.view`, `club.manage` | Real settings API; not used by Settings page. |
| `/api/clubs/[clubId]/teams` | GET | `teams.view` | Real read-only endpoint; no write API. |
| `/api/clubs/[clubId]/members*` | GET, POST, approve/suspend/reinstate, roles GET/PATCH | `members.*`, `roles.manage` | Real and verified. |
| `/api/onboarding/*` | — | — | Missing. |
| `/api/invitations/*` | — | — | Missing. |
| Fixtures, calendar, seasons, finance, reports, website | — | — | Missing. |

## Backend and database dependencies

Available tables (from `packages/database/src/schema`): `users`, `sessions`, `external_identities`, `verification_tokens`, `password_resets`, `mfa_recovery_codes`, `login_security_events`, `clubs`, `sports`, `club_memberships`, `roles`, `permissions`, `role_permissions`, `membership_roles`, `permission_overrides`, `platform_admins`, `teams`, `team_memberships`, `player_profiles`, `parent_guardian_relationships`, `staff_profiles`, `invitations`, `registration_codes`, `registration_applications`, `fixtures`, `venues`, `competitions`, `competition_entries`, `competition_stages`, `training_sessions`, `attendance_records`, `financial_categories`, `invoices`, `invoice_items`, `payments`, `payment_allocations`, `payment_plans`, `sponsorships`, `donations`, `refunds`, `financial_transactions`, `club_websites`, `website_pages`, `website_page_versions`, `website_navigation`, `website_domains`, `website_publications`, `website_themes`, `media_assets`, `notifications`, `notification_preferences`, `email_delivery_logs`, `audit_logs`.

Key observations:

- Most operational tables already exist; early milestones should add **transaction helpers and HTTP APIs**, not broad schema changes.
- No club-creation helper exists in production code; test helpers are not usable by the app.
- No `organisation_type` or onboarding-completion column exists on `clubs`. Persisting the org-type step needs a small migration or removal of that step.
- `clubs.slug` is unique; creation needs server-side slug generation and uniqueness handling.
- `club_owner` is protected in member role assignment; creation of the initial owner membership must be a dedicated transactional operation, not a role-assignment endpoint call.
- Club profile/settings PATCH routes currently have no audit write; new write APIs should record `audit_logs`.

## Permission map

Seeded permission keys include `club.view`, `club.manage`, `members.view/create/approve/suspend`, `teams.view/manage`, `fixtures.view/manage`, `training.manage`, `attendance.manage`, `finance.view/manage`, `website.view/manage/publish`, `reports.view`, `invitations.manage`, `roles.manage`. Roles are seeded with `club_owner` holding all permissions and `club_admin` holding the management set; fans/players/parents hold read-only keys.

Rules to preserve:

- Deny overrides win over role grants (`resolvePermissions`).
- Server-side `withClubAccess()` gates every club API; client gating is display-only.
- `club_owner` cannot be granted/revoked through member role APIs.
- Invitations and registration codes must not attach privileged roles by themselves; acceptance creates membership/access request and an administrator approves and assigns roles explicitly.

## Remaining demo inventory

- **10 `DemoBanner` usages:** Ask AI, Calendar, Fixtures, Payments, Reports, Seasons, Settings, Teams, Website, Entry points.
- **14 `DemoForm` usages:** Welcome gateway (2), org-type (1), join flow (7), club identity (1), rosters (1), staff (1), ClubShell navigation (1).
- **Hardcoded identities/data:** `ahmed.director@apexacademy.org` on `/welcome` and `/welcome/club/review`; `admin@apexathletics.org` on `/settings`; Apex club names and sample finances/rosters across demo pages.
- **Dead controls:** Topbar search input has no handler; coach/member/league nav links all point to `/overview`; "Launch demo workspace" creates nothing.
- **Legacy code:** `packages/permissions/src/index.ts` exports an unimplemented `requirePermission()` and is unused; do not use it for new work.
- **Seed data:** `packages/database/src/seed/index.ts` is development-only and clearly marked; it must remain isolated from live UI paths.

## Additional mandatory scope — Club Branding, Media and Website Management

### A. Club identity and branding audit

The `clubs` table already stores `name`, `description`, `logoUrl`, `coverImageUrl`, `primaryColour`, `secondaryColour`, `contactEmail`, `contactPhone`, `websiteUrl`, `address`, `city`, `state`, `country`, `timezone`, `currency`, `primarySportId` and `clubStatus`. The existing profile/settings APIs can write most of these fields. They are **not used** by the current UI, so the user cannot edit real club identity from the dashboard or onboarding.

Missing branding fields: short name/short code, alternative logo variants, favicon, social media profiles, explicit home-ground reference and history field. `venues` can model a home ground, but no field links a club to its primary/home venue. `description` can hold history, but the UI must separate these concepts if required.

`media_assets` already registers club-scoped file references (`clubId`, `uploadedBy`, `storageProvider`, `objectKey`, `fileName`, `mimeType`, `fileSize`, `visibility`) with `public | club | private` visibility. There is **no storage adapter**, upload API, presigned URL flow, image pipeline, media library UI, branding assignment API or deletion/replacement implementation anywhere in `apps/web` or `packages`. R2-compatible object storage is a documented architectural decision (`docs/IMPLEMENTATION-MASTER-PROMPT.md`, `docs/DATABASE.md`), not working infrastructure.

Required functional scope: logo/crest, alternative variants, cover/banner, favicon, brand colours, name/short name, description/history, contact information, location/home ground and social profiles. The owner must upload, preview, replace and remove assets through APIs that write `media_assets` and update the club's public branding references. Those references must be the single source used by Club Admin, the public website, member-facing pages and invitations.

Classification: **class 2** for schema/API foundations that exist but are unused; **class 4** for uploads, media management, favicon/variants/social/home-ground support and cross-surface branding propagation.

### B. Website Management module audit

`apps/web/app/(dashboard)/website/page.tsx` is entirely static: `DemoBanner`, six hardcoded Figma page names, a fake domain/CDN/SSL badge, a sample tagline, and a design card explicitly marked “Demo — no editor”. No form submits, no record is read and no API is called. Classification: **class 3** for the whole visible module.

Structured tables exist for much of the intended model:

| Capability | Database support | API/UI status | Classification |
| --- | --- | --- | --- |
| Website overview and publishing status | `club_websites.publication_status`, `website_publications.snapshot` | No website API; static page | 4 |
| Branding and design settings | `club_websites.theme_config`; club logo/colours fields | No API/UI | 4 |
| Homepage editor | `website_pages`, versioned JSONB blocks | No API/UI | 4 |
| Page create/edit/archive/publish | `website_pages.published`, `sortOrder`; `website_page_versions`; no archive field | No API/UI | 3 UI / 4 backend |
| Navigation/menu management | `website_navigation` | No API/UI | 4 |
| News and announcements | **No news/announcement table** | No API/UI | 4 |
| Team and squad presentation | `teams`, `team_memberships` | Read-only teams API exists; no publication controls | 2 data / 4 website |
| Player profiles with privacy | `playerProfiles` contains number/position/DOB/emergency reference; no publication flags | No API/UI; must expose only explicitly publishable fields | 4 |
| Fixtures/results/standings | `fixtures`, `competitions`, `competition_entries`, `competition_stages`; standings config JSONB | No website publication API | 2 data / 4 website |
| Gallery and media | `media_assets` registry only | No storage/upload/gallery API | 4 |
| Contact page and enquiries | Website page blocks possible; **no enquiry table** | No API/UI | 4 |
| SEO metadata | `club_websites.seo_defaults`, `website_pages.seo_metadata` | No API/UI | 4 |
| Custom domain verification | `website_domains` with pending/verified/failed | No DNS verification API or routing | 4 |
| Preview / draft / publish / unpublish / history | publication status, page versions and snapshots | No API/UI | 4 |

Public rendering routes are also **not implemented**. A website preview or public URL must resolve a verified domain/subdomain to the same club tenant and render only published records.

### C. Shared data architecture

There is currently no public website renderer, so nothing duplicates club data — but there is also nothing sharing it operationally. The intended design must use the same `clubs` row for the logo, colours, name, contact details and social links; the same `teams`/`teamMemberships` records for published squads; the same `fixtures`/results for fixtures pages; and `mediaAssets` with `visibility = "public"` for gallery assets. News, enquiries and player publication flags need new tables/columns. Publication should be an explicit projection/allow-list, never a second manually maintained copy of club data.

Privacy rules: `users.email`, `players.dateOfBirth`, emergency-contact references, private documents and non-public media must never reach public endpoints. Public player profiles require an explicit publication permission/flag and a minimal field set. Private media uses `visibility = "private"` and `club`; public website assets use `visibility = "public"` only after authorization and validation.

### D. Storage and security requirements

The R2-compatible design must include: server-only credentials; presigned PUT/GET or server-mediated upload; MIME allow-list for images; maximum file size; image optimisation and generated thumbnails; deterministic club-scoped object keys; media rows tied to `clubId` and `uploadedBy`; public/club/private visibility enforced on retrieval; safe replacement that keeps the old object until the new reference commits; deletion that removes references and scheduled object cleanup; audit rows for upload/replace/remove; and tenant-scoped lookups that return 404 for another club. Custom-domain verification must check DNS ownership before marking `website_domains.verified`; a domain supplies context only and never grants authorization. Publishing and website writes require `website.manage`/`website.publish`.

### E. Updated onboarding scope

Milestone 3 must include a resumable draft for: club identity → branding asset uploads → settings → teams → invitations → website configuration. Each step writes to PostgreSQL immediately; the review screen reads those records. Users may leave and resume. Website publication is a separate explicit action after review and must use `website.publish`; creating a club must not automatically publish a site.

### F. Updated roadmap

The milestone sequence becomes:

1. **M3 — Club Onboarding and Identity** (resumable draft, club creation, owner membership, identity/settings).
2. **M4 — Branding and Media Uploads** (R2 adapter, upload/replace/delete, brand references across surfaces, favicon/variants/social/home ground).
3. **M5 — Teams and Squads** (full CRUD/rosters, publication flags).
4. **M6 — Staff Invitations and Access** (real hashed invitations, join-by-code, approval-based roles).
5. **M7 — Website Management and Publishing** (editor, pages, navigation, news, SEO, media gallery, preview, versions, publish/unpublish, custom domain verification).
6. **M8 — Public Club Website** (domain/subdomain rendering from published records; privacy-filtered teams/players/fixtures/media/contact).
7. **M9 — Fixtures and Results Integration** (real fixture CRUD/results and publication into website/calendar).
8. **M10 — Finance and Reports**.
9. **M11 — Role Workspaces and external AI** (no League module).

Dependencies: M4 supplies branding references required by M7/M8; M5 supplies published teams; M9 supplies fixtures/results; M6 supplies staff access. Do not expose a website capability before its underlying records and publication controls exist.

## Recommended implementation milestones

| # | Milestone | Outcome | Depends on |
| --- | --- | --- | --- |
| M3 | Club Onboarding and Identity | Resumable draft, persisted club, owner membership, identity/settings. | Auth, clubs schema, RBAC. |
| M4 | Branding and Media Uploads | R2 adapter, secure upload/replace/delete, brand fields and consistent references. | M3. |
| M5 | Teams and Squads | Team/roster CRUD and publication flags. | M3. |
| M6 | Staff Invitations and Access | Hashed invitations, join-by-code, approval-based roles. | M3, M5 for team invitations. |
| M7 | Website Management and Publishing | Editor, pages, navigation, news, SEO, media, preview, versions, publish/unpublish, domains. | M3–M6. |
| M8 | Public Club Website | Render published records from the shared database with privacy filtering. | M4, M5, M7; M9 for fixtures if included. |
| M9 | Fixtures and Results Integration | Real fixture CRUD/results and publication into website/calendar. | M5. |
| M10 | Finance and Reports | Real financial records and reports. | M3 tenant context. |
| M11 | Role Workspaces and AI | Real coach/member pages; no League module; AI only with provider/permission. | M5–M10. |

## Dependencies and blockers

1. **Primary blocker:** no club creation API or transactional helper. Until it exists, `/welcome` cannot create a tenant.
2. **Organisation type** has no storage. Decide to add a small nullable column or drop/merge the step; the "league" option must be removed.
3. **Invitation acceptance** has no API. Keep registration codes/invitations non-authorising while building the approval flow.
4. **Team writes** have no API; onboarding rosters cannot be real until M5 or a minimal create-only subset inside M3.
5. **Browser-level testing** is constrained in this environment: the in-app Browser pane could not attach to a local server. Plan for an external browser/Playwright check in the milestone acceptance criteria.
6. **Resend** is now configured and API acceptance was verified; final inbox delivery still requires recipient confirmation.
7. **External integrations** (Google OAuth, AI provider, cricket data providers) remain class 5 and must not be presented as operational.

## Delivery order

Start with M3 only. It creates the tenant, owner membership and active club context. M4 follows with storage/branding because M7/M8 depend on a single set of brand references. M5 and M6 create the real teams and access data the website publishes. M7 builds the management module, M8 renders the public site from published records, and M9 feeds real fixtures/results into it. Finance/reports and role/AI work remain later milestones.

No code changes were made during this audit. See `docs/TEAMBAZE-MILESTONE-3-ONBOARDING-PLAN.md` for the proposed detailed implementation plan.
