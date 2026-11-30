# TeamBaze Database Backup & Recovery (local)

Local Docker volumes are convenient, not durable. They are not off-site
backups. Production needs scheduled dumps plus point-in-time recovery at the
managed-Postgres level (RDS snapshots, Cloud SQL backups, Supabase PITR, …).

## Create a backup

```bash
./scripts/db-backup.sh [output-dir]   # default ./backups
```

Writes `backups/teambaze-YYYYMMDD-HHMMSS.dump` via `pg_dump -Fc` and prints
its size. Reads `POSTGRES_*` from `.env` for names only — never prints secrets.

## Restore a backup

```bash
./scripts/db-restore.sh <backup-file>
```

Asks for the database name as typed confirmation, then `pg_restore --clean
--if-exists`. Overwrites the target database. Never run automatically, never
against production without a freeze and a fresh pre-restore backup.

## Inspect & verify

```bash
docker compose ps
docker compose logs -f postgres
docker compose exec postgres pg_isready -U teambaze -d teambaze
docker compose exec postgres psql -U teambaze -d teambaze -c '\dt'
docker compose exec postgres psql -U teambaze -d teambaze -c \
  "SELECT pg_size_pretty(pg_database_size('teambaze'));"
```

## Recover after a restart

```bash
docker compose up -d postgres
docker compose exec postgres pg_isready -U teambaze -d teambaze
npm run db:check --workspace=@teambaze/database
```

Data persists across container/computer restarts via the
`teambaze-postgres-data` volume. If the health check fails, read the logs
before anything else; do not delete the volume to "fix" it.

## Deleting data (intentional only)

`docker compose down` keeps data. `docker compose down -v` destroys the
volume and everything in it. There is no undo. Existing backups are never
deleted by any script here.
