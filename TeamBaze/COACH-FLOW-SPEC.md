# TeamBaze — Coach Flow Design Spec

**Prepared:** 8 December 2026. Screens: `coach-flow-1-dashboard.html`, `coach-flow-3-my-squads.html`, `coach-flow-2-squad-details.html`, `coach-flow-4-fixtures.html` (light mode, Navy/Teal/Periwinkle tokens, Space Grotesk + Inter).

## Entry points

| Entry | Who | How |
|---|---|---|
| Club website / custom domain | Coach (and other club roles) | Coach signs in from the club's own site (e.g. `ludditescc.org/signin`). Domain gives tenant context; the same shared auth issues the session, then server-side RBAC routes the coach into the Coach Workspace. Never a separate app or cookie trust. |
| Central TeamBaze portal | Club Admin / owner | Sign-up on the TeamBaze portal. **Registration must offer a "Club Admin" option** — the register page asks the account type (Club Admin/Owner vs club member joining via invite or club-domain sign-in). Only Club Admin registration creates/claims a club. |

Rules that hold regardless of entry point: active-club/tenant cookie is a preference only; every query filters by authorized `club_id`; deny-wins permissions; a coach only ever sees squads the Club Admin assigned them (server-scoped, no cross-club access via URL IDs).

## Screen map

| # | Screen | File | Coach actions |
|---|---|---|---|
| 1 | Coach Dashboard | `coach-flow-1-dashboard.html` | KPI pods (squads supervised, matchday readiness, attendance, fixture countdown); matchday spotlight; coaching alerts; attendance roll call; squad notices; broadcast/team-sheet/schedule-training quick actions |
| 2 | My Squads | `coach-flow-3-my-squads.html` | The 2 assigned squads (1st XI, U19) with fit/doubtful/resting counts, form, attendance; open Squad Details, selection, training, notice. Note: assignments come from Club Admin — coach cannot self-assign |
| 3 | Squad Details | `coach-flow-2-squad-details.html` | Roster table (role, status, stats, form, attendance); tabs: Full Roster / Starting XI & Bench / Injuries & Medical / Tactics; batting order + overs allocation; tactical notes; submit team sheet (locks 30 min before toss) |
| 4 | Fixtures | `coach-flow-4-fixtures.html` | Squad + status filters; spotlight next match with readiness; upcoming fixture cards (selection status per fixture); recent results with scorecards; matchday logistics (pitch, officials, kit) |

## Build notes for implementation

- Coach Workspace is now in scope by decision (supersedes handover §2 deferral for design); implementation still follows handover §1 rules: teambaze_test only, no commits without approval, server-side club scoping + audit on all mutations.
- Data dependencies already exist in Club Admin: teams/squads (P4), fixtures (P5), members + role assignment (P2). Coach screens consume these; coach role assignment happens in Club Admin Members & Roles.
- Auth work needed: register page role option ("Club Admin" vs member), club-domain sign-in entry that lands staff roles in their workspace, invite-token flow for coaches (P6 pattern — public signup can never self-grant Coach).
- Squad assignment model: `team_coaches` (user, team, club) — coach nav and data filtered by it; multiple coaches per team allowed; Club Admin is the only writer.