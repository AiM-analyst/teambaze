# TeamBaze --- Claude Code Project Handover

**Purpose:** Transfer the current product direction, implementation
history, technical constraints, known issues and next actions to Claude
Code so work can continue without repeating discovery or damaging
existing work.

**Prepared:** 3 December 2026\
**Repository:** `https://github.com/AiM-analyst/teambaze`\
**Local project path previously used:** `/Users/mac/Desktop/teambaze`\
**Product tagline:** *Everything Behind the Game.*

------------------------------------------------------------------------

## 1. Instructions to Claude --- Read This First

You are continuing an existing project. Do not treat this as a
greenfield build.

1.  Inspect the repository and current working tree before making
    changes.
2.  Read the project documentation and the milestone reports listed
    below.
3.  Preserve all existing uncommitted work. Never reset, stash, revert
    or discard unrelated changes.
4.  Do not assume the branch, commit, running port, database contents or
    current implementation status is unchanged. Verify these locally.
5.  Do not run destructive tests, seed scripts, migrations or database
    cleanup against a database currently being used for a live
    demonstration.
6.  Automated tests must use `teambaze_test` or another explicitly
    isolated test database. Verify the actual connection target before
    running them.
7.  Never run `docker compose down -v`.
8.  Do not commit or push unless explicitly instructed.
9.  Do not claim a feature is complete because a route or UI exists.
    Verify the actual workflow, persistence, permissions and error
    handling.
10. Do not invent demo data in operational screens. Demo fixtures may
    exist only in isolated test/demo contexts and must be clearly
    identified.
11. Do not claim Cloudflare R2 is working until real credentials are
    configured and an actual upload/retrieval test succeeds.
12. Work in small, approved milestones. Inspect and propose a plan
    before broad implementation.

**Primary product priority:** Finish the Club Admin experience.
Individual role workspaces come afterwards.

------------------------------------------------------------------------

## 2. Product Vision and Agreed Scope

TeamBaze is one central SaaS application for sports club operations,
initially focused on cricket.

It uses one shared codebase, backend, database, identity/authentication
system and permission engine. Club data must be isolated by club
membership and server-side authorisation.

### In scope now --- Club Admin only

-   Authentication and account verification.
-   Club onboarding and organisation creation.
-   Club identity, settings and branding.
-   Club logo/crest, cover/banner and other media uploads.
-   Cricket team and squad configuration.
-   Members and membership approvals.
-   Staff invitations and role/access management.
-   Club Admin dashboard and operational overview.
-   Website Management as a Club Admin module.
-   Fixtures, calendar and club operational settings as subsequent Club
    Admin work.

### Explicitly deferred

Do not build these now:

-   Coach workspace.
-   Player workspace.
-   Parent/Guardian workspace.
-   Fan/Supporter workspace.
-   General Member workspace.
-   Separate role-specific applications.
-   Internal League/Association management module.

Cricket is the initial sport. Do not introduce an internal league
module. External cricket-data provider integration is deferred until the
stakeholder identifies the provider and requirements.

### Two product entry points

1.  **Central TeamBaze portal:** club owners/admins register, sign in,
    create or claim clubs, configure the club and manage access.
2.  **Club website/custom domain:** a public-facing club presence
    managed from the Club Admin Website Management module.

Both use the same underlying club records. A club domain provides tenant
context, never authorisation. Do not assume cookies are shared across
unrelated domains.

------------------------------------------------------------------------

## 3. Brand and Design Direction

-   Midnight Navy: `#0B1220`
-   Signal Teal: `#29D9B2`
-   Electric Periwinkle: `#8295FF`
-   Ivory Mist: `#F6F8FC`
-   Slate: `#64748B`
-   Border Grey: `#E2E8F0`
-   Headings: Space Grotesk
-   Body: Inter
-   Brand mode: light
-   Tagline: "Everything Behind the Game."

Figma design:
`https://www.figma.com/design/bCvNDdUVfhF7vcXGW1OhwF/Team-Baze-Design?node-id=0-1&t=ZgBP5Z09Vcm4G447-1`

Preserve existing landing, sign-in and sign-up designs. Preserve the
existing Club Admin sidebar/topbar design. Follow the Figma references
rather than replacing screens with generic dashboard templates.

------------------------------------------------------------------------

## 4. Technology and Architecture Context

Previously documented/proposed stack:

-   Next.js App Router, React, TypeScript.
-   Tailwind CSS and shadcn/ui/Radix.
-   PostgreSQL with Drizzle ORM.
-   Shared authentication/session and server-side RBAC.
-   Redis/BullMQ planned for background jobs.
-   Cloudflare R2-compatible object storage.
-   Stripe, Resend and OpenAI integrations where required.
-   Docker, Cloudflare and VPS deployment.
-   Vitest and Playwright/testing tools.

The exact installed versions and current package layout must be verified
from the repository before changes.

### Tenant and permission requirements

-   All protected API operations must validate the authenticated user
    and active club membership server-side.
-   Every club-scoped query must filter by the authorised `club_id`.
-   The active-club cookie is a preference only; it never grants access.
-   Revalidate membership and permissions when switching clubs and on
    protected requests.
-   Deny overrides win.
-   Hiding a frontend control is not security enforcement.
-   Prevent cross-club record access, including by changing URL IDs.
-   PII must be masked unless the caller has the required permission.
-   Audit sensitive administrative mutations.

------------------------------------------------------------------------

## 5. Implementation History and Reported Status

The following is based on completion/progress reports shared in the
ChatGPT conversation. It has not been independently re-run during
preparation of this handover. Verify current repository state before
relying on it.

### Milestone 1 --- Club Admin shell and dashboard

Reported implementation:

-   Server-side workspace resolution: session → active memberships →
    selected club → membership → roles and deny-wins permissions.
-   `tb_active_club` cookie treated as a preference, not authority.
-   Club switch endpoint revalidates membership and permissions.
-   Server-side permission-filtered navigation.
-   Real club name/logo and user identity replace hardcoded demo values.
-   Dashboard counts and recent activity are database-backed and
    club-scoped.
-   Counts are produced with aggregate queries; recent registrations and
    audit activity are separately queried.
-   Demo-only payments and squad availability cards were removed rather
    than populated with sample figures.
-   Teams, fixtures, payments, reports and website remained demo pages
    at the time of the report because their operational APIs were not
    yet implemented.

Reported verification: - 348 tests passed across workspaces. - Root
typecheck clean. - Production build succeeded. - HTTP checks covered
sign-in redirects, no-membership/suspended-user handling, club
switching, cross-club denial and per-club permission revalidation.

### Milestone 2 --- Members management

Reported implementation:

-   Members listing with search, status/type filters and pagination.
-   Member details with permission-aware PII masking.
-   Member creation creates a pending membership for an existing
    registered account.
-   Approve, suspend and reinstate actions.
-   Role assignment/revocation with protected-role restrictions.
-   Cross-club filtering and server-side permission checks.
-   Frontend API contract mismatches were corrected.
-   A `roles.manage`-gated role catalogue GET endpoint was added because
    the roles dialog needed it.

Important API contract details from the report: - List query uses `q`,
`status`, `type`, `limit`, `offset`. - List response includes
`page: { limit, offset, total }`; it does not expose `totalPages`. -
Membership identifiers are `membershipId`; membership type field is
`type`. - `emailMasked` is always available; actual email is
permission-gated. - New member creation adds an existing account and
creates a `pending` membership. - Existing role APIs enforce permissions
and protect `club_owner` assignment/revocation.

Reported verification: - 372 tests passed (web 171, auth 64, database
127, notifications 10). - Root typecheck clean. - Production build
succeeded. - Test suite uses disposable `teambaze_test`; financial
tables may be truncated by the test harness. Production data was not
touched.

### Milestone 3 --- Real club onboarding and organisation creation

Reported implementation:

-   Nullable onboarding/branding fields and `onboarding_drafts` table.
-   Transactional club creation:
    -   club record,
    -   active owner membership,
    -   `club_owner` role,
    -   audit rows.
-   Persistent resumable onboarding draft helpers.
-   R2-compatible storage adapter.
-   Persistent local-disk adapter for development/testing only.
-   Production storage fails closed if R2 is not configured; no silent
    production local-storage fallback.
-   Media upload/list/replace/delete APIs.
-   File MIME, signature and size validation.
-   Onboarding state, draft, club creation and branding APIs.
-   Core flow reportedly includes:
    -   sign-in,
    -   club creation,
    -   owner membership/role,
    -   branding upload and retrieval,
    -   team creation,
    -   staff invitation creation,
    -   review from saved records,
    -   launch into Club Admin,
    -   member creation/approval,
    -   cross-club rejection,
    -   persistence after restart.

Reported verification: - 387 tests passed. - Root typecheck clean. -
Production build succeeded. - HTTP walkthrough verified the core
journey. - In-app Browser pane could not attach; manual browser
walkthrough remains important. - One test workflow encountered Resend
recipient restrictions; a test account was marked verified directly in
`teambaze_test` for that test. This was test-fixture handling, not a
change to verification rules.

### Important test database reset incident

The final full test run truncated the disposable `teambaze_test`
database, including demonstration club/member/media records. The demo
owner and base sports, roles and permissions were restored. The old logo
file remained on disk but its database record was gone, so the file
became orphaned and returned 404.

The user was instructed to create a fresh club and upload a fresh logo
through the UI. Never assume old demo club/member/media records still
exist.

------------------------------------------------------------------------

## 6. Latest Reported Demonstration Environment

A freeze report stated:

-   Local app running at `http://localhost:3101`.
-   `/sign-in` returned HTTP 200.
-   Connected to `teambaze_test`.
-   Server logs had no critical errors.
-   Demo sign-in confirmed.
-   No tests, schema changes, restarts, commits or pushes were performed
    during that freeze.

Demo account reported: - Email: `demo.owner@teambaze.test` - Password:
`CorrectHorse9!`

**Treat these as local test credentials only.** Verify they still work
before use. Never use them in production. Rotate/remove them before any
public deployment.

**Do not assume port 3101 is still running or the database is
unchanged.** Verify process, port and connection target before any
operational work.

### Demonstration checklist

1.  Open `/sign-in`.
2.  Sign in with the demo owner.
3.  From `/welcome`, create a fresh cricket club.
4.  Complete club identity and upload a fresh logo.
5.  Create a cricket team.
6.  Optionally create a staff invitation.
7.  Review saved records and launch into Club Admin.
8.  Verify Overview and Members.
9.  For member creation, register a second account first; member
    creation only supports existing registered accounts.
10. Refresh and verify persistence.

Do not run destructive tests while preparing or performing a live
demonstration.

------------------------------------------------------------------------

## 7. Storage and Branding Requirements

R2 was documented but not configured at the time of the report.

Expected environment variable names in the implemented adapter:

-   `R2_ACCOUNT_ID`
-   `R2_ACCESS_KEY_ID`
-   `R2_SECRET_ACCESS_KEY`
-   `R2_BUCKET`
-   `R2_PUBLIC_BASE_URL`

Do not request secrets in chat. Do not log them.

Local persistent storage under `.data/media` was used for isolated
development/testing. It survives local restarts but is not production
object storage. Do not claim R2 works until configured credentials are
used for an actual upload and retrieval test.

Media requirements: - Validate file signature, MIME type and size. -
Validate club ownership and media permissions. - Support upload,
preview, replace and delete. - Avoid orphaned database records/files. -
Ensure one club cannot replace or delete another club's media. -
Separate public website assets from private documents. - Do not expose
private member documents through public routes. - Use persistent object
storage in production.

Club branding should include, as appropriate: - primary club
logo/crest, - alternative logo variants, - cover/banner, - favicon, -
club name and short name, - brand colours, - club description/history, -
contact information, - location/home ground, - social links.

Brand assets should be reusable across Club Admin and the club's public
website.

------------------------------------------------------------------------

## 8. Website Management --- Club Admin Module

The user explicitly clarified that Website Management must be handled,
but only as part of the Club Admin scope. Individual workspaces remain
deferred.

At audit time, Website Management was entirely demonstration-only.
`media_assets` and website-related tables existed, but there was no
completed storage adapter, upload API, media UI, public renderer or
website API at that point. Some storage/media foundations were
implemented later in Milestone 3; inspect the current repo to determine
what remains.

Target capabilities:

1.  Website overview and publishing status.
2.  Website branding.
3.  Homepage configuration/editor.
4.  Page creation, editing, archiving and publishing.
5.  Navigation/menu management.
6.  News and announcements.
7.  Team and squad presentation.
8.  Player profiles with privacy controls.
9.  Fixtures/results presentation when supported by real records.
10. Image gallery/media management.
11. Contact page and enquiries.
12. SEO metadata and social sharing metadata.
13. Custom-domain connection and verification.
14. Preview.
15. Draft, publish, unpublish and version history where appropriate.

Important shared-data rule: - Club branding updates should flow to the
website. - Published announcements should appear on the public site. -
Team/squad pages should use actual team data. - Fixtures/results should
use actual fixture records. - Public views must respect privacy; do not
expose private member details.

Publishing must be an explicit action. Completing onboarding must not
automatically publish the website.

Do not expand Website Management into a separate product or individual
workspace.

------------------------------------------------------------------------

## 9. Recommended Remaining Club Admin Roadmap

Keep the work sequential and Club Admin-focused.

1.  **Finish and harden onboarding:** resumability, validation, failure
    handling, browser walkthrough.
2.  **Branding and media:** configure R2, finish media lifecycle, media
    UI and permissions.
3.  **Teams and squads:** complete create/read/update/archive workflows
    and connect them to club members.
4.  **Staff and access:** invitations, email delivery, acceptance,
    approvals and role administration.
5.  **Website Management:** admin editor, pages, navigation,
    announcements, media, preview and publishing.
6.  **Public club website:** render published club content and shared
    operational records on the club domain.
7.  **Fixtures and calendar:** create fixtures, record results and show
    supported data on the website.
8.  **Club settings and operational completion:** complete
    configuration, audit, reporting and remaining Club Admin workflows.

Only after Club Admin is complete should work begin on Coach, Player,
Parent/Guardian, Fan/Supporter and other individual workspaces.

------------------------------------------------------------------------

## 10. Immediate Next Actions for Claude

Before writing code:

1.  Inspect `git status`, current branch and latest commit. Preserve all
    uncommitted work.
2.  Read:
    -   `docs/CLUB-ADMIN-MILESTONE-1.md`
    -   `docs/CLUB-ADMIN-MILESTONE-2.md`
    -   `docs/TEAMBAZE-MILESTONE-3-REPORT.md`
    -   `docs/TEAMBAZE-PRODUCT-FUNCTIONALITY-AUDIT.md`
    -   `docs/TEAMBAZE-MILESTONE-3-ONBOARDING-PLAN.md` Verify actual
        filenames and paths; do not assume every file is present.
3.  Inspect the current app port and database connection without
    exposing credentials.
4.  Confirm whether the local demo owner still exists and whether a
    fresh club/media record exists.
5.  Inspect actual current route status and the working tree before
    proposing changes.
6.  Produce a concise status report distinguishing:
    -   implemented and verified,
    -   implemented but not browser-verified,
    -   partial,
    -   demo-only,
    -   not implemented.
7.  Do not make broad changes until the user approves the next
    milestone.

### Priority after handover

If the core onboarding journey has not yet been manually verified in a
browser, do that first. Then finish the Club Admin operational modules
in the agreed order. Website Management is a required Club Admin module,
but do not claim it is complete until its real admin and publishing
workflows work.

------------------------------------------------------------------------

## 11. Definition of Done for Any Club Admin Feature

A feature is not complete merely because its UI exists.

It should have: - real API/backend operations, - persistent database
records, - real read/update behaviour, - appropriate validation, -
server-side permissions, - club-level tenant isolation, - audit activity
for sensitive mutations, - loading/empty/error/success states, -
automated tests against an isolated test database, - typecheck and
production build, - HTTP verification, - browser-level verification
where possible, - documentation of limitations.

No fake metrics, fake submissions or inert buttons in operational areas.

------------------------------------------------------------------------

## 12. Handover Message to Claude

You are taking over an existing TeamBaze implementation. This document
records the agreed direction and reported progress. First inspect the
actual repository and the listed reports. Do not assume the previous
server, database, credentials, branch or files are unchanged.

Your immediate mandate is to finish the Club Admin experience only. Do
not start individual workspaces. Preserve all uncommitted work. Do not
run destructive test or seed operations against the active demonstration
database. Do not claim R2, Website Management or any other module is
complete without real end-to-end verification.

Start with a repository and runtime status audit, then report the exact
next blocker and a small implementation plan. Wait for approval before
broad changes.
