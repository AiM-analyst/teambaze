# Authentication Completion — Phase 1 Inspection

**Status: inspection report. No code changed yet.** Findings come from reading
`packages/auth`, `apps/web/lib/auth.ts`, `apps/web/lib/email.ts`,
`packages/notifications`, every route under `apps/web/app/api/auth/`, the
auth components and the identity tables. Line references are to the current
tree (HEAD `5b3415f` + the uncommitted integration doc).

---

## 1. What is already functional

### 1.1 Email + password authentication (complete)

| Capability | Where | State |
| --- | --- | --- |
| Signup (central account, no club roles) | `api/auth/signup/route.ts` | works — validates policy, hashes password (scrypt), issues OTP **and** link |
| Email verification by 6-digit OTP | `api/auth/verify/route.ts` | works — constant-time compare, single-use |
| Email verification by link | same route | works — 32-byte token, hash looked up |
| Resend | `api/auth/verify/resend/route.ts` | works — 60 s cooldown, prior tokens invalidated |
| Change email | `api/auth/verify/change-email/route.ts` | works |
| Sign-in | `api/auth/signin/route.ts` | works — generic errors, account + IP lockout, session cookie |
| Sign-out | `api/auth/signout/route.ts` | works |
| Forgot / reset password | `api/auth/password/{forgot,reset}` | works — enumeration-safe, 1 h single-use token, revokes all sessions |

Storage discipline is already right: OTP and link tokens are SHA-256 hashes in
`verification_tokens` (single-use via `consumed_at`, 15 min expiry), reset
tokens are hashes in `password_resets`, session tokens are hashes in
`sessions`. Nothing stores a raw credential.

### 1.2 Email delivery (mostly complete)

`apps/web/lib/email.ts` → `@teambaze/notifications`:

- Resend over plain `fetch` (no SDK), `RESEND_API_KEY` server-only.
- Every attempt recorded: `notifications` row + `email_delivery_logs` row
  (`sent` / `queued` / `failed`, provider id, error string).
- Templates exist and are used: `verifyEmailTemplate` (OTP **and** link),
  `passwordResetTemplate`, `passwordChangedTemplate`,
  `welcomeEmailTemplate`, `securityAlertTemplate`,
  `invitationAcceptedTemplate`.
- No key configured → `devLogEmail()` prints the message to the server
  console and the delivery log records `email_not_configured`.

### 1.3 Session and abuse controls (complete)

- `tb_session` httpOnly cookie; 24 h default / 30 d "remember me";
  `secure` in production; hashed token in DB; `revokedAt` support;
  `revokeAllUserSessions` on password change.
- Lockout: 5 failures / 15 min per account → 15 min lock; 10 failures per IP.
- `login_security_events` records login success/failure, reset requested,
  password changed — with IP and user agent.
- Middleware gates `/overview`, `/members`, … on cookie presence only;
  handlers re-validate server-side (correct division).

### 1.4 Existing tests

`packages/auth/src/index.test.ts` (18), `auth-integration.test.ts` (7), plus
113 database and 119 web tests. All green at HEAD.

---

## 2. What is incomplete

### 2.1 Phase 1A — email (wiring done; hardening missing)

| Gap | Detail | Risk |
| --- | --- | --- |
| **No limit on wrong OTP attempts** | `verify/route.ts` accepts unlimited attempts against a live OTP for its 15-minute life | 6-digit space is 10⁶; an attacker with a valid email + IP can brute force. This is the one real security hole in the flow |
| Expired-vs-invalid message is wrong | `const anyEver = candidates.length === 0` labels *"no live token"* as `expired` — including the "never requested / already used" case | confusing UX, minor |
| **Production email fallback** | with no `RESEND_API_KEY`, `dispatchEmail` calls `devLogEmail`, which prints the OTP into the server console regardless of `NODE_ENV` | in production this writes live OTPs to logs |
| No startup signal | nothing tells an operator that email is unconfigured until the first signup | silent failure mode |
| Delivery errors not surfaced consistently | signup/resend return `emailSent`; the user-facing copy does not explain what to do when it is `false` | support burden |
| No transient-failure retry | one `fetch` attempt; a Resend 5xx loses the send | low — recorded honestly, and the resend endpoint exists |

### 2.2 Phase 1B — Google OAuth (not started)

- No `/api/auth/google/*` routes, no OAuth client, no state/PKCE, no token
  exchange, no userinfo call, no linking policy, no session creation.
- `external_identities` table exists (provider, provider_subject, user_id) but
  has **indexes only — no unique constraint** on `(provider, provider_subject)`,
  so two rows could point at the same Google account.
- UI: the "Continue with Google" buttons exist but are hard-coded `disabled`
  with "Google sign-in is being configured" (`SignInForm.tsx:68`,
  `SignUpForm.tsx:96`).
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` are in `.env.example` and unused.

### 2.3 Phase 1C — MFA (columns only)

- `users.mfa_enabled` and `users.mfa_secret_encrypted` exist. **Nothing reads
  or writes them**; despite the name, no code encrypts anything, so using the
  column today would store a plaintext secret.
- No TOTP implementation, no enrollment, no QR, no challenge, no recovery
  codes, no disable flow, no rate limiting, no UI, no tests.

---

## 3. Required environment configuration

All values are server-side. **Nothing is ever pasted into chat, committed, or
printed** — set them directly in the file/console named below.

| Variable | Where it belongs | Required for | Notes |
| --- | --- | --- | --- |
| `DATABASE_URL` | `.env` (local), host env (prod) | everything | already set |
| `APP_URL` | `.env` | links in emails, OAuth redirect base | must match how you reach the app: `http://localhost:3000` locally, `https://<your-domain>` in production |
| `RESEND_API_KEY` | `.env` | sending mail | from the Resend dashboard |
| `RESEND_FROM_EMAIL` | `.env` | sender identity | must be an address on a **verified domain** in Resend |
| `GOOGLE_CLIENT_ID` | `.env` | Google sign-in | from Google Cloud Console → Credentials → OAuth client (Web) |
| `GOOGLE_CLIENT_SECRET` | `.env` | Google sign-in | same screen; keep server-side only |
| *(Google console)* Authorised redirect URI | Cloud Console, **not** `.env` | callback | `http://localhost:3000/api/auth/google/callback` for dev, `https://<your-domain>/api/auth/google/callback` for prod — both can be registered on one client |
| `GOOGLE_OAUTH_REDIRECT_URL` *(optional)* | `.env` | override | only if the callback must differ from `${APP_URL}/api/auth/google/callback` |
| `MFA_SECRET_KEY` *(new)* | `.env` | encrypting TOTP secrets at rest | base64, 32 bytes — generate locally with `openssl rand -base64 32`; losing it locks enrolled users out of TOTP (recovery codes still work) |
| `MFA_SECRET_KEY_VERSION` *(new, optional)* | `.env` | key rotation | integer, defaults to `1` |

`.env.example` will be updated with names + placeholder text only. Existing
values are preserved.

Production notes: `NODE_ENV=production` makes session cookies `Secure` and
will make the email layer refuse to write message bodies to logs. `APP_URL`
must be the public HTTPS origin or verification links will point at localhost.

---

## 4. Exact implementation plan

### 4.1 Phase 1A — email hardening (small, surgical)

1. **OTP attempt limiting** — count failed verification attempts per account
   and per IP in `login_security_events` (`otp_failed`); after 5 in 15 minutes
   refuse further attempts with 429 and a "request a new code" message; a
   successful verification clears live tokens as today. No new tables.
2. **Correct expiry messaging** — distinguish *"wrong code"* from *"no live
   code"*, and say "expired or already used — request a new one" for the latter.
3. **Production-safe email** — `devLogEmail` becomes a no-op unless
   `NODE_ENV !== "production"`; the fallback records `email_not_configured`,
   returns `sent: false`, and logs one line naming the missing env var (no body,
   no OTP).
4. **One retry on transient provider failure** — only for network/5xx, once,
   then record `failed` with the provider's message. (No queue dependency.)
5. **Startup check** — a small `assertEmailConfig()` called by the notification
   dispatcher logs a single explicit warning (once per process) when
   `RESEND_API_KEY`/`RESEND_FROM_EMAIL` are missing in production.
6. Tests: OTP lockout (unit + route contract), expiry message, dev/prod
   email behaviour, retry.

### 4.2 Phase 1B — Google OAuth

1. **Migration** — unique index on `external_identities (provider,
   provider_subject)`; add `provider_email` (nullable) for the linking audit
   trail. Additive only.
2. **`packages/auth`** — pure OAuth helpers, unit tested:
   state generation + verification (single-use, cookie-bound), PKCE
   (`code_verifier`/`S256` challenge), authorization-URL builder,
   token/userinfo response parsing and validation (pure functions, no network).
3. **Routes** — `GET /api/auth/google/start` (state + PKCE cookies, redirect) and
   `GET /api/auth/google/callback` (exchange, fetch userinfo, decide, create
   session, redirect). Both server-only; no tokens stored beyond the request.
4. **Linking policy** — implemented literally:
   - Google subject already linked → sign that user in.
   - No link, but `email_verified === true` from Google **and** the address
     matches an existing local account → link the identity to that account,
     then sign in (recorded in `login_security_events` as
     `oauth_account_linked`).
   - No match → create a new account (`email_verified_at` set from Google's
     verified claim), issue a welcome email, no club roles.
   - Unverified Google email that matches an existing local account →
     **refuse to link**, return to sign-in with a clear message. Never merge
     on an unverified claim.
5. **Errors and cancellation** — `error=access_denied` (user cancelled),
   `invalid_request`, state mismatch, token-exchange failure, missing
   userinfo, account suspended → each redirects to `/sign-in?error=<code>`
   with a human message; every failure recorded.
6. **UI** — enable both buttons when the server reports Google is configured
   (a prop from the page, not a new `NEXT_PUBLIC_` value); keep them disabled
   with the existing note otherwise.
7. Tests: helper units, callback contract against a fake token endpoint,
   linking matrix (verified/unverified × existing/new), state mismatch.

### 4.3 Phase 1C — MFA

1. **Crypto** — `packages/auth/src/mfa.ts`: AES-256-GCM seal/open for the TOTP
   secret (same discipline as the integrations doc: version tag, AAD bound to
   the user id). `MFA_SECRET_KEY` required; absent → MFA endpoints return 503
   rather than storing plaintext.
2. **TOTP** — RFC 6238, SHA-1, 6 digits, 30 s step, ±1 step drift, implemented
   with `node:crypto` (no dependency), unit-tested against RFC test vectors.
3. **Enrollment** — `POST /api/auth/mfa/enroll` (authenticated): generate
   secret, store **encrypted** with `mfa_enabled = false`, return `otpauth://`
   URI + secret for manual entry and the QR payload; `POST
   /api/auth/mfa/enroll/verify` requires a valid code before flipping
   `mfa_enabled = true`, then issues 10 recovery codes **once**.
4. **Recovery codes** — new table `mfa_recovery_codes` (user_id, code_hash
   unique, used_at): SHA-256 hashes only, single-use, regenerated on
   re-enrollment, invalidated on disable.
5. **Challenge at sign-in** — when `mfa_enabled`, sign-in does not mint a
   session: it returns `{ mfaRequired: true }` and sets a 5-minute
   `tb_mfa` cookie holding a random challenge token (hash in
   `verification_tokens`, purpose `mfa_challenge`).
   `POST /api/auth/mfa/verify` accepts `{ code }` or `{ recoveryCode }`,
   consumes the challenge, rate-limits failures (5 / 15 min per account → 429
   and challenge invalidated), then creates the session exactly as sign-in does.
6. **Disable / re-enroll** — `POST /api/auth/mfa/disable` requires password +
   a valid TOTP or recovery code, clears the secret, deletes recovery codes,
   revokes other sessions.
7. **Session/device security** — sessions already record IP/UA and support
   revocation; add `GET /api/auth/sessions` + `POST /api/auth/sessions/revoke`
   (own sessions only) so a user can see and kill devices after an MFA change.
8. Tests: TOTP vectors, drift window, replay rejection, recovery-code
   single-use, challenge expiry, lockout, disable requires proof, and
   "secret never returned after enrollment".

### 4.4 QR codes — one decision needed

Rendering a scannable QR needs an encoder. Options:

- **(a)** add the `qrcode` package (MIT, small) — approved dependency needed;
- **(b)** ship enrollment with the `otpauth://` URI, the secret in grouped text
  and a "paste into your authenticator" fallback — no QR image.

Plan: implement (b) now so MFA is complete and usable, and add (a) as a
drop-in once you approve the dependency. I will not send the secret to any
third-party QR service.

### 4.5 Phase 2 outline (after Phase 1 is verified)

Dashboard shell exists; pages are currently demo placeholders. Sequence:
1. Overview — real counts from `club_memberships`, `teams`, `fixtures`,
   `payments` scoped by `withClubAccess`.
2. Members — list/detail on the Milestone 3–4 APIs (already complete), plus the
   pending/approve/suspend UI and role editor.
3. Teams + Fixtures — the missing write APIs first, then the pages.
4. Settings — club profile/settings (API exists), then integrations.
5. Each page: server component → `requireClubAccess` → real query; no static
   metrics, no placeholder success states.

---

## 5. Verification plan

- Unit: OAuth helpers, TOTP, MFA crypto, OTP throttling, email behaviour.
- Contract: signup → OTP → verify → sign-in; wrong/expired/locked OTP; resend;
  reset; Google linking matrix against a faked provider; MFA enroll →
  challenge → recovery → disable.
- Suites: `packages/auth`, `packages/database` (against `teambaze_test`),
  `apps/web`; then both `tsc --noEmit` and `next build`.
- No dev or production data touched; financial seed rows untouched.

---

## 6. Implementation results (Phase 1, delivered)

### 6.1 Phase 1A — email hardening

| Change | Where |
| --- | --- |
| One immediate retry on transient Resend failures (network / 429 / 5xx); auth failures never retried | `packages/notifications/src/index.ts` |
| `ResendError` now carries `status` + `retryable` | same |
| No email body or recipient is logged in production | `devLogEmail` |
| Missing config: one explicit startup warning per process; production records `failed`, never writes the OTP to logs | `apps/web/lib/email.ts` |
| Wrong-OTP throttle: 5 failures per account (20 per IP) in 15 min → 429, then a fresh code is required | `apps/web/app/api/auth/verify/route.ts` |
| Correct expiry copy (expired/already used vs wrong code) | same |

### 6.2 Phase 1B — Google OAuth

| Piece | Where |
| --- | --- |
| Pure protocol helpers: state, PKCE S256, authorization URL, token/userinfo parsing, linking decision, cookie builders, error codes | `packages/auth/src/oauth.ts` |
| `GET /api/auth/google/start` — state + verifier + next cookies (httpOnly, 10 min, `/api/auth/google`), 307 to Google | `apps/web/app/api/auth/google/start/route.ts` |
| `GET /api/auth/google/callback` — state check, token exchange, userinfo, link/sign-up/sign-in, session, every failure → `/sign-in?error=<our code>` | `apps/web/app/api/auth/google/callback/route.ts` |
| Migration `0001_mfa_and_oauth.sql` — unique `(provider, provider_subject)`, `provider_email` | `packages/database/drizzle/` |
| Buttons enabled only when the server reports Google configured; error codes rendered as human copy | `SignInForm`, `SignUpForm`, sign-in page, sign-up page |

Linking rule implemented exactly: existing link signs in; verified Google email matching a local account links and signs in; otherwise a new verified account is created; an unverified Google email **never** links.

### 6.3 Phase 1C — MFA

| Piece | Where |
| --- | --- |
| AES-256-GCM sealing with version tag + AAD bound to the user id; keyring from `MFA_SECRET_KEY`; fails closed | `packages/auth/src/mfa.ts` |
| TOTP RFC 6238 (SHA-1, 6 digits, 30 s, ±1 step) + replay rejection via `mfa_last_used_step` | same |
| Recovery codes: 10 per enrollment, unambiguous alphabet, SHA-256 hashed, single-use | same |
| `POST /api/auth/mfa/enroll` → otpauth URI + secret (once) | `apps/web/app/api/auth/mfa/enroll/route.ts` |
| `POST /api/auth/mfa/enroll/verify` → enables MFA, returns recovery codes once | `…/enroll/verify/route.ts` |
| `POST /api/auth/mfa/verify` → second factor, 5 failures → challenge destroyed | `…/mfa/verify/route.ts` |
| `POST /api/auth/mfa/disable` → password **+** code, revokes other sessions | `…/mfa/disable/route.ts` |
| Sign-in mints a 5-minute challenge instead of a session when MFA is on | `api/auth/signin/route.ts` |
| `GET/POST /api/auth/sessions` — list own sessions, revoke one or all others | `api/auth/sessions/route.ts` |
| Migration: `mfa_recovery_codes`, `users.mfa_enrolled_at`, `users.mfa_last_used_step` | `0001_mfa_and_oauth.sql` |
| Two-step sign-in UI (TOTP or recovery code) | `SignInForm` |

### 6.4 Verification actually run

- `packages/auth`: **64 passed** (18 existing + 19 OAuth + 27 MFA, including the RFC 6238 vectors).
- `packages/notifications`: **10 passed** (6 new: retry/backoff classification, prod log silence).
- `packages/database` on `teambaze_test`: **119 passed** (6 new auth-schema tests; 113 pre-existing unchanged).
- `apps/web`: **119 passed**; `tsc --noEmit` clean in web, auth, database, notifications; `next build` succeeds.
- Live HTTP against `teambaze_test` (port 3100, production mode, throwaway MFA key):
  enroll unauth 401 · enroll returns otpauth URI · wrong code 400 · real code enables + 10 recovery codes ·
  re-enroll 409 · sign-in returns `mfaRequired` with no session · TOTP verify mints session ·
  challenge replay 400 · recovery code works once, reuse 401 with attempts remaining ·
  sessions list 200 · disable with wrong password 401 · disable with valid code 200 and revokes other sessions ·
  sign-in afterwards mints a session directly · Google start 307 with PKCE cookies ·
  callback without state → `google_state_invalid` · cancelled → `google_cancelled`.
  Fixtures and temporary scripts deleted; the test user removed.

**Not verified live:** a full Google round-trip against Google itself — this sandbox has no real
OAuth client, so the token-exchange and userinfo calls were exercised only through their parsers
and the decision matrix. That is the one item that needs a real client to confirm.

### 6.5 QR codes

Not rendered: generating a scannable QR needs an encoder dependency. Enrollment returns the
`otpauth://` URI (the exact QR payload) plus the grouped secret for manual entry, so MFA is fully
usable today. Add `qrcode` (or similar) on approval for the image.

---

## 7. Phase 2 — Club Admin workspace sequence

Current state: every dashboard page (`overview`, `members`, `teams`, `fixtures`,
`calendar`, `seasons`, `payments`, `reports`, `website`, `settings`, `ask-ai`)
renders a static demo layout with `DemoBanner` and Figma sample figures.

Read/write APIs that already exist: club profile (`GET/PATCH /clubs/:id`),
settings (`GET/PATCH …/settings`), teams (read), members (read + create,
approve, suspend, reinstate, roles). Missing: teams/fixtures write,
seasons/venues write, payments/finance read, reports aggregation.

Proposed order (each step ships a real page backed by real queries):

1. **Shell truth pass** — server layout resolves the user + active club via
   `requireClubAccess`; a club switcher for multi-club users; remove
   `DemoBanner` from pages as each one goes live.
2. **Overview** — real KPIs from `club_memberships` (by status), `teams`,
   `fixtures` (upcoming), `invoices` (outstanding) scoped to the authorised
   club; empty states instead of sample numbers.
3. **Members** — list/detail on the existing APIs, with pending/approve/
   suspend/reinstate and the role editor (Milestone 4 endpoints are complete).
4. **Teams** — needs `POST/PATCH /teams` plus squad membership endpoints;
   then the team pages.
5. **Fixtures + calendar** — needs fixture write endpoints and a season
   scoping rule; then the schedule views.
6. **Settings** — wire the existing profile/settings APIs, then the
   Integrations surface (cricket adapter work is a separate, later track).
7. **Payments/reports** — read-only summaries first; both need API work and
   must never show placeholder totals.

Dependency note: steps 1–3 and 6 are UI-only against complete APIs; steps 4–5
and 7 need new endpoints first, which is why they come later.

### 6.6 QR enrollment (added after Phase 1 sign-off)

- Dependency: `qrcode@^1.5.4` (+ `@types/qrcode` as a dev dependency) in the
  `apps/web` workspace only.
- `apps/web/lib/qr.ts` renders the existing `otpauth://` URI to a PNG data URL
  (240 px, error correction M, brand dark/mid palette). It asserts the result is
  a PNG data URL and does **not** contain the URI, refuses any non-`otpauth://totp/`
  payload, and returns `{dataUrl: null, error}` instead of throwing — so a
  rendering failure degrades to manual entry rather than breaking enrollment.
- `POST /api/auth/mfa/enroll` now returns `qr` (data URL) and `qrError`, still
  with `secret` for manual fallback and `Cache-Control: no-store`. The URI and
  payload are never logged.
- `components/security/MfaEnrollment.tsx` (client) drives enrollment on the
  Settings → Security tab: QR image, grouped manual key, code confirmation, then
  the one-time recovery codes. MFA remains pending until `…/enroll/verify`
  succeeds; the settings tab reflects the user's real `mfa_enabled` state.
- Tests: `apps/web/lib/qr.test.ts` (8) — PNG output, no secret/URI leakage,
  distinct codes, non-otpauth rejection, long payload, encoder failure, and a
  data URL that would leak the payload; `apps/web/lib/mfa-enrollment.test.ts` (7,
  runs against `teambaze_test`) — starts pending, wrong code stays pending,
  activation requires an enrollment, recovery codes stored hashed and issued
  once, second enrollment refused, replay refused.
- Live check: `POST …/mfa/enroll` returned a 5,474-character PNG data URL with
  no `otpauth` substring, `no-store`, and the database still showed
  `mfa_enabled = false` with a sealed secret after it; Settings rendered the
  Security tab with the real "Two-factor off" state.
