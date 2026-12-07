# TeamBaze — What To Do Next
Prepared: 3 December 2026. Merged from: your Actions list, "What has been done", Stakeholder Summary PDF, Pitchero screenshots, TEAMBAZE_CLAUDE_HANDOVER.md.

## 0. Open the right repo in Claude Code
The connected `TeamBaze/` folder here has only PDFs, no code. In Claude Code open your real repo:
- Remote: `https://github.com/AiM-analyst/teambaze`
- Local (previously): `/Users/mac/Desktop/teambaze`
Confirm you see `docs/`, `apps/web`, `packages/` before doing anything else.

## 1. Run the audit first (do this today, ~15 min)
Paste this into Claude Code, in the repo root. Do not skip to code.
```
Read TEAMBAZE_CLAUDE_HANDOVER.md first (repo root or wherever you saved it). Then audit only — no code changes.
1. git status, branch, latest commit. Preserve uncommitted work — do not reset/stash/revert.
2. List docs/ and confirm which of these exist: CLUB-ADMIN-MILESTONE-1.md, CLUB-ADMIN-MILESTONE-2.md, TEAMBAZE-MILESTONE-3-REPORT.md, TEAMBAZE-PRODUCT-FUNCTIONALITY-AUDIT.md, TEAMBAZE-MILESTONE-3-ONBOARDING-PLAN.md.
3. Report app port + DB target WITHOUT printing secrets. Confirm if it is :3101 or :3102, and teambaze_test vs demo DB.
4. Check demo.owner@teambaze.test still signs in, and whether any club / member / media rows exist (fresh club needed — old ones were truncated).
5. Route status: sign-up, verify, sign-in, welcome/onboarding, dashboard, members, teams, website.
Report in 5 buckets: implemented+verified / implemented not browser-verified / partial / demo-only / not implemented. End with the single next blocker + a small plan. No commit, no push, no destructive DB ops, tests on teambaze_test only. Never run docker compose down -v.
```
What you get back decides everything below. If onboarding is not browser-verified, that is Step 2.

## 2. Browser-verify onboarding (before new features)
Per handover §10: if the core journey has not been manually verified in a real browser, do that first.
- Open sign-in, sign in as demo owner, /welcome → create fresh cricket club → identity + fresh logo upload → create team → review → launch → Overview + Members.
- Register a second account first before adding as member. Refresh to prove persistence.
- Keep server running. No tests/migrations/cleanup against demo DB during this.

## 3. Build order to hit 14–15 Dec (Club Admin only)
Do in this order, one prompt at a time. Each: tests on teambaze_test, typecheck + build, no commit/push.

1. **P1 Live club-name duplicate check.** Inline check while typing (debounce ~400ms, case-insensitive trim) + keep server-side uniqueness as truth. Fixes your "flagged only after submit" gap.
2. **P2 Overlapping roles.** Multiple club admins; one user many roles/teams; admin opens Website Management without second login; team picker filtered to that team's players. Server-side club scoping, deny-wins, audit. Fixes "locked to one role".
3. **P3 Member CSV import (+ export check).** Upload → validate with line numbers → dry-run preview → confirm in one transaction + audit. Idempotent on email/user+club. No staff roles via import. Fixes "no import".
4. **P4 Member→team assignment + team updates.** Edit team, assign/unassign only club members, squad persists on team + member + dashboard counts.
5. **P5 Minimal fixture creation.** Create + list (home/away, date/time, venue default home ground, free-text competition/season, notes). Month-grouped list. No PlayCricket dependency.
6. **P6 Staff invites fix.** Fix "too many redirects". Invite by email → token accept → pending/active membership with invited role (never via public signup). Resend when keys exist, else visible "copy invite link" dev fallback.
7. **P7 Parent–child (admin-side data only).** Parent adds child (name, DOB, medical/dietary) with mandatory linked guardian; request team place → approve/reject with reason; child without guardian rejected client+server; PII masked. NO Parent workspace login — that stays deferred per handover.
8. **P8 Website Management + public render.** Admin editor (pages CRUD/archive/publish, nav, news, teams from real data, fixtures when present, gallery, contact, SEO/social, domain-verify stub) + explicit preview→draft→publish/unpublish. Public consumes shared records, no PII. Local disk until R2 lands — say so in UI copy if needed.
9. **P9 Finance v1 + PlayCricket — both gated.** Finance: products/subscriptions + purchase history (Pitchero empty-states) + collect-payments stub behind flag — confirm dues scope first. PlayCricket: fetch gated on your key + club ID + manual-entry fallback. Env vars only, mocks in tests.

Deferred — do NOT build now (handover §2): Coach workspace, Player, Parent/Guardian login, Fan/Supporter, General Member, separate role apps, Internal League module. "Webmaster flow" = P8 Website Management module. "Coach flow" in your Actions = P4/P7 approvals inside Club Admin, not a Coach login.

## 4. Copy-paste prompts (one at a time)
### P1
```
Implement live duplicate club-name checking in the club creation/onboarding form. While typing, after ~400ms debounce, call the existing club-lookup API and show inline "This club name is already taken" + disable Continue on case-insensitive trimmed match. Keep server-side uniqueness as source of truth. Acceptance: existing name errors before submit; unique name clean; submit-duplicate still fails server-side; no per-keystroke flood (debounce + abort). Tests on teambaze_test, no demo DB writes. Do not commit. Report files changed + verify URL.
```

### P2
```
Update roles/permissions: (a) multiple club admins per club, (b) one user many roles/team memberships, (c) admin can open Website Management without webmaster login, (d) team pickers list only that team's players. Keep server-side club scoping, deny-wins, active-club revalidation, protected-role guards. Acceptance: second admin acts; one user holds Player+Coach+Team Admin; admin opens website module with audit; Team A picker never shows Team-B-only players; cross-club rejected. Tests on teambaze_test. Do not commit.
```

### P3
```
Add club member CSV import matching export columns. Upload → server validate (MIME/size/header/row errors w/ line numbers) → dry-run preview (X valid/Y errors) → confirm imports valid rows transactionally + audit. Creates pending memberships for existing accounts only; no staff roles via import. Acceptance: 25-row file w/ 3 bad rows previews 22/3, imports 22, re-import creates no dupes. Tests on teambaze_test. Do not commit. Provide sample CSV.
```

### P4
```
Complete team updates + member-to-team assignment: edit team details; assign/unassign members (club members only); squad persists on team + member + dashboard. Non-members rejected. Server auth + audit. Tests on teambaze_test. Do not commit.
```

### P5
```
Add minimal fixture creation (create+list). Fields: home/away (club team vs opponent text), datetime, venue default home ground, competition/season free text, notes. Month-grouped list; empty-state "no fixtures yet". Persist after refresh + dashboard activity. No PlayCricket dep. Tests on teambaze_test. Do not commit.
```

### P6
```
Fix staff invitations end-to-end + too-many-redirects. Invite by email → token accept → pending/active membership with invited role (public signup can never self-grant staff). Resend real email when keys exist, else dev "copy invite link" fallback. No redirect loop signed-in or out, cross-club safe. No tokens in logs. Do not commit.
```

## 5. Your dependencies (you, not Abdullah)
- [ ] Give Abdullah club-admin access on Luddites
- [ ] PlayCricket API key + club ID (only when P9 starts)
- [ ] Resend prod key — else demo stays on dev delivery + invite-link fallback (state this)
- [ ] R2 credentials — else stays on local disk (state this, do not claim R2 works)
- [ ] Google OAuth creds — only if Google login is in demo
- [ ] Confirm port/DB canonical (:3101 vs :3102) after audit

## 6. Message to send Abdullah
```
Abdullah — build order confirmed for 14–15 Dec: P1 live club-name check, P2 overlapping roles + admin→website access, P3 member import, P4 team assignment, P5 fixtures, P6 invite redirect fix. Then P7 parent–child admin UI, P8 Website Management, P9 finance/PlayCricket gated. Coach/Parent workspaces stay deferred per handover — coach approvals happen inside Club Admin. From me: Luddites admin access, PlayCricket key+ID at P9, Resend/R2/Google keys as needed. No commits without approval, teambaze_test only.
```

Brand reminder: light mode, Navy #0B1220, Teal #29D9B2, Periwinkle #8295FF, Ivory #F6F8FC, Space Grotesk + Inter. Keep existing auth + sidebar/topbar, follow Figma.
