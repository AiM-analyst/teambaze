# TeamBaze Database Architecture

## Principles

1. One central `users` table — never per-role duplicates.
2. A club IS the tenant; every club-owned row carries `club_id`.
3. Membership (`club_memberships`) is distinct from account (`users`).
4. Roles attach to memberships; permissions are checked on the backend.
5. Money in minor units; tokens hashed; audit append-only.

## Entity relationship (Mermaid)

```mermaid
erDiagram
  users ||--o{ club_memberships : "belongs via"
  clubs ||--o{ club_memberships : "tenants"
  club_memberships ||--o{ membership_roles : "has"
  roles ||--o{ membership_roles : "granted as"
  roles ||--o{ role_permissions : "grants"
  permissions ||--o{ role_permissions : "granted by"
  club_memberships ||--o{ permission_overrides : "overridden by"
  users ||--o{ sessions : "signs in"
  users ||--o{ verification_tokens : "verifies"
  users ||--o{ password_resets : "recovers"
  clubs ||--o{ teams : "fields"
  teams ||--o{ team_memberships : "squads"
  users ||--o{ team_memberships : "plays for"
  users ||--o{ player_profiles : "profiled as"
  users ||--o{ parent_guardian_relationships : "parents"
  users ||--o{ parent_guardian_relationships : "children"
  clubs ||--o{ invitations : "invites to"
  clubs ||--o{ registration_codes : "registers via"
  clubs ||--o{ registration_applications : "reviews"
  clubs ||--o{ seasons : "seasons"
  clubs ||--o{ fixtures : "fixtures"
  clubs ||--o{ venues : "hosts at"
  clubs ||--o{ competitions : "competes in"
  clubs ||--o{ training_sessions : "trains"
  training_sessions ||--o{ attendance_records : "attended"
  clubs ||--o{ invoices : "bills"
  invoices ||--o{ invoice_items : "itemised"
  invoices ||--o{ payment_allocations : "settled by"
  payments ||--o{ payment_allocations : "settles"
  clubs ||--o{ payments : "receives"
  clubs ||--o{ financial_transactions : "ledgers"
  clubs ||--o{ club_websites : "publishes"
  club_websites ||--o{ website_pages : "contains"
  website_pages ||--o{ website_page_versions : "versioned as"
  club_websites ||--o{ website_domains : "served at"
  users ||--o{ notifications : "notified"
  notifications ||--o{ email_delivery_logs : "delivered as"
  clubs ||--o{ media_assets : "stores"
  clubs ||--o{ audit_logs : "audited"
```

## Relationship & delete rules

- `users` → memberships, sessions, tokens: `CASCADE` (account removal cleans
  credentials; audit rows use `SET NULL` so history survives).
- `clubs` → operational rows (teams, fixtures, training, codes, invitations,
  websites, media): `CASCADE` (club teardown removes operations).
- `clubs` → `invoices`, `payments`, `financial_transactions`, `donations`,
  `refunds`: `RESTRICT` (money and audit history are never cascade-deleted).
- `clubs.owner_user_id`, reviewer/approver FKs: `SET NULL` (people leave,
  records stay).
- `roles` referenced by `membership_roles`: `RESTRICT` (cannot delete a role
  still in use).

## Index matrix

| Table | Index | Why |
|---|---|---|
| users | unique(normalized_email), unique(lower(email)), (account_status) | login + admin filtering |
| clubs | unique(slug), (status), (owner) | routing + ops |
| club_memberships | (club_id), (user_id), (status), unique active (club,user) | tenant checks |
| membership_roles / overrides | (membership_id), unique(membership,role/perm) | RBAC lookups |
| teams | (club_id), unique(club,slug) | scoping + routing |
| team_memberships | (team_id), (user_id), (club_id) | squad queries |
| player_profiles | unique(user,club), (club_id) | one profile per club |
| guardians | (parent),(child),(club), unique triple | parent scoping |
| invitations | (club_id),(invited_email),(expires_at) | acceptance flow |
| registration_codes | (club_id) | route lookup |
| seasons | (club_id), unique(club,name) | season pickers |
| fixtures | (club_id),(season_id),(scheduled_at),(home/away) | calendar queries |
| training_sessions | (club_id),(team_id),(starts_at) | schedule queries |
| attendance_records | (session),(user), unique(session,user) | dedupe |
| invoices | (club_id),(status),(billed_user), unique(club,number) | billing queues |
| payments | (club_id),(status),(provider_ref), unique(idempotency) | webhook safety |
| financial_transactions | (club_id),(created_at) | ledger scans |
| website_domains | (domain) unique, (website_id) | domain resolution |
| notifications | (user),(club),(status) | inbox + retries |
| email_delivery_logs | (notification),(status) | delivery tracking |
| media_assets | (club_id),(uploaded_by) | library queries |
| audit_logs | (club_id),(created_at),(actor),(action) | investigations |

## RBAC catalogue

Platform scope: `platform_admin`. Club scope: `club_owner`, `club_admin`,
`webmaster`, `finance_officer`, `coach`, `team_manager`, `player`, `parent`,
`fan`, `general_member`. Permissions follow `resource.action`
(`club.view`, `members.approve`, `finance.manage`, `website.publish`, … —
20 seeded). Deny overrides beat grants. Enforcement order per request:
user → club → membership → permission (see MULTI-TENANT-SECURITY.md).

## Data retention

Financial and audit rows are never deleted by application code. Membership
history (`team_memberships.left_at`, guardian `revoked`) is closed, not
removed. `users.deleted_at` supports soft deletion; hard deletion cascades
credentials but audit actor refs null out.
