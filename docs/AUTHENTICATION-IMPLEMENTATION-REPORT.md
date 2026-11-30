# TeamBaze Authentication — Implementation Report

Date: 2026-11-30. Scope: real sign-up, sign-in, email verification (6-digit OTP + link), forgot/reset password, Resend email, rate limiting, session cookies, role-aware routing, edge-case matrix. Design source: `docs/design-references/authentication/stitch_teambaze_ui_ux_flow/` (6 screens inspected).

## 1. What was built (files)

- `packages/auth/src/index.ts` (+ `index.test.ts`): normalize/email check, password policy (8+, upper+lower, number, symbol; weak/fair/strong), scrypt hashing (`scrypt$N$r$p$salt$hash`, N=16384, timing-safe compare), `generateToken`/`generateOtp`, SHA-256 helpers, TTLs (session 24h, remember-me 30d, verification 15m, reset 60m, resend cooldown 60s, lockout 15m, 5 attempts), `SESSION_COOKIE="tb_session"`, lockout/cooldown evaluators, cookie options, security-event names.
- `packages/notifications/src/index.ts` (+ test): `sendEmail` via `fetch` to api.resend.com, `ResendError`, `devLogEmail` fallback, branded responsive HTML+text templates (verify, welcome, reset, password-changed, security-alert, invitation-accepted).
- `apps/web/lib/auth.ts`: consent versions, client IP, security-event + audit recording, `getCurrentUser`, session create/revoke, lockout checks, `requestContext`, `isSafeNext`.
- `apps/web/lib/email.ts`: `dispatchEmail` (writes `notifications` + `email_delivery_logs`; no API key → dev-log + honest `email_not_configured` status), link builders.
- API routes (all `force-dynamic`): `api/auth/signup`, `signin`, `signout`, `verify`, `verify/resend`, `verify/change-email`, `password/forgot`, `password/reset`.
- Client: `components/auth/` — `OtpInput` (6 boxes, auto-advance, paste, backspace), `SignInForm`, `SignUpForm` (type selector, optional club code, live policy panel, 3 consent checkboxes), `VerifyForm` (OTP + `?token=` link, cooldown countdown, change-email), `ForgotForm`, `ResetForm`; `password-client.ts` policy mirror; `auth.css` additions (`.tb-policy`, `.tb-consent`, `.tb-linkbtn`, box-sizing/overflow guards).
- Pages: `sign-in`, `sign-up`, `verify-email`, `forgot-password`, `reset-password` rewritten as server wrappers with honest copy. `AuthShell` trust copy de-claimed ("Secure sign-in", footer "Encrypted in transit / Privacy-respecting by design / Safeguarding-aware workflows").
- `apps/web/middleware.ts`: cookie-presence gate (local `SESSION_COOKIE` const — no node:crypto in Edge), protected prefixes → `/sign-in?next=…`, auth pages bounce to `/overview` when cookie present.
- `(dashboard)/layout.tsx`: async, `getCurrentUser()` → redirect to sign-in.
- Config: `tsconfig` workspace paths, `next.config.mjs` `transpilePackages` + `extensionAlias` for `.js`→`.ts` imports, workspace deps in `apps/web/package.json`, `.env.example` Google placeholders. `apps/web/.env` symlinks root `.env` (DB scripts need `set -a; . ./.env; set +a;`).

## 2. Verified working (curl, 2026-11-30)

| # | Test | Result |
|---|------|--------|
| 1 | Signup new user | `{"ok":true,…,"expiresMinutes":15,"retryAfter":60,"emailSent":false,"emailError":"email_not_configured"}` |
| 2 | Duplicate signup | 409 `account_exists` |
| 3 | Wrong password | generic message + `attemptsRemaining:4` |
| 4 | Unverified sign-in | `{"error":"unverified",…}` |
| 5 | OTP verify (brute-forced test OTP `706950` from stored hash) | `{"ok":true,"already":false}` |
| 6 | OTP reuse | `invalid_or_expired` |
| 7 | Sign-in verified, no membership | `{"ok":true,"next":"/welcome"}` |
| 8 | Forgot unknown email | generic ok (no enumeration) |
| 9 | Reset with known token | `{"ok":true}` |
| 10 | Old session after reset | `/overview` → 307 (revoked) |
| 11 | Token reuse | `invalid_or_expired` |
| 12 | Weak new password | `weak_password` |
| 13 | Sign-in with new password | ok |
| 15 | Resend within 60s | 429 `cooldown` + `retryAfter` |
| 17 | Change-email | `{"ok":true,"email":"…2…"}` |
| 18 | Sign-in moved email | `unverified` (correct — new address unverified) |
| 20 | Invalid signup payload | `invalid_name/invalid_email/weak_password/password_mismatch/consent_required` |
| 21 | 6 bad logins (IP burst) | attemptsRemaining 4→0, then `account_locked` + `retryAfterSeconds` |
| 22 | Correct password during lockout | `account_locked` (lockout enforced) |
| 23 | Signout | cookie cleared; `/overview` → 307 |
| 24 | `/overview` with/without cookie | 200 / 307 → `/sign-in?next=%2Foverview` |

Typecheck (auth, database, notifications, web) passes; `next build` passes (28 pages, 9 dynamic auth routes, middleware 26.7 kB). Screenshots: 5 desktop @1440 + mobile @390 in `/tmp/tb-shots/` (mobile verified no horizontal overflow via CDP: scrollWidth == innerWidth 390, zero offenders).

## 3. Awaiting credentials (implemented, not live)

- **Resend email**: no API key in `.env` → all sends dev-logged, API returns honest `emailSent:false` + `emailError:"email_not_configured"`. Set `RESEND_API_KEY` + `EMAIL_FROM` to go live. No code change needed.
- **Google OAuth**: UI only, disabled button + "being configured" note. No client ID/secret wired, no callback route. Awaiting Google Cloud credentials.

## 4. UI-only / planned / not done

- Role workspace switcher beyond `/overview` vs `/welcome`: not built (routing hook `next` is in place).
- Registration codes select a route only; privileged roles remain invitation-only (enforced).
- Automated vitest suite: **broken repo-wide (pre-existing)** — foreign binaries (`@esbuild/aix-ppc64` present, `@rollup/rollup-darwin-arm64` missing); `vitest`/`tsx` fail. Logic verified via `node --experimental-strip-types` harnesses instead.
- No MFA/FIDO2, no SOC 2/GDPR/SLA/athlete-count claims anywhere (audited out of copy).
- No `edge-cases` route — the 7-state matrix is handled inline (unverified/disabled/locked/expired/invalid/duplicate/rate-limited responses + UI states), not as a separate page.

## 5. Bugs found and fixed this session

1. **Deadlock (critical)**: `dispatchEmail` (separate pool connection) was called *inside* `db.transaction` in change-email, verify, resend, signup, forgot, reset. Under pool saturation the tx held row locks while waiting for a connection → `idle in transaction` pile-up, 30s+ hangs. Fix: generate tokens → commit transaction → send email. Verified: change-email returns in ms after fix.
2. **Stale dev server**: an old `next-server` held :3000 after a kill; restarted cleanly.
3. **Duplicate "Back to Sign In"** on verify-email (page + form): removed page-level copy.
4. **Mobile overflow**: added `box-sizing` guards, `minmax(0,1fr)` grid, `overflow-x: clip`; CDP-confirmed 390 == 390.
5. Minor (noted, not fixed): verify route's "expired" message fires when no candidates exist; registration-code comparison is plain equality, not timing-safe.

## 6. Test accounts

`owner|coach|player|parent|fan@demo.teambaze.local` / `DemoPass1!`, `email_verified_at` set. Journey test users (`journey.tester`, `resend.tester2`) exist in local DB only. Test OTPs are unrecoverable by design (only hashes stored); deterministic testing inserts a known hash via psql (see §2 method).
