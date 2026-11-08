# TeamBaze Security

## Tenant isolation (mandatory)

Every request validates: authenticated user → active club → membership →
required permission. Frontend checks are UX only; enforcement is server-side.
RLS is an additional safeguard under evaluation, not a substitute.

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
