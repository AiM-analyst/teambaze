# TeamBaze Database Setup (local)

## Prerequisites

- Node.js 20+, npm
- Docker (Docker Desktop or Engine). The sandbox used to build this had no
  Docker — install it locally before running the commands below.

## 1. Configure environment

```bash
cp .env.example .env
# Set POSTGRES_PASSWORD to a strong local value.
# DATABASE_URL must use the same password:
#   postgresql://teambaze:<same-password>@localhost:5432/teambaze
```

`.env` is git-ignored. Never commit it. Never use `NEXT_PUBLIC_` for secrets.

## 2. Start Postgres (+ Redis)

```bash
docker compose up -d postgres     # database only
docker compose up -d              # database + redis
docker compose ps                 # inspect
docker compose logs -f postgres   # logs
```

Postgres 17, container `teambaze-postgres`, DB/user `teambaze`, port bound to
`127.0.0.1:5432` only. Data lives in the `teambaze-postgres-data` volume and
survives restarts, reboots, and `docker compose down`.

## 3. Install & migrate

```bash
npm install
npm run db:generate --workspace=@teambaze/database  # only after schema edits
npm run db:migrate  --workspace=@teambaze/database
npm run db:check    --workspace=@teambaze/database  # connectivity probe
```

## 4. Seed (dev only)

```bash
ALLOW_SEED=true npm run db:seed --workspace=@teambaze/database
```

Refuses to run when `NODE_ENV=production` or `ALLOW_SEED` is unset. Creates
clearly-marked TEST rows (demo club, users `*@demo.teambaze.local`, £25.00
test invoice/payment). Never run against production.

## 5. Tests

```bash
npm test --workspace=@teambaze/database
```

Without `DATABASE_URL` the suite reports 16 skipped (never fails). With a live
DB it runs tenant-isolation, RBAC, and security tests against a throwaway
database (`teambaze_test` recommended — tests truncate all tables).

## Stopping vs deleting

- `docker compose down` — stops containers, **keeps data**.
- `docker compose down -v` — **DELETES the volume and all data**. Only for
  intentionally starting over. Never run automatically.

## Production notes

- Managed Postgres (RDS/Cloud SQL/Supabase/Neon): set `DATABASE_URL` per
  environment; keep PgBouncer in transaction mode for pooled/serverless hosts
  (client already runs with `prepare: false`).
- Run the audit-log `REVOKE`/`GRANT` lines in the migration footer so the app
  role gets INSERT+SELECT only on `audit_logs`.
- Backups: see DATABASE-BACKUP-RECOVERY.md. Local Docker volumes are not
  off-site backups.
