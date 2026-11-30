# TeamBaze Database Migrations

## Workflow

- Edit schema in `packages/database/src/schema/*.ts`, export from `index.ts`.
- Generate: `npm run db:generate --workspace=@teambaze/database`
  (drizzle-kit diffs the schema against `drizzle/meta`, writes versioned SQL).
- Review the SQL. Append data-only hardening (filtered indexes, grants) with
  `-->` statement-breakpoint separators.
- Apply locally: `npm run db:migrate --workspace=@teambaze/database`.
- Commit both the schema change and the SQL file. Never edit an applied
  migration in place — add a new one.

## Rules

- `drizzle-kit generate` for history; never `db push` against shared/prod DBs.
- Migrations are forward-only and reproducible: a fresh `teambaze` database
  reaches the current schema by applying `drizzle/*.sql` in order.
- Destructive operations (drop column/table, type change) need explicit
  approval and a backfill plan. Prefer additive changes + backfill + later
  removal.
- Financial/audit tables: no destructive migrations without sign-off; the
  schema uses `RESTRICT` so code cannot cascade-delete money or audit rows.
- Seed (`db:seed`) is dev-only, idempotent (fixed UUIDs + `onConflictDoNothing`),
  and refuses production.

## Current state

- `drizzle/0000_*.sql`: initial migration — 28 enums, 55 tables, all indexes,
  FKs, `pgcrypto`, filtered unique active-membership index, audit-log grant
  template (commented, run during provisioning).
- `drizzle/meta/_journal.json`: version 7 journal tracking the above.
- Verified: `drizzle-kit generate` reports "No schema changes" (schema and
  SQL in sync); `tsc --noEmit` passes; migration SQL reviewed (884 lines).
- Not yet executed against a live database here: the build sandbox has no
  Docker/Postgres. First live run is `docker compose up -d postgres` +
  `npm run db:migrate` on a developer machine (see DATABASE-SETUP.md).
