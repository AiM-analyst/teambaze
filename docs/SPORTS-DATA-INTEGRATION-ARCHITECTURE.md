# External Sports Data Integration — Revised Architecture (BYOK)

**Status: architecture document, revision 2. Nothing here is implemented.**
No schema, seed, route, worker or dependency has been added. This revision
folds in the eight confirmed decisions and the additional requirements from
the review; where the first draft proposed otherwise, the confirmed decision
wins and the change is called out.

**Scope.** Clubs bring their own API credentials from an external sports-data
provider. TeamBaze imports supported data and keeps it in sync. **Cricket is
the first sport.** No internal league management, no hardcoded provider, no
ball-by-ball scoring in the first release.

## Confirmed decisions carried into this revision

| # | Decision | Where it lands |
| --- | --- | --- |
| 1 | AES-256-GCM via `node:crypto`; server-only env key; key versioning; AAD bound to `integration_id` + `club_id` + `provider_key`; KMS-migration ready; never exposed | §4 |
| 2 | Explicit manual vs imported provenance; central external-entity map; imported records traceable to their integration; manual overrides + conflict handling | §1.3, §1.4 |
| 3 | Structured `fixture_innings` table (not one JSONB blob); Test/ODI/T20 where supplied; innings, scores, wickets, overs, extras, targets, results; provider metadata kept separately; **no ball-by-ball** | §5 |
| 4 | External opponents are **not** auto-created as club teams; external participants + mapping to local teams; tenant ownership preserved; club directory not polluted | §5.2 |
| 5 | One connection per club/provider account; a connection subscribes to many competitions; key entered once | §1.1, §1.5 |
| 6 | `integrations.view` / `integrations.manage`, club-scoped, deny-overrides compatible, seeded | §8.1 |
| 7 | BullMQ + ioredis approved; separate worker process; scheduled sync; classified retries; rate limits; no concurrent duplicate imports; sync history | §7 |
| 8 | Teams Management UI deferred; a future Integrations interface for setup, competition selection, team mapping, sync monitoring | §8.4 |

Facts these decisions rest on (from the inspection of the current codebase,
re-verified — see Appendix A): 55 tables and **zero** integration/provider/
credential tables, **no** `external_id` anywhere, **no** way to distinguish
imported from manual rows, and no BullMQ/ioredis/worker code (`workers/jobs/
index.ts` is `export {};`).

---

## 1. Revised schema proposal

Ten new tables, six additive column changes, and **no destructive change to
any existing table**. Every club-owned row carries `club_id`, matching the
existing tenancy convention.

### 1.1 `club_integrations` — one connection per club/provider account

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK | |
| `club_id` | uuid → `clubs` **cascade** | tenant key |
| `provider_key` | varchar(64) | adapter registry key, e.g. `acme_cricket`; not a FK — providers are code |
| `label` | varchar(100) | admin-facing name ("First XI league – Acme") |
| `sport_id` | uuid → `sports` set null | `cricket` today |
| `status` | enum `integration_connection_status` | `draft`,`verifying`,`active`,`error`,`disabled` |
| `auth_scheme` | varchar(32) | `api_key` / `api_key_secret` / `oauth2` (from adapter) |
| `credential_ciphertext` | text null | sealed blob, §4 |
| `credential_key_version` | smallint null | which key sealed it |
| `credential_hint` | varchar(8) null | **last 4 characters only**, for UI recognition |
| `credential_updated_at` | timestamptz null | |
| `provider_account_ref` | varchar(191) null | identity of the provider account/subscription returned by `verifyConnection` |
| `config` | jsonb default `{}` | non-secret adapter settings (base URL override, timezone preference) |
| `capabilities` | jsonb default `{}` | snapshot of what this provider can supply, for the UI |
| `verified_at`, `verified_by` | timestamptz, uuid → `users` set null | |
| `last_sync_at`, `last_sync_status` | timestamptz, enum null | denormalised for the list view |
| `consecutive_failures` | smallint default 0 | circuit breaker |
| `disabled_at` | timestamptz null | soft delete; credentials wiped |
| `created_by`, `created_at`, `updated_at` | uuid → `users` set null, timestamps | |

Constraints: unique `(club_id, provider_key, label)`; **partial unique
`(club_id, provider_key, provider_account_ref)` where `provider_account_ref`
is not null** — that is what enforces "one connection per provider account"
while still allowing several differently-labelled connections before the
first verification.

Deleting a connection **wipes the ciphertext and sets `disabled`**; imported
rows stay (they belong to the club, not to the provider).

### 1.2 `integration_subscriptions` — many competitions per connection

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK | |
| `club_id`, `integration_id` | uuid → `clubs`/`club_integrations` cascade | |
| `competition_external_id` | text | provider id |
| `competition_name` | varchar(200) | denormalised for display when the provider is unreachable |
| `season_external_id` | text null, **default `''`** | normalised to `''` so the unique index works |
| `local_competition_id` | uuid → `competitions` set null | set when the club optionally links to a local competition |
| `tracked_participants` | jsonb default `[]` | external participant ids whose fixtures matter (normally the club's own team) |
| `enabled` | boolean default true | |
| `sync_interval_minutes` | smallint default 15 | scheduler reads this |
| `last_synced_at`, `last_run_status` | timestamptz, enum null | |
| `created_at`, `updated_at` | timestamptz | |

Unique `(integration_id, competition_external_id, season_external_id)`.
This table is the answer to decision 5: the API key lives once on the
connection; competitions are rows.

### 1.3 `integration_external_participants` — opponents without polluting `teams`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK | |
| `club_id`, `integration_id` | uuid, cascade | |
| `sport_id` | uuid → `sports` set null | |
| `external_id` | text | provider's team/participant id |
| `name`, `short_name` | varchar(200), varchar(64) | as supplied |
| `kind` | varchar(32) | `club`,`national`,`franchise`,`other` (free text: providers differ) |
| `country` | varchar(64) null | |
| `linked_team_id` | uuid → `teams` **set null** | set only when the club maps it to one of its own teams |
| `external_metadata` | jsonb default `{}` | provider payload subset |
| `first_seen_at`, `last_synced_at` | timestamptz | |

Unique `(integration_id, external_id)`; index `(club_id)`.

**Decision 4 in practice:** opponents live here and are *never* written into
`teams`. A club's own team may be linked (`linked_team_id`) or left external;
either way `teams` only ever contains teams the club itself created or
explicitly adopted.

### 1.4 `integration_entity_map` — the dedupe and provenance spine

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK | |
| `club_id`, `integration_id` | uuid, cascade | |
| `entity_type` | enum `integration_entity_type` | `competition`,`season`,`participant`,`fixture`,`venue`,`standing_row` |
| `external_id` | text | |
| `local_table` | varchar(64) | `teams`, `fixtures`, `competitions`, … |
| `local_id` | uuid | |
| `data_source` | enum `data_source` | `imported` (created by sync) / `manual_linked` (admin mapped an existing row) |
| `manual_override_fields` | text[] default `{}` | fields the club pinned; sync never overwrites them |
| `last_synced_hash` | varchar(64) null | SHA-256 of the normalised payload last written — cheap change detection |
| `first_seen_at`, `last_synced_at` | timestamptz | |

**Unique `(integration_id, entity_type, external_id)`** — this index is what
makes every import idempotent. A concurrent second run either finds the row
and updates, or loses the race on the unique constraint and falls back to an
update (caught and retried as an upsert).

### 1.5 `integration_sync_runs` and `integration_sync_conflicts`

`integration_sync_runs` — one row per attempt, the audit trail for the worker:

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK | returned to the client by `POST …/sync` |
| `club_id`, `integration_id` | uuid, cascade | |
| `subscription_id` | uuid → subscriptions **set null** | survives subscription deletion |
| `trigger` | enum `integration_sync_trigger` | `manual`,`scheduled`,`webhook` (reserved) |
| `scope` | jsonb | competition/season/window actually walked |
| `status` | enum `integration_sync_status` | `queued`,`running`,`succeeded`,`partial`,`failed` |
| `counts` | jsonb | `{created,updated,skipped,conflicts,failed}` by entity type |
| `error_code`, `error_detail_redacted` | varchar(64), text | **no provider body, no credentials** |
| `started_at`, `finished_at`, `created_at` | timestamptz | |

`integration_sync_conflicts` — decision 2's "what happens when the provider
updates a row the club also edited":

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK | |
| `club_id`, `integration_id` | uuid, cascade | |
| `sync_run_id` | uuid → runs cascade | |
| `entity_type`, `local_id` | enum, uuid | which record |
| `field` | varchar(64) | e.g. `scheduledAt` |
| `local_value`, `provider_value` | jsonb | both sides, for the resolution UI |
| `resolution` | varchar(16) default `'pending'` | `pending`,`kept_local`,`took_provider` |
| `resolved_by`, `resolved_at` | uuid, timestamptz | |

Rule: a field listed in `manual_override_fields` is never overwritten — the
conflict is recorded and the local value stands. Unlisted fields take the
provider value (the whole point of a sync). Both outcomes are auditable.

### 1.6 Cricket tables — `fixture_participants`, `fixture_innings`, `fixture_results`, `competition_standings`

Detailed in §5.2–§5.5; the columns are specified there because their shape
*is* the cricket model.

### 1.7 Additive changes to existing tables

| Table | Change | Why |
| --- | --- | --- |
| `teams`, `competitions`, `fixtures`, `venues` | `data_source` enum `data_source` default `'manual'`; `source_integration_id` uuid → `club_integrations` set null | decision 2 — explicit provenance, and "show everything from integration X" is one index scan even if a mapping row is lost |
| `fixtures` | `match_format` varchar(32) null, `external_metadata` jsonb default `{}` | cricket format per match; provider detail kept separate from the domain model |
| `fixtures` | *(unchanged)* `home_team_id`/`away_team_id` stay nullable | local teams when known; imported opponents are expressed through `fixture_participants` instead |
| `competition_entries` | *(unchanged)* `standings` JSONB stays for manually-run competitions | imported standings go to `competition_standings`; the JSONB becomes legacy-only |

All defaults are constant (`'manual'`), so on PostgreSQL 17 the `ALTER TABLE`
is metadata-only — no table rewrite. `source_integration_id` and
`match_format` are nullable; nothing existing changes value or meaning.

### 1.8 New enums

`data_source` (`manual`,`imported`) · `integration_connection_status` ·
`integration_entity_type` · `integration_sync_trigger` ·
`integration_sync_status` · `fixture_side` (`home`,`away`,`neutral`) ·
`match_outcome` (`win`,`draw`,`tie`,`no_result`,`abandoned`,`pending`) ·
`toss_decision` (`bat`,`bowl`,`unknown`).

`match_format` is deliberately **not** an enum: formats keep arriving (T10,
The Hundred, 10-over, one-day, multi-day). It is a `varchar(32)` holding a
canonical slug from a TypeScript union enforced in the adapter, so adding a
format is a code change, not a migration.

---

## 2. Table relationships

```
clubs ──1:N── club_integrations ──1:N── integration_subscriptions ──0:1── competitions
                   │                        │
                   │                        └──(scheduler)── integration_sync_runs
                   ├──1:N── integration_external_participants ──0:1── teams (linked_team_id)
                   │
                   ├──1:N── integration_entity_map   (integration_id, entity_type, external_id) UNIQUE
                   │            └── local_id ──► teams | competitions | fixtures | venues
                   │
                   ├──1:N── integration_sync_runs ──1:N── integration_sync_conflicts
                   │
                   └── imported rows written with source_integration_id ──► fixtures / teams / venues / competitions

fixtures ──1:N── fixture_participants ──0:1── teams (local_team_id)
                    │                └─────── integration_external_participants (external_participant_id)
                    ├──1:N── fixture_innings  (batting/bowling participant FK back into this fixture's participants)
                    └──1:1── fixture_results  (winner FK back into participants)

competitions ──1:N── competition_standings ──0:1── integration_external_participants / teams
```

Integrity rules enforced in the application layer (and asserted by tests):

- A `fixture_participants.local_team_id` must belong to the **same club** as
  the fixture; an `external_participant_id` must belong to the **same
  integration**.
- `fixture_innings.batting_participant_id` / `bowling_participant_id` must
  belong to the same fixture (`fixture_id` is carried on the innings row for
  that check and for scoping).
- Every imported row's `club_id` equals the integration's `club_id` — checked
  by the sync engine before insert, never trusted from provider data.

---

## 3. Migration sequence

One migration file per step (the repo already generates one SQL file per
Drizzle migration: `packages/database/drizzle/`). Each step is additive and
independently deployable; none blocks writes on a large table.

| # | Migration | Contents | Rollback |
| --- | --- | --- | --- |
| 1 | `enums_integration` | the eight enums of §1.8 | drop types (no table depends on them yet) |
| 2 | `club_integrations` | table + indexes + partial unique | drop table |
| 3 | `integration_subscriptions` | table, FKs to 2 | drop table |
| 4 | `integration_external_participants` | table, FK to 2, `linked_team_id → teams` | drop table |
| 5 | `provenance_columns` | `data_source` + `source_integration_id` on `teams`, `competitions`, `fixtures`, `venues`; `match_format`, `external_metadata` on `fixtures` | drop columns (defaults lost, no data lost) |
| 6 | `integration_entity_map` | table + the unique index | drop table |
| 7 | `fixture_participants` | table + unique `(fixture_id, side)` | drop table |
| 8 | `fixture_results` | 1:1 table | drop table |
| 9 | `fixture_innings` | table + unique `(fixture_id, innings_number)` | drop table |
| 10 | `competition_standings` | table + partial uniques | drop table |
| 11 | `integration_sync_runs`, `integration_sync_conflicts` | tables | drop tables |
| 12 | **seed (not schema)** | `integrations.view`, `integrations.manage` permission rows + grants to `club_owner`/`club_admin` in `src/seed/index.ts` | delete the two permission rows (grants cascade) |

Ordering rules applied:

- Enums before tables (Postgres requires the type to exist).
- Parent before child: `club_integrations` (2) → subscriptions (3),
  participants (4), entity map (6). Participants before `fixture_participants`
  (7) because it is referenced. `fixture_participants` before innings/results
  (8, 9) for the same reason.
- `provenance_columns` (5) sits before the tables that use `source_integration_id`
  conceptually, but only references `club_integrations`, so it must come after 2.
- The permission seed is **a data change, not DDL**, and runs through
  `ALLOW_SEED=true npm run db:seed` — the same guarded path the existing
  catalogue uses. It must not be folded into the migration, because
  permissions are seeded rows with role grants, exactly as today.
- No backfill: existing rows become `data_source = 'manual'` by default, which
  is correct by definition. Existing `competition_entries.standings` JSONB is
  untouched; imported standings will simply live in the new table.

---

## 4. Credential encryption design

### 4.1 Primitives

- **AES-256-GCM** from `node:crypto` — no dependency.
- Per-record random 12-byte IV; 16-byte auth tag; nothing reused.
- Key material from a **server-only** env var (never `NEXT_PUBLIC_*`), base64,
  32 bytes:

```
INTEGRATIONS_ENC_KEY=            # base64, 32 bytes — current key
INTEGRATIONS_ENC_KEY_VERSION=1   # integer, stamped on every row
INTEGRATIONS_ENC_PREVIOUS_KEYS=  # optional JSON: {"0":"<base64>"} during rotation only
```

### 4.2 Sealed format

```
v1.<keyVersion>.<iv_b64url>.<tag_b64url>.<ciphertext_b64url>
```

The version lives *inside* the blob as well as on the row, so a blob can never
be opened with the wrong key after a bad manual edit. Stored in
`club_integrations.credential_ciphertext`.

### 4.3 Authenticated additional data (decision 1)

```
AAD = `${integrationId}:${clubId}:${providerKey}`
```

A ciphertext copied onto another row (support script, bad restore, SQL
mistake) fails `decipher.final()` because the AAD differs — GCM will not
return plaintext. This is the property that makes the blob safe to move
around in backups.

### 4.4 What is encrypted

One JSON object holding every credential field the adapter declares, e.g.
`{"apiKey":"…"}` or `{"apiKey":"…","apiSecret":"…"}`, sealed as a unit. The
plaintext exists only inside the worker/job call that needs it, and is never
persisted, cached or logged.

### 4.5 API surface (module `@teambaze/integrations/crypto`)

```ts
export interface SealInput {
  integrationId: string;
  clubId: string;
  providerKey: string;
  plaintext: string;          // JSON-encoded credential fields
  keyVersion?: number;        // defaults to current
}
export function seal(input: SealInput, keyring: Keyring): string;
export function open(sealed: string, aad: SealAad, keyring: Keyring): string;

export type SealErrorCode =
  | "malformed"            // not our format
  | "unknown_key_version"  // row newer than the running config
  | "aad_mismatch"         // wrong row / wrong tenant
  | "decrypt_failed";      // tampered or wrong key
export class SealError extends Error { code: SealErrorCode }
```

Fail-closed rules: if `INTEGRATIONS_ENC_KEY` is missing or not 32 bytes, the
integrations module refuses to start (`INTEGRATIONS_ENC_KEY` is validated at
worker boot, and any connection route returns 503 `integrations_unavailable`
rather than storing plaintext).

### 4.6 Rotation

1. Generate a new 32-byte key; set it as `INTEGRATIONS_ENC_KEY` with
   `INTEGRATIONS_ENC_KEY_VERSION = N+1`; move the old key into
   `INTEGRATIONS_ENC_PREVIOUS_KEYS`.
2. Deploy. Reads work for every version.
3. A maintenance job re-seals rows where `credential_key_version < N+1`
   (`open` with old, `seal` with new, single transaction per row, audited).
4. When no row carries the old version, delete it from the env.

### 4.7 KMS migration path

`open`/`seal` take a `Keyring`, not a byte array:

```ts
export interface KeyProvider {
  readonly kind: "env" | "kms";
  getKey(version: number): Promise<Buffer>;
  wrapForStorage?(plainDataKey: Buffer): Promise<Buffer>;   // envelope mode
}
```

Swapping to a KMS means adding a `KmsKeyProvider` (AWS KMS / GCP KMS / Vault)
and setting `INTEGRATIONS_ENC_PROVIDER=kms`. The sealed format keeps its
`v1` prefix, so existing rows stay readable; envelope mode stores the wrapped
data key in the same column with a `v2` prefix. No table change either way.

### 4.8 Non-exposure guarantees

| Surface | Guarantee |
| --- | --- |
| API responses | `toPublicIntegration()` whitelists fields; `credential_ciphertext` and plaintext are not in the DTO type at all. Only `credential_hint` (last 4) is exposed |
| Logs | the integrations logger redacts `credential*`, `authorization`, `x-api-key`; error objects are mapped to our own codes before logging |
| Frontend | the module is server-only (`import "server-only"`); no `NEXT_PUBLIC_` key; the connect form posts once and never receives the value back |
| Audit | `writeAuditLog` records `provider_key`, `label`, status transitions and `credential_updated_at` — never the credential |
| Errors to the client | our error codes only (`provider_unauthorized`, `provider_rate_limited`, …); never the provider's raw body |

---

## 5. Cricket data model

### 5.1 Formats

`fixtures.match_format` holds a canonical slug:

`test` · `odi` · `t20` · `t10` · `the_hundred` · `first_class` · `list_a` ·
`other`

Each adapter maps its own vocabulary onto these and **keeps the provider's
wording** in `fixtures.external_metadata.formatRaw`. If a provider supplies no
format, the column stays null — the UI shows "format not supplied" rather than
guessing. The mapping table lives in code with its own unit tests, so a
provider that calls ODIs "50 over" is a data entry, not a branch in the engine.

### 5.2 `fixture_participants` (decision 4)

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK | |
| `club_id`, `fixture_id` | uuid → `clubs`, `fixtures` cascade | |
| `side` | enum `fixture_side` | `home`,`away`,`neutral` |
| `local_team_id` | uuid → `teams` set null | set when it is one of the club's teams |
| `external_participant_id` | uuid → `integration_external_participants` set null | set for imported opponents |
| `display_name`, `short_name` | varchar(200), varchar(64) | always present — a fixture is readable even if both links are null |
| `external_metadata` | jsonb default `{}` | |

Unique `(fixture_id, side)`. Application check: at least one of
`local_team_id` / `external_participant_id` is set for imported fixtures, and
`local_team_id` must be a team of the **fixture's club**.

Why this shape: `fixtures.home_team_id`/`away_team_id` remain the truth for
manually-created fixtures and are populated for imported fixtures **only when
the participant maps to a local team**. Imported opponents therefore never
appear in `teams`, which keeps club directories clean (decision 4) while still
letting any future query join to teams for the club's own side.

### 5.3 `fixture_innings` (decision 3 — structured, not JSONB)

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK | |
| `club_id`, `fixture_id` | uuid, cascade | |
| `innings_number` | smallint | 1-based, per match |
| `batting_participant_id` | uuid → `fixture_participants` **restrict** | must belong to this fixture |
| `bowling_participant_id` | uuid → `fixture_participants` restrict null | |
| `runs` | integer null | null = not supplied |
| `wickets` | smallint null | |
| `overs` | numeric(5,1) null | 47.3 = 47 overs 3 balls |
| `extras` | jsonb default `{}` | `{byes, legByes, wides, noBalls, penalty}` when supplied |
| `declared`, `forfeited`, `follow_on`, `is_super_over` | boolean default false | |
| `target` | integer null | runs required (2nd+ innings) |
| `external_metadata` | jsonb default `{}` | provider's own innings object, redacted |
| `created_at`, `updated_at` | timestamptz | |

Unique `(fixture_id, innings_number)`; index `(club_id)`, `(fixture_id)`.

Only aggregate innings are modelled. **No ball-by-ball** deliveries, no
commentary, no player-level batting/bowling cards in this release — those
would multiply row counts by ~10⁴ per match and are a separate product
decision. `extras` is JSONB precisely because scorecards differ per provider;
the totals (`runs`, `wickets`, `overs`) are columns so standings and queries
never have to parse JSON.

### 5.4 `fixture_results`

1:1 with a fixture (unique `fixture_id`):

| Column | Type | Notes |
| --- | --- | --- |
| `id`, `club_id`, `fixture_id` | uuid | |
| `outcome` | enum `match_outcome` | `win`,`draw`,`tie`,`no_result`,`abandoned`,`pending` |
| `winner_participant_id` | uuid → `fixture_participants` set null | null for draw/tie/no-result |
| `margin_runs`, `margin_wickets` | integer, smallint | whichever applies |
| `method` | varchar(32) null | e.g. `dls`, `vjd` — free text, provider-specific |
| `summary` | text null | provider's human string, displayed as-is |
| `toss_winner_participant_id`, `toss_decision` | uuid, enum | |
| `external_metadata` | jsonb default `{}` | |
| `updated_at` | timestamptz | |

`fixtures.result_summary` keeps working for manual fixtures; imported results
also write it (for list views) but the structured row is authoritative.

### 5.5 `competition_standings`

| Column | Type | Notes |
| --- | --- | --- |
| `id`, `club_id`, `competition_id` | uuid, cascade | |
| `source_integration_id` | uuid → `club_integrations` set null | |
| `stage` | varchar(120) default `''` | group/table name; `''` for a single table |
| `external_participant_id` | uuid → external participants set null | |
| `local_team_id` | uuid → `teams` set null | when mapped |
| `position`, `played`, `won`, `lost`, `drawn`, `tied`, `no_result`, `points` | integer/smallint | |
| `net_run_rate` | numeric(6,3) null | |
| `as_of` | timestamptz null | provider's "updated at", where supplied |
| `raw` | jsonb default `{}` | full row for fields we do not model |
| `updated_at` | timestamptz | |

Unique partial indexes: `(competition_id, stage, external_participant_id)`
where the external id is not null, and `(competition_id, stage, local_team_id)`
where the local id is not null. Standings arrive as a full table per run and
are replaced (delete-and-insert inside one transaction, scoped to the
competition + stage), which is simpler than diffing and cannot leave stale
rows behind.

### 5.6 Provider metadata policy

`external_metadata` JSONB exists on imported fixtures, innings, results,
participants and standings. Rules: it is written from a **whitelisted** subset
of the provider response (the adapter chooses), stored for diagnosis and
future UI, never rendered directly, and never contains credentials or request
headers. A provider-only field that matters to users gets promoted to a column
in a later migration; the JSONB is not a data model of record.

---

## 6. Provider adapter interfaces

Providers are **code**, registered in a map; the database only records which
one a club connected. This is what keeps a new provider (or sport) from
touching the engine.

```ts
// packages/integrations/src/adapters/types.ts
export type SportKey = "cricket" | "football" | "basketball" | "rugby";
export type Capability =
  | "competitions" | "seasons" | "participants" | "fixtures"
  | "results" | "venues" | "innings" | "standings" | "toss";

export interface AdapterContext {
  credentials: Record<string, string>;   // decrypted, in-memory only
  config: Record<string, unknown>;       // club_integrations.config
  http: ProviderHttpClient;              // injectable; tests pass a fake
  now: () => Date;
}

export interface VerifyResult {
  ok: true;
  accountRef: string;                    // identity of the provider account
  accountLabel?: string;                 // display only
  expiryDate?: string;                   // ISO, when the provider reports it
  capabilities: Capability[];
}
export type VerifyOutcome = VerifyResult | { ok: false; error: ProviderError };

export interface ProviderAdapter {
  readonly key: string;                  // "acme_cricket"
  readonly displayName: string;
  readonly sports: readonly SportKey[];
  readonly authFields: readonly { key: string; label: string; secret: boolean }[];
  readonly capabilities: readonly Capability[];
  readonly limits: { perMinute?: number; perDay?: number };

  verifyConnection(ctx: AdapterContext): Promise<VerifyOutcome>;

  listCompetitions(ctx: AdapterContext, q?: string): Promise<ExternalCompetition[]>;
  listSeasons(ctx: AdapterContext, competitionExternalId: string): Promise<ExternalSeason[]>;
  listParticipants(ctx: AdapterContext, scope: ExternalScope): Promise<ExternalParticipant[]>;
  listFixtures(ctx: AdapterContext, query: ExternalFixtureQuery): Promise<ExternalFixturePage>;
  getFixture?(ctx: AdapterContext, externalId: string): Promise<ExternalFixture | null>;
  listStandings?(ctx: AdapterContext, scope: ExternalScope): Promise<ExternalStandingRow[]>;
}
```

Internal DTOs (sport-shaped where the sport requires it, always provider-free):

```ts
export interface ExternalCompetition { externalId: string; name: string; sport: SportKey;
  hasSeasons: boolean; formatRaw?: string }
export interface ExternalParticipant { externalId: string; name: string; shortName?: string;
  kind?: string; country?: string }
export interface ExternalFixture {
  externalId: string;
  competitionExternalId: string; seasonExternalId?: string;
  format?: MatchFormat;                     // adapter-mapped canonical slug
  formatRaw?: string;
  startsAt?: string;                        // ISO 8601 UTC
  status: "scheduled" | "in_progress" | "completed" | "abandoned" | "cancelled";
  home: ExternalFixtureSide; away: ExternalFixtureSide;
  venue?: { externalId?: string; name: string; city?: string };
  innings?: ExternalInnings[];              // only when capabilities include "innings"
  result?: ExternalResult;
  raw: Record<string, unknown>;             // whitelisted metadata → external_metadata
}
export interface ExternalInnings { number: number; battingExternalId: string;
  bowlingExternalId?: string; runs?: number; wickets?: number; overs?: number;
  extras?: Record<string, number>; declared?: boolean; followOn?: boolean;
  superOver?: boolean; target?: number }
export interface ExternalResult { outcome: "win"|"draw"|"tie"|"no_result"|"abandoned"|"pending";
  winnerExternalId?: string; marginRuns?: number; marginWickets?: number;
  method?: string; summary?: string; tossWinnerExternalId?: string;
  tossDecision?: "bat"|"bowl" }
```

**Error taxonomy** — this is what makes retries and rate limits possible
without the engine understanding providers:

```ts
export interface ProviderError {
  kind: "auth" | "quota" | "rate_limit" | "not_found" | "validation"
      | "upstream" | "network" | "unsupported";
  retryable: boolean;
  retryAfterMs?: number;     // from Retry-After when kind === "rate_limit"
  code: string;              // OUR stable code, safe to log and show
}
```

Mapping rule (enforced by adapter contract tests): `401/403 → auth`
(not retryable — the club's key is wrong), `429 → rate_limit` (retry after
`Retry-After`), `5xx/timeout → upstream|network` (retryable), missing
capability → `unsupported` (never reaches the provider).

Registration stays a single line:

```ts
// packages/integrations/src/registry.ts
const registry = new Map<string, ProviderAdapter>([
  ["fixture", fixtureAdapter],   // test double: no network, deterministic
  // ["acme_cricket", acmeCricketAdapter],   ← added when a provider is chosen
]);
export function getAdapter(key: string): ProviderAdapter | undefined;
export function listAdapters(sport?: SportKey): ProviderAdapter[];
```

`GET …/integrations/providers` reads `listAdapters()` plus each adapter's
`authFields`/`capabilities`, so the connect wizard is generated from the
adapter, not from hardcoded provider knowledge.

---

## 7. Background worker architecture

### 7.1 Process layout (decision 7)

```
apps/web                     request/response only — never runs a sync
packages/integrations        crypto, registry, adapters, sync engine (pure + DB)
workers/jobs                 BullMQ processors; run as its own process
                             `npm run worker` (root) → workspace `@teambaze/jobs`
Redis                        queues, locks, token buckets (already in compose)
```

The web app must keep booting and serving with **no Redis** — enqueue calls
degrade to 503 `sync_unavailable` instead of crashing a route.

### 7.2 Queues

| Queue | Jobs | Schedule |
| --- | --- | --- |
| `integration-sync` | `sync-subscription`, `import-competition` | repeatable per subscription (interval from the row, ±20% jitter); one-shot on manual trigger |
| `integration-verify` | `verify-connection` | on demand from the API |
| `integration-maintenance` | `reseal-credentials`, `prune-runs` | daily |

Repeatable jobs use `jobId = "sync:<subscriptionId>"`, so re-registering on
every deploy **replaces** the schedule instead of stacking duplicates.

### 7.3 Concurrency and duplicate imports

Three independent guarantees, because this is the failure mode that corrupts data:

1. **Job-level dedupe** — `jobId = "run:<subscriptionId>:<windowBucket>"`
   (window bucket = interval start); BullMQ refuses a second job with the same
   id while one is active.
2. **Cross-process lock** — Redis `SET lock:integration:<integrationId> <token>
   NX PX 600000` with a heartbeat; a second worker exits with
   `skipped_overlap` recorded on its run row.
3. **Database-level idempotency** — the unique index on
   `integration_entity_map(integration_id, entity_type, external_id)` plus
   `ON CONFLICT … DO UPDATE`; even a rogue second writer converges on the same
   row rather than inserting a duplicate. Each entity's writes are one
   transaction, so a crash mid-run leaves whole entities, never half-rows.

A run that finds another run `running` for the same subscription marks itself
`partial` with `skipped_overlap` — visible in history, never silent.

### 7.4 Retry policy by error class

| ProviderError kind | Retried? | Behaviour |
| --- | --- | --- |
| `auth` | **No** | connection → `error`, `consecutive_failures++`; UI: "credentials rejected" |
| `quota` | No (long delay) | pause schedule, surface "plan limit reached" with provider's reset if supplied |
| `rate_limit` | Yes | delay exactly `retryAfterMs` (default 60 s), counted separately |
| `upstream`, `network` | Yes | exponential backoff + jitter: 1m, 2m, 4m, 8m, 16m (5 attempts) |
| `not_found` | No | item skipped, counted |
| `validation`, `unsupported` | No | item skipped and logged as a defect (our mapping bug) |

BullMQ config: `attempts: 5`, `backoff: {type: "custom"}` so the retry delay
comes from the error class rather than a fixed curve. Failures past the limit
finish the run `failed` with `error_code`.

### 7.5 Rate limiting

- Adapter-declared `limits` are the default; a per-integration Redis token
  bucket enforces them across all workers.
- BullMQ's own limiter is a global safety net only — per-provider behaviour
  comes from the bucket, because providers differ per plan.
- Sustained 429s back the subscription's interval off (5 → 15 → 60 min) and
  restore it after one clean run; the UI shows the current interval.
- Every provider request is counted in the run row's `counts` and
  (optionally, phase 2) `integration_api_calls`.

### 7.6 Sync history, circuit breaker, observability

- One `integration_sync_runs` row per attempt, written at start (`running`)
  and updated at finish (`succeeded` / `partial` / `failed`) with counts.
  `club_integrations.last_sync_at` / `last_sync_status` mirror the latest for
  list views.
- `consecutive_failures ≥ 5` → connection `error`, scheduling paused, in-app
  notification (never email-dependent); a successful manual verify or sync
  resets the counter.
- Worker logs: run id, integration id, counts, error **codes**. No
  credentials, no provider bodies. A `/healthz` per process reports Redis and
  DB connectivity.
- Graceful shutdown: finish the in-flight entity, release the lock, exit;
  unfinished jobs stay queued (at-least-once, made safe by idempotent upserts).

---

## 8. API endpoint proposal

All routes use `withClubAccess`; `clubId` comes from the authorised context,
never the body. Every response goes through an explicit DTO.

### 8.1 Permissions (decision 6)

New seeded permissions, following the existing `resource.action` convention,
resolved through `resolvePermissions` (deny-overrides already applies to any
key — no new mechanism):

| Key | Meaning | Seeded grants |
| --- | --- | --- |
| `integrations.view` | see connections, capabilities, subscriptions, sync history | `club_owner`, `club_admin` |
| `integrations.manage` | connect, verify, rotate, subscribe, map, trigger sync | `club_owner`, `club_admin` |

`platform_admin` and `club_owner` already hold `*` in the seed grant map.
Deliberately **not** granted in v1 to `coach`, `team_manager`,
`finance_officer`, `webmaster`. A club can still grant them via
`permission_overrides` — that is the existing override mechanism, unchanged.
Seeding goes through `src/seed/index.ts` with the same `ALLOW_SEED` guard; no
schema migration carries permission rows.

### 8.2 Endpoints

| Method | Path | Permission | Result |
| --- | --- | --- | --- |
| `GET` | `/api/clubs/:clubId/integrations/providers` | `integrations.view` | adapters for the club's sport: key, name, `authFields`, capabilities |
| `GET` | `/api/clubs/:clubId/integrations` | `integrations.view` | connections, redacted (`credential_hint` only) + last sync summary |
| `POST` | `/api/clubs/:clubId/integrations` | `integrations.manage` | `{providerKey,label,credentials,config}` → `draft`, sealed, 201 |
| `POST` | `/api/clubs/:clubId/integrations/:integrationId/verify` | `integrations.manage` | `verifyConnection`; `active` + `provider_account_ref` on success, typed failure otherwise |
| `PATCH` | `/api/clubs/:clubId/integrations/:integrationId` | `integrations.manage` | label, config, enable/disable; **credential rotation** via `credentials` |
| `DELETE` | `/api/clubs/:clubId/integrations/:integrationId` | `integrations.manage` | soft delete, ciphertext wiped, schedule removed |
| `GET` | `/api/clubs/:clubId/integrations/:integrationId/competitions` | `integrations.manage` | discovery proxy `?q=`, cached 5 min |
| `GET` | `/api/clubs/:clubId/integrations/:integrationId/competitions/:externalId/participants` | `integrations.manage` | team discovery for mapping |
| `GET` | `/api/clubs/:clubId/integrations/:integrationId/subscriptions` | `integrations.view` | list |
| `POST` | `/api/clubs/:clubId/integrations/:integrationId/subscriptions` | `integrations.manage` | `{competitionExternalId,seasonExternalId?,trackedParticipantExternalIds?}` → row + optional first import |
| `PATCH` / `DELETE` | `…/subscriptions/:subscriptionId` | `integrations.manage` | interval, enabled / remove (schedule dropped) |
| `POST` | `/api/clubs/:clubId/integrations/:integrationId/participants/:participantId/link` | `integrations.manage` | map external participant → local `teamId` (or unlink) |
| `POST` | `/api/clubs/:clubId/integrations/:integrationId/sync` | `integrations.manage` | enqueue run, `202` + `runId`; never syncs inline |
| `GET` | `/api/clubs/:clubId/integrations/:integrationId/runs` | `integrations.view` | paginated history |
| `GET` | `/api/clubs/:clubId/integrations/:integrationId/runs/:runId` | `integrations.view` | counts, error code |
| `GET` | `/api/clubs/:clubId/integrations/:integrationId/conflicts` | `integrations.view` | pending conflicts |
| `POST` | `/api/clubs/:clubId/integrations/:integrationId/conflicts/:conflictId/resolve` | `integrations.manage` | `{resolution:'kept_local'|'took_provider'}`; pins the field |

Status mapping: 400 invalid payload / malformed id · 401 unauthenticated ·
403 missing permission · 404 unknown **or another club's** integration,
subscription, run or participant · 409 invalid state (verify on `disabled`,
subscription on unverified connection) · 429 provider quota (surface as our
code, not the provider's) · 502/503 provider unreachable / queue unavailable.

### 8.3 Data returned for fixtures (read path)

No fixtures endpoint exists today, and Teams/Fixtures UI is deferred
(decision 8). When it arrives it will read `fixtures` +
`fixture_participants` + `fixture_innings` + `fixture_results`, with imported
rows badged via `data_source`. Nothing in this document requires that UI.

### 8.4 Integrations UI (deferred, specified)

Not built in this task. When it is: Settings → Integrations list; connect
wizard generated from `GET …/providers` (credentials → verify → competitions →
participants/mapping → first import → schedule); run history with counts and
a "Sync now"; conflict queue with keep-mine / take-provider. The API above is
designed so the wizard needs no endpoint that does not exist.

---

## 9. Security and testing strategy

### 9.1 Security controls

| Threat | Control | Verified by |
| --- | --- | --- |
| Cross-tenant read/write | every table keyed by `club_id`; every query filtered by the authorised `clubId`; job payloads re-load the connection and assert `connection.club_id === job.clubId` before any write | tenant-isolation tests on `teambaze_test` |
| Credentials in responses | DTO whitelist; `credential_ciphertext` unrepresentable; only `credential_hint` | route tests asserting the key never appears |
| Credentials in logs | logger redaction + error-code mapping; adapters never log request headers | redaction unit test with a sentinel secret |
| Credentials in the browser | server-only module, non-public env, one-way form | build check: no `NEXT_PUBLIC_` usage; bundle grep in CI |
| Ciphertext replayed onto another row | AAD bound to `integration_id:club_id:provider_key` | crypto test: swapping AAD fails with `aad_mismatch` |
| Tampered ciphertext | GCM tag | crypto test: flip one byte → `decrypt_failed` |
| Provider error body leaking | adapters map to our stable codes; bodies never echoed | adapter contract tests |
| Privilege escalation via overrides | deny-wins resolution unchanged; `integrations.*` are ordinary club permissions | RBAC tests |
| Imported data crossing clubs | entity map scoped by `integration_id`; two clubs importing the same provider id get two local rows | sync integration test |
| Deleted connection leaking data | ciphertext wiped, `disabled`, schedule removed; imported rows remain the club's own | API test |

### 9.2 Testing strategy

| Layer | Location | What it proves |
| --- | --- | --- |
| Crypto unit | `packages/integrations/src/crypto.test.ts` | seal/open round-trip, AAD mismatch, tamper, unknown version, rotation, malformed input |
| Adapter contract | `packages/integrations/src/adapters/contract.test.ts` | any adapter (starting with the fixture double) returns DTOs, maps errors to the taxonomy, respects capabilities |
| Normalisation | `packages/integrations/src/sync/normalise.test.ts` | provider payloads → entities: formats, innings, results, standings; missing fields stay null, never invented |
| Sync engine | `packages/database/tests/integration-sync.test.ts` | upsert idempotency (run twice = same rows), mapping table, conflict policy, override pinning, tenant scoping, concurrent-run behaviour — against `teambaze_test` |
| Route contract | `packages/database/tests/integration-routes.test.ts` | auth/tenant/permission matrix, redaction, status codes, cross-club 404s — same style as the Milestone 3–4 suites |
| Pure validators | `apps/web/lib/integration-*.test.ts` | payload parsing, credential field validation, no secret echo in error messages |
| Worker behaviour | `workers/jobs` tests with an in-memory BullMQ/Redis fake | retry classification, overlap skip, circuit-breaker trip |
| Migration safety | `npm run db:check` + a fresh `teambaze_test` migrate | additive migrations apply cleanly on an existing 55-table schema |

Rules: all DB tests run against `teambaze_test` only; no test touches the dev
or production database; the fixture adapter replaces every network call, so
the suite is deterministic and offline. The existing suites (113 database
tests, 119 web tests) must keep passing unchanged.

---

## 10. Dependencies and implementation order

### 10.1 New dependencies (decision 7 — approved)

| Package | Version | Used by | Why |
| --- | --- | --- | --- |
| `bullmq` | `^5` | `workers/jobs` | queues, scheduling, retries |
| `ioredis` | `^5` | `workers/jobs`, enqueue helper | Redis client BullMQ expects |

Nothing else. Encryption uses `node:crypto`; HTTP uses `fetch` (the
notifications package set that precedent — zero SDKs); no ORM change.

### 10.2 Implementation order

| # | Milestone | Delivers | Prerequisite | Done when |
| --- | --- | --- | --- | --- |
| 1 | Crypto + registry | `@teambaze/integrations` with `seal`/`open`, keyring, adapter types, `fixture` adapter | approval of this doc | crypto + contract tests green, no network |
| 2 | Schema migrations | migrations 1–11 of §3 applied to `teambaze_test` and dev via `db:migrate` | 1 (types are shared) | `db:check` clean, existing 55 tables untouched |
| 3 | Permissions seed | two permission rows + grants | 2 | seed rerun is idempotent; RBAC tests green |
| 4 | Connections API | list/providers/create/verify/patch/delete + redaction | 1–3 | route contract tests, cross-club 404s |
| 5 | Discovery + subscriptions | competitions/participants discovery (fixture adapter), subscription CRUD, caching | 4 | contract tests |
| 6 | Sync engine (synchronous) | normalise → upsert, mapping table, conflicts, runs; invoked by an admin-only dev route | 5 | idempotency + conflict + tenant tests green on `teambaze_test` |
| 7 | Worker | BullMQ + ioredis wired, repeatable schedules, retry classification, rate buckets, locks, circuit breaker | 6 + dep approval | overlap/retry/backoff tests; web app still boots without Redis |
| 8 | First real adapter | chosen provider, sandbox credentials, live verify→import→sync | 7 + **provider decision** | full journey against sandbox |
| 9 | Integrations UI | connect wizard, mapping, sync monitor, conflicts | 8 (or 6 for a fixture-mode demo) | deferred by decision 8 — scheduled after Teams UI review |
| 10 | Fixtures/TV UI for imported data | badges, provenance warnings | 9 | tracked separately |

Sequencing rationale: milestones 1–6 need **no** provider account and **no**
new npm dependency, so all the schema, crypto, tenancy and idempotency risk is
retired before anything talks to a third party. The approved dependencies land
only at milestone 7, and the adapter at 8.

### 10.3 What stays open

1. **Provider selection** — deliberately unresolved; the adapter contract is
   written so any cricket provider fits. A shortlist (Sportmonks, SportsRadar,
   Entity Sport, Cricbuzz/RapidAPI, CricketData.org) needs a capability/quota
   comparison against the contract before milestone 8.
2. **Whether a club may hold two connections to the same provider account
   with different labels** — the schema allows it pre-verification and blocks
   it post-verification; say if you want it always blocked.
3. **Standings request priority** — if the chosen provider bills per endpoint,
   standings may need to be opt-in per subscription.

Nothing else in this document depends on an unanswered question.

---

## Appendix A — Existing-codebase findings (unchanged by this revision)

- **55 tables, zero integration tables.** No provider, credential, sync or
  external-id structure exists anywhere.
- **Competition spine:** `competitions` (`format varchar(64)`, `config` jsonb),
  `competition_entries` (**standings JSONB**), `competition_stages`,
  `fixtures` (`home_score`/`away_score` varchar(32), `result_summary` text, **no
  unique key**), `seasons`, `venues` — all club-scoped.
- **`sports`** already seeds `cricket`; teams are club-scoped, unique on
  `(club_id, slug)`.
- **No symmetric crypto helper**: `packages/auth` has scrypt hashing, SHA-256
  and token generation only.
- **No queue code**: `workers/jobs/index.ts` is `export {};`, `bullmq`/`ioredis`
  absent, Redis only exists as a compose service and `REDIS_URL`.
- **Route pattern to reuse**: `withClubAccess` → `requireClubAccess` →
  deny-wins permissions; pure validators in `apps/web/lib`, data layer in
  `packages/database/src`, contract tests in `packages/database/tests`.
- `docs/ARCHITECTURE.md` still describes Composio and BullMQ notifications as
  present — stale, and out of scope for this task.

## Appendix B — Changes from revision 1

| Revision 1 | Revision 2 (confirmed) |
| --- | --- |
| Single `detail` JSONB suggested for cricket match data | `fixture_innings` + `fixture_results` tables; no ball-by-ball |
| Opponents imported as `teams` rows flagged `data_source` | `integration_external_participants`, never written into `teams`; optional link |
| `data_source` only | `data_source` **and** `source_integration_id`; conflicts table and per-field overrides |
| Standings JSONB only | `competition_standings` table with per-row structure |
| One competition per connection implied | many subscriptions per connection; unique per provider account |
| BullMQ as a later, unapproved step | BullMQ + ioredis approved; separate worker process |
| Permissions proposed | permissions confirmed, with seeding, grants and override compatibility specified |

---

## 12. Clarifications requested at acceptance (design only — nothing implemented)

Recorded for the eventual build. No schema, seed, code or dependency was
changed for the integration in this revision.

### 12.1 Verified connection uniqueness and credential rotation

**Uniqueness.** A connection becomes *verified* when `verifyConnection` returns
an `accountRef`. The partial unique index
`(club_id, provider_key, provider_account_ref) WHERE provider_account_ref IS NOT NULL`
then guarantees **one connection per provider account per club**:

- pre-verification drafts are unlimited (an admin may start several and abandon
  them) — labelled rows, no account ref yet;
- the first successful verification writes `provider_account_ref`;
- verifying a second connection that resolves to the same account fails the
  unique index, and the API answers `409 connection_exists` with the existing
  connection's id — the admin is offered "use the existing connection" instead
  of a duplicate key or a silent second subscription;
- the provider account is identified by what the adapter returns (account id /
  subscription id), never by e-mail or label. A provider that returns no stable
  account id is a contract violation and the adapter must fail verification.

**Rotation.** `PATCH …/integrations/:id` with a `credentials` object:

1. re-seals under the current key version, in one transaction — the row never
   holds a mixed state;
2. records `credential_hint`, `credential_updated_at` and the actor in
   `audit_logs` (never the value);
3. re-runs `verifyConnection` immediately: success keeps `active`, failure sets
   `error` with our own code (`provider_unauthorized`) and **pauses scheduling**;
4. if the new key resolves to a *different* `provider_account_ref`, that is a
   different account — the request is refused with `409 account_changed` and the
   admin is told to create a new connection instead;
5. key version rotation (§4.6) is independent: `reseal-credentials` re-seals the
   same plaintext under a new key version without re-verifying.

Rotation is safe under concurrency because the update is a single row update
guarded by the current `credential_updated_at`; a stale writer gets `409 stale`.

### 12.2 Configurable standings synchronisation per subscription

Adds two fields to `integration_subscriptions` (still design-only):

| Column | Type | Default | Purpose |
| --- | --- | --- | --- |
| `sync_standings` | boolean | `false` | opt-in per competition |
| `standings_interval_minutes` | smallint | `60` | standings change far less often than fixtures |

Rules:

- the toggle only appears when the adapter's `capabilities` include
  `standings` — a provider without a table never shows the switch;
- a run with `sync_standings = true` pulls standings **after** fixtures in the
  same run, so positions reflect the matches just imported;
- standing rows are replaced per `(competition, stage)` inside one transaction,
  so a provider bug cannot leave a half-updated table;
- failures to fetch standings mark the run `partial` with a counted reason and
  never fail the fixture import;
- this is the billing-sensitive switch: if the chosen provider meters per
  endpoint, `sync_standings` defaults to off and the UI shows the provider's
  plan note.

### 12.3 Explicit cricket edge cases (to be modelled and tested)

Each row becomes an adapter/sync test case before the first real provider ships.

| Case | Model | Test expectation |
| --- | --- | --- |
| Result by runs vs by wickets | `fixture_results.margin_runs` XOR `margin_wickets` | exactly one is set for a win; both null for draw/tie/no-result |
| Draw (Test, time ran out) | `outcome = 'draw'`, `winner_participant_id` null | never rendered as a win for either side |
| Tie (scores level) | `outcome = 'tie'` | distinct from draw in the API and UI |
| No result / abandoned | `outcome = 'no_result'` / `'abandoned'` | standings treat as "played, no points" per provider's table, which is stored verbatim |
| DLS / VJD decided | `method` free text + `summary` | margin shown with the method, never silently normalised |
| Follow-on | `fixture_innings.follow_on = true` | innings order and batting/bowling participants remain correct |
| Declaration | `declared = true`, innings closes without an all-out | wickets < 10 with declared true is valid, not an error |
| Forfeiture | `forfeited = true` | does not fabricate a score |
| Super over | `is_super_over = true`, innings above the match's regulation innings | never counts toward the result margin of the regulation match |
| Test spanning days / resumption | `fixtures.scheduled_at` per provider; innings accumulate by `innings_number` | re-sync upserts innings instead of duplicating them |
| Match with no format supplied | `match_format` null | UI says "format not supplied"; never guessed from innings count |
| Provider supplies only a result string | `fixture_results.summary` set, structured fields null | readable result, standings still correct from the table |
| Neutral venue | `fixture_participants.side = 'neutral'` where relevant; venue is an external venue, not a club row | no club directory pollution |
| Two competitions sharing a team | one `integration_external_participants` row, two fixtures | no duplicate participants |
| Same fixture imported twice (overlapping subscriptions) | entity map unique key | second import updates the same row |
| Timezone of start times | all timestamps stored UTC; display uses club timezone | a 10:30 local start round-trips |
| Provider renumbers an innings after a correction | upsert by `(fixture_id, innings_number)` with the provider's authoritative values | no orphan innings left behind; stale superseded rows removed for that fixture inside the transaction |

These cases are the acceptance criteria for the "explicit cricket edge-case
modelling and tests" item in the implementation plan.
