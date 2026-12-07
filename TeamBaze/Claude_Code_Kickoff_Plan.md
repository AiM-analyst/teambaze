# TeamBaze — Claude Code Kickoff Plan
Prepared: 3 December 2026

> Goal (per project): make the **Club Admin journey operational** from account access → club creation → branding → team setup → member administration. Information entered must persist; information displayed must come from the database; an action shown as available must actually execute.

This plan reconciles three inputs:
1. Your **Actions / gaps / dependencies** list (Abdullah, 14–15 Dec target)
2. **What has been done so far** (auth, onboarding, members, blockers)
3. **TeamBaze Stakeholder Demonstration & Project Summary PDF** (8 pages, Club Admin scope + guardrails)
4. **Screenshots_2026-11-06.pdf** (78 pages — Pitch Hero / Pitchero reference for Luddites Cricket Club)

Repo note: the connected `TeamBaze/` folder currently contains only the summary PDF — no code. Run the prompts below inside your actual code repo in Claude Code.

---

## 1. Where things stand

**Working (reported):**
- Auth: signup → 6-digit/code-link verify (15-min expiry) → sign-in → password reset, MFA (TOTP + QR + recovery codes), Google OAuth coded but needs credentials
- Onboarding/clubs: transactional club creation (owner membership + `club_owner` role + audit), identity/settings forms persist, organisation type + draft persistence + review/launch read from PostgreSQL
- Branding upload works on persistent local disk (dev/test only)
- Members: list/search/filter/paginate, detail with permission-aware masking, create pending membership for existing accounts, approve/suspend/reinstate, role assign/revoke with protected-role restrictions
- Signup/verify pages fixed to Step 1 of 4 / Step 2 of 4 copy; demo banners removed; dashboard modules render live club data

**Blockers still open:**
- Resend: no credentials → no real verification/invitation email (testing was via resend.dev)
- R2 storage: not configured → local disk only; do NOT claim R2 delivery until real upload+retrieval test with credentials
- Browser preview: in-app Browser tools unavailable → verify manually at `http://localhost:3102/sign-up` (note: freeze report said `:3101` + `teambaze_test` — confirm which port/DB your Claude Code repo uses before demo)
- Nothing committed (HEAD `5b3415f`); uncommitted work must be preserved; no `docker compose down -v`; no destructive test suite against live demo DB
- Data-reset lesson: final test run truncated the disposable test DB and orphaned a logo file — keep demo DB isolated from `teambaze_test`

**Admin-cycle gaps (from your Actions + demo gaps):**
- No member import; no member→team assignment; no team updates; no fixture creation
- Website + finance modules missing from admin dashboard
- Roles locked to one-per-person; need multiple club admins + overlapping memberships
- Staff invites module not working (`too many redirects` seen live)
- Player stats / match reports / club-website journey not worked through
- Parent–child journey: DB supports it, UI does not; every child needs linked parent/guardian + request-a-place + admin/coach approval
- Club-name duplicate only caught on submit, not inline while typing
- Team selection not filtered to players linked to selected team
- PlayCricket fetch module not built (needs your API key + club ID); manual entry for non-PlayCricket matches also missing
- Player/parent journey via club's own website not yet demonstrated

---

## 2. What the Pitchero reference shows (78 screenshots, Luddites CC)

OCR'd the embedded screenshots (text layer was image-only). Pitch Hero Ltd 2008–2026. Useful as a **functional checklist**, not to copy verbatim:

**Identity / roles:**
- `YOUR ROLES — WEBMASTER OF Luddites Cricket Club`, plus per-person stack: Club Member > Player > Parent > Coach > Team Admin — i.e. one person holds many roles across teams, exactly the overlapping-roles behaviour you asked for
- Membership record form: email, first/last name, contact number, gender, DOB

**People:**
- Membership dashboard (~42 rows in sample): Firstname, teams, Roles columns; roles like `Club Member, Player`, `Coach`, `Webmaster`, `Supporter`
- `Import and Export your membership data easily`
- `Custom Fields`: Registration number, Shirt Size (shown in table view), Medical Conditions, Dietary Requirements (not shown) — per-field visibility
- `Invite unregistered members to join the website` (Panther FC Demo invite example)

**Cricket operations:**
- Team hub (First Team): Fixtures & results, League table, Competitions, Officials, Homepage Settings, Social settings, Notifications
- `Your team is not currently connected to any competitions` + Season selector (2023 Season ended → set up new one)
- Training: add sessions, Availability, Track and trace; `Export training and playing records → flexible CSV for league/county/governing body`
- Sample fixtures: `2020.07.29 19:30 fixture`, `training Leeds vs Charnock`-style rows, Match centre links

**Website / content:**
- Design: Colours, Header, Footer, Homepage, Custom sections, Navigation Settings, `Sponsors section disabled → enable on Navigation Settings page`
- Homepage Featured Content: toggles for Albums / Club events / Match previews / Match reports; `promote up to 4 items`, directional ordering, `Clear all`
- News table: Publish date, Title, Section, Author (e.g. `Luddites Cricket Club 30 This Year`, `Young City Lawyers running away to Bristol`)
- Events: `Add Event — Keep members updated on training dates and social events`
- Photo Albums: `Through the seasons - part four… 100 images, Belongs to Club/First Team, Uploaded by Steve Musgrave, Private`; Videos (`Tour d'Amour - Isle of Wight 1996`); Sponsors / Documents (`Upload a document`) / Links (`Add external links`) / Custom Sections (`Create new section under Club Info`) — all with empty-state + Add CTA pattern
- Dashboard metrics header: Pitchero ranking (861 for all cricket clubs), Website traffic (unique visits last 7 days: 3), Club members in DB (26), Payments revenue (last 7 days £0), Lottery grant (est. monthly £0), pages viewed / per visit / best day

**Commercial:**
- `PURCHASE HISTORY / ACTIVE SUBSCRIPTIONS — No payments / No subscription — Luddites CC doesn't have any products available`
- `Collect Payments Online`, `Earn monthly Grants`, `PAYMENT FEES`
- `MANAGE PACKAGE` upsell + `Manage your team with Pitchero Club App — update fixtures/results, live scores, availability, team selection, match fees`

**Also visible:** a ChatGPT thread about league design sequence (League Creation → Sport Programmes → Seasons → Clubs & Participants → Officials → Staff → Roles & Permissions). Note: your summary PDF explicitly **defers Internal League/Association management** — keep league work out of Club Admin milestone unless you formally re-scope.

Use Ware Cricket Club + Luddites CC as visual/content references when briefing Abdullah, as you planned.

---

## 3. Scope guardrails (from the 8-page summary — keep these in Claude Code)

- Club Admin first; **Coach / Player / Parent-Guardian / Fan / Member workspaces deferred** until Club Admin is complete. Your Actions ask for "webmaster and coach flows" — interpret `webmaster` as the **Club Admin Website Management module** (in scope), and treat a standalone Coach workspace as out-of-scope until you explicitly re-scope. Otherwise Abdullah's 14–15 Dec target will slip.
- One central app, shared identity + permission engine; club isolation via membership + server-side auth; active-club cookie is preference only; deny-wins; hidden UI is not a security boundary.
- Website Management spec (when you build it): pages create/edit/archive/publish, navigation, news/announcements, teams presentation, fixtures/results from real records, gallery/media, contact/enquiries, SEO/social metadata, custom-domain verify, explicit preview → draft → publish/unpublish. Public site must consume shared club records; no duplicate entry; no private member docs/PII on public endpoints.
- Branding spec: logo/crest + variants, cover/banner, favicon, name/short/description/history/contact, location/ground/socials, primary/secondary colours, upload/preview/replace/remove, MIME+signature+size+ownership validation, public vs private separation, no cross-club bleed. Reuse existing `media_assets` / website tables; avoid duplicate tables.
- Do not run destructive suites against demo DB; use `teambaze_test` for automation.

---

## 4. Reconciled build order (proposed)

**Week catch-up (to hit 14–15 Dec):**
1. Club-name live duplicate check (small, visible win)
2. Roles/permissions overlap: multiple club admins, one person many roles, admin sees webmaster functions without second login, team picker filtered to that team's players
3. Member import (CSV) + export parity with Pitchero
4. Member→team assignment + team updates (edit team, manage squad)
5. Fixture creation (minimal: create/list; results + calendar next)
6. Staff invitations end-to-end (fix redirects, Resend wiring behind flag)
7. Parent–child data journey inside Club Admin (add child + linked guardian, request place, approve/reject) — **data + admin UI only**, no Parent workspace yet
8. Website Management (admin editor + preview + publish) + public render of published content
9. Finance v1 (products/subscriptions + purchase history, mirroring Pitchero empty-states) — confirm scope: is this subscriptions/dues only?
10. PlayCricket fetch + manual-entry fallback (gated on your API key + club ID)

**Dependencies on you (from your list):**
- [ ] Give Abdullah club-admin access on Luddites
- [ ] Supply PlayCricket API key + club ID when fetch module is ready
- [ ] Resend production key (or keep dev/local delivery and state it in demo)
- [ ] Google OAuth credentials (if login-with-Google is in demo)
- [ ] R2 credentials (else demo stays on local disk — say so explicitly)

---

## 5. Ready-to-paste Claude Code prompts

> Paste one at a time in Claude Code, in your repo. Each is scoped to be reviewable. Adjust paths/ports to match your repo (`:3101` vs `:3102`, `teambaze_test` vs demo DB).

### P1 — Live club-name duplicate check
```
Implement live duplicate club-name checking in the club creation/onboarding form.

Current: duplicate is only caught after submit.
Wanted: while typing, after debounce (~400ms), call the existing club-lookup API and show inline "This club name is already taken" (and disable Continue) when it matches an existing club (case-insensitive, trimmed). Keep server-side uniqueness enforcement as the source of truth; the inline check is UX only.

Acceptance:
- Typing an existing name shows the inline error before submit; unique name shows no error.
- Submit with a duplicate still fails server-side with the same message.
- No request per keystroke (debounce + abort stale requests).
- Existing tests still pass; add 2-3 tests for the lookup behaviour (use teambaze_test, never the demo DB).
- Do not commit. Do not run destructive suites against the demo database.
Report files changed + how to verify at the signup/onboarding URL.
```

### P2 — Overlapping roles + admin sees webmaster functions
```
Update roles/permissions so (a) a club can have multiple club admins, (b) one user can hold multiple roles / team memberships in the same club, (c) a club admin can access Website Management functions without a separate webmaster login, (d) team player pickers only list players linked to the selected team.

Constraints: keep server-side club-scoped auth, deny-wins, active-club revalidation on every request. Frontend hiding is not a security boundary. Preserve protected-role restrictions.

Acceptance:
- Second admin can be granted and can act; revoking one admin does not affect the other.
- One test user with Player + Coach + Team Admin roles sees all three and can exercise each permitted action.
- Admin without explicit webmaster role can open Website Management; audit shows which role granted access.
- Team picker for Team A never lists players only in Team B.
- Cross-club access still rejected (add/keep a test).
- Do not commit. Use teambaze_test.
Report the permission matrix change + migration (if any) + verification steps.
```

### P3 — Member CSV import (+ export check)
```
Add club member CSV import to the Members module, matching the existing export columns.

Flow: Admin uploads CSV → server validates (MIME, size, header, row-level errors with line numbers) → dry-run preview (X valid, Y errors) → confirm imports valid rows in one transaction with audit records. Import creates pending memberships for existing accounts where applicable (do not auto-grant staff roles via import).

Acceptance:
- Sample CSV of 25 rows with 3 bad rows previews 22/3 correctly and imports 22.
- Re-import of the same file does not create duplicates (idempotent on email/user+club).
- Permission + club scoping enforced server-side; cross-club import rejected.
- Export still round-trips the same columns.
- Tests on teambaze_test. Do not commit. Do not touch the demo DB.
Provide the sample CSV + verification steps.
```

### P4 — Member→team assignment + team updates
```
Complete team updates + member-to-team assignment.

Wanted: edit team details; assign/unassign members to a team squad (only club members, filtered by team where required per P2); squad list persists and shows on team + member records + dashboard counts.

Acceptance:
- Assign 3 members to First Team, remove 1; counts and both records update after refresh.
- Non-members cannot be assigned (must be added as members first).
- Server-side auth + audit on every change.
- Tests on teambaze_test. Do not commit.
```

### P5 — Minimal fixture creation
```
Add minimal fixture creation (create + list), as the precursor to results/calendar.

Fields: home/away (club team vs opponent name for now), date/time, venue (default home ground), competition/season label (free text until seasons module lands), notes. List grouped by month; empty-state mirrors Pitchero ("Looks like there aren't any fixtures…").

Acceptance:
- Create 2 fixtures; they persist after refresh and appear in dashboard recent activity.
- Validation: end/start sanity, required fields, club scoping.
- No PlayCricket dependency in this task.
- Tests on teambaze_test. Do not commit.
```

### P6 — Staff invites (fix + Resend flag)
```
Fix staff invitations end-to-end and resolve the "too many redirects" seen in demo.

Wanted: invite by email → tokenised accept flow → accept creates pending/active membership with invited role (never via public signup) → Resend sends real email when credentials exist, else dev/local delivery with a visible "email not configured — copy invite link" fallback for demo.

Acceptance:
- Full invite→accept works with and without Resend keys (fallback link shown in dev).
- No redirect loop for signed-in or signed-out invitees, across clubs.
- Public signup still cannot self-grant staff roles (keep a test).
- Do not commit. Do not expose tokens in logs.
```

### P7 — Parent–child (Club Admin side only)
```
Build the parent–child data journey inside Club Admin only (no Parent workspace).

Wanted: parent adds a child (name, DOB, medical/dietary + custom fields where present) with mandatory linked parent/guardian; "request team place" creates a pending request; admin/coach approves or rejects with reason; every child record always has ≥1 linked guardian; permission-aware masking on child PII.

Acceptance:
- Child without guardian is rejected (client + server).
- Request → approve → child appears in team squad; reject keeps history.
- Tests on teambaze_test. Do not commit.
```

### P8 — Website Management + public render (after P1–P5)
```
Build Website Management as a Club Admin module per SUMMARY spec: pages CRUD + archive/publish, navigation, news/announcements, teams presentation from real records, fixtures/results when present, gallery/media, contact, SEO/social metadata, custom-domain verify stub, explicit preview→draft→publish/unpublish. Public site consumes shared records (no duplicate entry; no private docs/PII).

Acceptance: edit homepage featured content (promote up to 4, ordered) → preview → publish → public URL reflects it; unpublish reverts. Tests on teambaze_test. Local-disk media until R2 lands (state this in UI copy if needed). Do not commit.
```

### P9 — Finance v1 + PlayCricket (gated)
```
Finance v1: products/subscriptions + purchase history + active subscriptions (Pitchero empty-states: "doesn't have any products available"), collect-payments stub behind flag. Confirm dues/subscription scope with stakeholder before building charges.
PlayCricket: fetch module (gated on provided API key + club ID) + manual-entry fallback for matches not on PlayCricket. Do not hardcode keys; document env vars. Tests with fixtures/mocks only.
```

---

## 6. Demo run-sheet (30 min, per summary)

1. Sign in as owner → authorised clubs only (0–3 min problem framing: spreadsheets/WhatsApp/email → one platform)
2. Create club (name/short-code/location/contact/sport) → owner membership + role created (3–8 min)
3. Upload fresh logo → refresh → still there; show reuse intent (8–12 min)
4. Create team → structured alternative to spreadsheets (8–12 min)
5. Second pre-registered user → pending membership → approve → open record (12–18 min)
6. Dashboard: real counts/activity; permissions + isolation explanation (18–22 min)
7. Roadmap/vision + feedback (22–30 min)

**Prep:** fresh club (old records were truncated); fresh logo upload; second test user pre-registered; confirm counts update + persist after refresh; keep server running; no tests/migrations/cleanup against demo DB during demo.

---

## 7. Suggested reply to stakeholder (Abdullah)

> Abdullah — confirming build order for 14–15 Dec: (1) live club-name check, (2) overlapping roles + admin→webmaster access + team-filtered pickers, (3) member import, (4) member→team assignment + team updates, (5) fixture creation, (6) staff-invite redirect fix. Parent–child admin UI, Website Management, finance v1 and PlayCricket follow in that order. From you I need: Luddites club-admin access for me, PlayCricket key + club ID when I reach the fetch module, and confirmation that Coach workspace stays deferred until Club Admin lands. I will not commit/push without approval and will test on teambaze_test only.

---

*Sources: TeamBaze_Stakeholder_Demonstration_and_Project_Summary.pdf (8 pp.); Screenshots_2026-11-06.pdf (78 pp., Pitch Hero/Pitchero, Luddites Cricket Club) — OCR'd embedded images; your Actions + "What has been done so far" message.*
