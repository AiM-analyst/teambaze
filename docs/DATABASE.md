# TeamBaze Database

PostgreSQL 17 (Docker) + Drizzle ORM. One shared database, one central
identity system, every club-owned row carrying `club_id`.

## Layout

```text
packages/database/
├── drizzle.config.ts        # drizzle-kit (schema → ./drizzle SQL)
├── drizzle/0000_*.sql       # initial migration (55 tables, 28 enums)
├── src/
│   ├── client.ts            # server-only pooled connection (global reuse)
│   ├── tenant.ts            # requireActiveMembership / getUserClubIds
│   ├── migrate.ts / check.ts/ seed/index.ts
│   └── schema/              # enums, users, clubs, memberships, roles,
│                            # sports, teams, staff, competitions, training,
│                            # finance, websites, notifications, files, audit
└── tests/                   # tenant-isolation, rbac, security (need DB)
```

## Connection

Server-side only. `DATABASE_URL=postgresql://teambaze:PASSWORD@localhost:5432/teambaze`.
Never `NEXT_PUBLIC_`. The client is a lazily-created process singleton
(`globalThis` cached for Next.js dev reloads), `prepare: false` so it is
PgBouncer-safe. Pool knobs: `DB_POOL_MAX` (default 10),
`DB_POOL_IDLE_TIMEOUT`, `DB_CONNECT_TIMEOUT`. Production pooling: put
PgBouncer in transaction mode in front of Postgres; see DATABASE-SETUP.md.

## Tables (55)

Identity & auth: `users`, `sessions`, `external_identities`,
`verification_tokens`, `password_resets`, `email_change_requests`,
`login_security_events`. Raw tokens are never stored — SHA-256 hashes only,
single-use, expiring. Passwords (built-in path only) are hashes; null when an
external provider owns credentials.

Tenancy & RBAC: `clubs`, `club_memberships` (filtered unique index: one ACTIVE
row per user+club), `roles` (platform/club scopes), `permissions`
(`resource.action`), `role_permissions`, `membership_roles`,
`permission_overrides` (deny wins), `platform_admins`.

Sports & squads: `sports`, `teams`, `team_memberships` (history-preserving),
`player_profiles` (no medical detail), `parent_guardian_relationships`
(verified-only access, revocable).

Access workflows: `staff_profiles`, `invitations` (email-bound, hashed,
expiring), `registration_codes` (hashed, route-only — never admin),
`registration_applications` (pending → approved/rejected/cancelled + reviewer).

Competition: `seasons`, `venues`, `fixtures` (reschedule-safe, history kept),
`competitions`, `competition_entries`, `competition_stages` (JSONB config per sport).

Training: `training_sessions`, `attendance_records` (unique session+user).

Finance (minor-unit integers, never floats): `financial_categories`,
`invoices`, `invoice_items`, `payments` (idempotency keys, Stripe refs without
Stripe dependence), `payment_allocations`, `payment_plans`, `sponsorships`,
`donations`, `refunds`, `financial_transactions` (append-only ledger).
Club deletion is `RESTRICT`ed where money is involved — history survives.

Platform: `club_websites`, `website_themes`, `website_pages`,
`website_page_versions`, `website_navigation`, `website_domains`
(verification state + method + timestamps), `website_publications`;
`notification_events`, `notifications`, `notification_preferences`,
`email_delivery_logs` (Resend state machine, no secrets); `media_assets`
(R2 object refs + metadata, never blobs); `audit_logs` (append-only,
INSERT+SELECT for the app role — see migration footer).

## Key constraints & indexes

- `users.normalized_email` unique + `lower(email)` unique index.
- `clubs.slug` unique; `teams` unique per `(club_id, slug)`.
- `club_memberships`: filtered unique `(club_id, user_id) WHERE active`.
- `attendance_records` unique `(session_id, user_id)`.
- `payments` / `financial_transactions`: unique idempotency keys.
- `invoices` unique per `(club_id, invoice_number)`.
- Indexes on every `club_id`, `user_id`, `status`, `scheduled_at`,
  `invited_email`, `domain`, `audit_logs(created_at)`, plus composite
  `(club_id, user_id)` and `(club_id, status)` shapes. See
  docs/DATABASE-ARCHITECTURE.md for the full matrix.

## Money

Minor units everywhere (`amountDue 2500` = £25.00), ISO currency codes,
provider refs, idempotency keys. A payment is confirmed only by provider
confirmation or authorized manual verification. No card numbers/CVVs ever.

## What is NOT implemented here

Authentication flows, Resend sending, Stripe webhooks, R2 uploads — the schema
provides the integration boundaries (token hashes, delivery logs, provider
refs, object keys); the integrations themselves are separate phases.
