# TeamBaze Database

PostgreSQL. Every schema change ships as a migration (Phase 2+).

## Core entities

| Table | Notes |
|---|---|
| `clubs` | One row per club (tenant). Sport field supports multi-sport future. |
| `users` | Global user identity. |
| `club_memberships` | User ↔ club with roles. A user may belong to many clubs with different roles. |
| `seasons` | Club seasons; records attach to a season where relevant. |
| `members` | Club-scoped membership database. |
| `teams` | Club-scoped teams/squads. |
| `fixtures` | Club-scoped fixtures, training, availability. |
| `payment_requests` | Categorized requests (dues, matchday, sponsorships, fundraising, merchandise, operations, travel, events, equipment). |
| `transactions` | Provider-confirmed or manually-verified only. Idempotent webhook ingestion. |
| `website_sites` | `draft_config` vs `published_config`; public render reads published only. |

## Rules

- Every club-owned table carries `club_id`.
- RLS evaluated as defense-in-depth; application checks are authoritative.
- Money fields: integer minor units + currency code. Never floats.
- Webhook events stored raw with idempotency keys before processing.
