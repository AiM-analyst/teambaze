# TeamBaze Security

## Tenant isolation (mandatory)

Every request validates: authenticated user → active club → membership →
required permission. Frontend checks are UX only; enforcement is server-side.
RLS is an additional safeguard under evaluation, not a substitute.

## Dual-entry and domain rules (AD-002)

- A domain resolves **tenant context only** — it is never proof of authorization.
  Every protected request independently verifies identity, club membership,
  active role, and permissions.
- One shared authentication and session infrastructure serves the central portal
  and all club domains. Do not assume cookies share across unrelated custom
  domains — design cross-domain login/redirect so session tokens are validated
  server-side and scoped to (user, club) on every request.
- Club context from the entry point is preserved through login and used to
  select the workspace; switching clubs requires an authorised switcher that
  re-validates membership.
- `club_domains` entries must be verified (ownership token) before resolving;
  unverified or unknown domains fall back to a safe default (central portal /
  404) and never to another club's data.

## Secrets

- No hard-coded API keys. `.env` never committed (see `.env.example`).
- Stripe webhook secrets validated per event; OpenAI/storage keys server-side only.

## Payments

- Completed = provider-confirmed or authorized manual verification. Nothing else.
- Webhook signature validation + idempotent processing (idempotency keys stored).
- Refunds require permission + audit log.

## AI

- Permission-aware tools only; no direct database access.
- Preview + explicit confirmation for financial changes, publishing,
messaging, and permission changes.
- Never claim completion without system confirmation.

## General

- Server-side validation everywhere; strict TypeScript; migrations for schema;
automated tests; error handling + logging; responsive + accessible UI.
- No fake production integrations; no silent destructive changes;
no mock data in production paths unless explicitly marked demo.
