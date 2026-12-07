# Club Admin Milestone 1 — Shell & Dashboard

**Delivered.** Existing authentication, RBAC, Figma-derived shell and the
landing/signup/login screens were preserved. No new dependency, no schema
change, no financial seed change, no production data touched.

## 1. Inspection findings

| Area | Finding |
| --- | --- |
| Figma assets | `docs/design-references/*/DESIGN.md` + exported PNGs; Dashboard frame `1:836`, shell variants `1:829`–`1:833`. CSS tokens/class names in `components/shell/*` and `components/demo/demo.css` were kept intact |
| Dashboard layout | `(dashboard)/layout.tsx` + `AppShell`/`ShellHost`/`Sidebar`/`Topbar` rendered a fixed role template; sidebar defaults were "Apex Athletic Club" / "Alex Morgan" / "Club Admin" |
| Routes | 12 dashboard pages existed; all showed `DemoBanner` and Figma sample numbers. Real APIs existed only for club profile/settings, members read/write and teams read |
| Auth/session shape | `getCurrentUser()` → `{ session, user }`; cookies carrying a hashed session token; `session.user` has id/email/name fields |
| Membership/roles | `getUserClubIds()`, `requireActiveMembership()`, `resolvePermissions()` (deny-wins), `getWorkspaceRoleNames()` |
| Club/member APIs | `GET/PATCH /api/clubs/:id`, `GET/PATCH …/settings`, member list/detail + create/approve/suspend/reinstate/roles |
| Metric tables | `club_memberships`, `teams`, `fixtures`, `registration_applications`, `audit_logs`, `users` — all have `club_id` where needed |
| Demo data | `DemoBanner`, sample KPIs (`$40,300`, `247`, `86%`), sample names, hard-coded date and "9 unread (demo)" |

## 2. What was implemented

### Authenticated shell

- `(dashboard)/layout.tsx` resolves the workspace **on the server** on every
  request: session → active memberships → cookie-selected club → membership →
  roles + deny-wins permissions. Unauthenticated → `/sign-in?next=/overview`;
  no active membership → `/welcome?reason=no_active_club`.
- `apps/web/lib/club-workspace.ts` owns that resolution, memoised per request
  with React `cache()` so layout and page do not repeat it. The `tb_active_club`
  cookie is a **preference**, never authority: a stale or foreign value falls
  back and `requireActiveMembership` re-checks the chosen club.
- `POST /api/clubs/switch` validates the target against active memberships and
  re-resolves permissions **before** writing an httpOnly cookie. Cross-club
  targets return 404; unauthenticated returns 401.
- `Sidebar`, `Topbar`, `AppShell`, `ShellHost` now take real club/user/role
  values. The Figma structure and CSS classes are unchanged; the club logo is
  used when stored, initials otherwise. Demo date/bell/name are gone.
- Navigation is filtered server-side via `filterNavByPermissions()` against
  the active club's resolved permissions; each link's required key lives in
  `NAV_REQUIRED_PERMISSION`. Empty groups disappear. Ask TeamBaze AI remains
  available to every active member.
- Loading (`loading.tsx`) and error (`error.tsx`) boundaries keep the frame
  stable and never display sample figures. Responsive behaviour is inherited
  from the existing shell CSS.

### Overview dashboard

- `packages/database/src/club-dashboard.ts` returns one aggregate row for all
  seven counts, plus five recent registrations and five recent audit events —
  **three queries total**, all scoped by the authorised `clubId`. No N+1.
- `(dashboard)/overview/page.tsx` keeps the Figma card layout but renders real
  values: total/active/pending/suspended members, pending applications, teams,
  upcoming fixtures, recent registrations and recent administrative activity.
  Payments/squad-availability cards were removed: those data paths do not
  exist yet and would be misleading. Empty clubs show zeros and explicit empty
  states; a query failure shows an error alert, not fabricated numbers.
- `DemoBanner` removed from the functional shell and overview; it remains on
  pages that are still demos.

## 3. Files changed

New: `apps/web/lib/club-workspace.ts`, `club-workspace-format.ts`, `shell-nav.test.ts`,
`club-workspace.test.ts`, `apps/web/app/api/clubs/switch/route.ts`,
`apps/web/app/(dashboard)/loading.tsx`, `error.tsx`,
`packages/database/src/club-dashboard.ts`, `packages/database/tests/club-dashboard.test.ts`.

Modified: `(dashboard)/layout.tsx`, `(dashboard)/overview/page.tsx`,
`components/shell/{AppShell,ShellHost,Sidebar,Topbar,nav-config}.tsx/.ts`,
related shell CSS and `demo.css`, `packages/database/src/index.ts`.

## 4. Verification

- Unit: display formatting (9) and permission-aware nav filtering (6).
- Integration (`teambaze_test`): dashboard read model (6) — tenant scoping,
  exact counts, empty club, recent lists, switcher eligibility, role keys.
- Full suite: **348 tests passed** across web (149), database (125), auth (64)
  and notifications (10);
  root `npm run typecheck` clean; `next build` succeeds.
- Live HTTP in production mode against `teambaze_test` with throwaway users:
  unauthenticated `/overview` → 307 to sign-in; real club/user names and role
  label rendered, no "Demo"/sample figures; no-active-membership and suspended
  users → 307 `/welcome?reason=no_active_club`; club switch succeeded and
  re-rendered the second club with its own (empty) metrics; a cross-club switch
  returned 404 and an unauthenticated switch 401; per-club permission
  revalidation changed the sidebar from Overview-only (no role) to
  Overview+Members (club_admin with `members.view`) on switching back.
  Temporary fixtures and server removed.

## 5. Deliberately deferred

Teams, fixtures, payments, reports and website remain demo pages in this
milestone: their write/read APIs do not exist yet, and showing sample numbers
there would violate the "no fake data" rule. The cricket provider integration
stays documentation-only.
