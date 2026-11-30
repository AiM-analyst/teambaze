# TeamBaze Authentication Design Audit

Source: `docs/design-references/authentication/stitch_teambaze_ui_ux_flow/` (extracted from
`stitch_teambaze_ui_ux_flow (7).zip`, original HTML + screenshots preserved).
Date: 2026-11-30. Companion spec: the pasted brief in the requesting message.

## 1. Screens inspected (all 6 + matrix)

| # | Directory | Route | Screenshot | Layout |
|---|-----------|-------|------------|--------|
| 1 | `teambaze_sign_in` | `/sign-in` | Light ivory form left, dark stadium visual right | Split 50/50 desktop, stack mobile |
| 2 | `teambaze_sign_up` | `/sign-up` | Same split, testimonial stage right | Split 50/50 |
| 3 | `teambaze_email_verification` | `/verify-email` | 6-box OTP left, safeguarding stage right | Split 50/50 |
| 4 | `teambaze_forgot_password` | `/forgot-password` | Email form + success state, ops visual right | Split 50/50 |
| 5 | `teambaze_password_reset` | `/reset-password` | New-password form, security stage right | Split 50/50 |
| 6 | `teambaze_authentication_states_edge_cases` | (matrix) | 7 state modules: invalid creds, duplicate, complexity, link-sent, reset dispatched, reset complete, button states | Reference only |

An extra `athletic_operations_hub_dashboard` directory is a dashboard reference — **not** an auth screen; ignored for auth work.

## 2. Shared layout (all auth screens)

- **Top bar:** TB monogram + "TeamBaze / Everything Behind the Game" · pill tabs
  Sign In / Register / Recovery · right side SOC2 badge + Support Desk + account icon.
  Our `AuthShell` already reproduces this (tabs + `tb-auth__soc` + Support Desk).
- **Form column:** light Ivory Mist surface, eyebrow pill (uppercase, pulsing dot),
  Space Grotesk H1, muted lede, Google button → "Or … with email" divider, labelled
  inputs, mint pill primary CTA with arrow, trust strip (ivory box), help line.
- **Stage column (desktop only, hidden <1024px):** midnight-navy panel, glow blobs,
  live-telemetry pill, glass message card (kicker/title/body/metrics row), brand footer.
  Our `AuthStage` reproduces this with pure CSS (no external imagery — the Stitch
  stadium photos are replaced by glow/glass treatment per the no-external-images rule).
- **Footer:** 256-bit TLS · GDPR · Athletic Org Certified + copyright.
- **Buttons (State 07):** mint pill / midnight text / arrow; hover = 1.02 scale + halo;
  loading = spinner + verb ("Creating account…") + no re-submit; disabled = dimmed + `cursor-not-allowed`.
- **Fonts:** Space Grotesk headings, Inter body — already loaded via `next/font` in `app/layout.tsx`.

## 3. Per-screen requirements (condensed)

- **Sign in:** Google → divider → email + password (toggle) → remember-30-days + forgot link →
  Sign In → SSO-ready/MFA trust strip. Errors: generic
  "Incorrect email or password…" (State 01), 5-attempt/15-min server lockout, unverified → verify journey.
- **Sign up:** Google → divider → full name, email, password + confirm with live policy
  (8+ chars, number, symbol) → ToS/Privacy/operational-consent checkboxes → Create Account.
  Duplicate → "Email Already Registered" + Sign-in-instead (State 02). No privileged roles from public signup.
- **Verify:** masked email display, 6 separate boxes (auto-advance, paste, backspace nav,
  numeric keyboard), Verify CTA, resend with **server-enforced cooldown**, change-email/back links.
  Success → mark `email_verified_at`, consume token, route onward (no auto club role).
- **Forgot:** email → Send Reset Link → success state "Reset Link Dispatched" + next-steps.
  Always generic response (no enumeration). Token: hashed, single-use, expiring, rate-limited.
- **Reset:** token check → new + confirm with live policy → success "Password updated!" →
  Continue to Sign In. Consume token, revoke all sessions, send security notification.
- **States matrix:** implement all 7 modules as in-route states, not separate pages.

## 4. Claims validation (§21 — must fix before production)

The Stitch copy contains **unverified claims** that must not ship as fact:

| Claim in reference | Status | Action |
|---|---|---|
| SOC 2 Type II / SOC2 badge | Unverified | Keep placement; label demo OR remove until certified |
| GDPR compliant | Unverified | Same — mark aspirational |
| 99.98% uptime SLA | Unverified | Replace with neutral copy |
| 1,200+ / 1,420+ clubs, 2,540+ athletes | Unverified | Replace with neutral copy or remove |
| FIDO2/SMS active, MFA protected | Not implemented | Do NOT render as active; show "awaiting configuration" or omit |
| 256-bit TLS / AES-GCM wording | Misleading as stated | TLS is transport; never "client AES" — use honest wording |
| Named testimonial (person + academy) | Fabricated | Generic placeholder, clearly sample |

Existing pages already repeat several of these (`SOC2 Type II` badge in `AuthShell`,
`99.98%`/`2,540+`/`1,200+` metrics, testimonial quote on sign-up). All flagged for rewrite in Stage 3.

## 5. Existing-architecture audit (§2 — inspected, no new provider needed)

- **Stack:** Next 14 App Router, React 18, TS, hand-rolled CSS + brand tokens.
  Zero-dep constraint holds — auth will use Node `crypto` (scrypt + randomBytes) and
  `fetch` to the Resend REST API. **No new npm packages required.**
- **Schema (Drizzle/Postgres, migration `0000` applied):** `users` (+`normalizedEmail`
  unique, `passwordHash`, `emailVerifiedAt`, `accountStatus`), `sessions`
  (hashed token, expiry, `revokedAt`), `externalIdentities`, `verificationTokens`
  (hashed, single-use, expiring), `passwordResets`, `emailChangeRequests`,
  `loginSecurityEvents`, `auditLogs`, `notifications`/`emailDeliveryLogs`,
  `clubMemberships` + `membership_roles`/`roles`/`permissions`. **No duplicate
  identity tables needed.** Only likely addition: a lightweight rate-limit table
  (or reuse `loginSecurityEvents` with a time-window query — preferred, no migration).
- **Auth pages:** all five routes exist as **visual-only** Server Components with
  `preventDefault` forms and "Demo only" alerts. `AuthShell`/`AuthStage`/`PasswordField`
  are reusable as-is; forms become client components calling API routes.
- **No middleware, no session handling, no Resend integration, no OAuth** — all greenfield.
  Google buttons must be honest "awaiting configuration" until OAuth is wired.
- **Entry points:** `/entry-points` is a static explainer; `/welcome` onboarding is demo-only.
  Role-aware post-auth routing resolves via `getActiveMembership` + RBAC tables (Phase 3 scope).

## 6. Decisions (no new system, no new deps)

1. **Provider: built-in credential auth** on the existing schema (scrypt via Node `crypto`,
   sessions in `sessions` table, HTTP-only `Secure`/`SameSite=Lax` cookies, 30-day opt-in
   vs session-length default). Rationale: schema was designed for exactly this; adding
   Auth.js/Lucia duplicates tables and violates §2.
2. **Email: Resend via direct `fetch`** to `https://api.resend.com/emails` (server-only,
   `RESEND_API_KEY`/`RESEND_FROM_EMAIL` already in `.env.example`). No SDK install.
3. **Google OAuth: UI prepared, clearly marked awaiting configuration** + env placeholders
   and setup steps documented; no fake sign-in.
4. **Rate limiting:** server-side using `loginSecurityEvents` time-window queries
   (5 fails → 15-min lockout); no new table unless load demands it.
5. **Tokens:** `randomBytes(32)` hex for links, 6-digit `randomInt` OTP for email codes;
   SHA-256 hashes stored; single-use (`consumedAt`); 15-min verification / 60-min reset expiry.

## 7. Staged build order (§20 mapped to this repo)

1. ✅ Design audit (this doc). 2. ✅ Architecture audit (§5 above).
3. Shared auth UI: honest trust copy, error/success/loading/disabled states, OTP client component.
4. Sign-up + sign-in API routes + session cookies + middleware/dashboard guard.
5. Verification (OTP + link, resend cooldown, change-email).
6. Forgot + reset (generic responses, session revocation, notification email).
7. State matrix (all 7 modules in-route).
8. Resend templates (brand header, responsive, plaintext fallback, no secrets).
9. Role-aware routing (resolve identity → memberships → roles → workspace selector).
10. Tests (vitest in `packages/database`, route tests in web) + visual verification at 1440/1280/768/390.
