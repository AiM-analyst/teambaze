#!/usr/bin/env bash
# Restore a PostgreSQL backup into the Docker container.
# Usage: ./scripts/db-restore.sh <backup-file>
# DANGER: overwrites the target database. Requires explicit confirmation.
# Never run automatically. Never delete existing backups.
set -euo pipefail

if [ $# -lt 1 ]; then
  echo "Usage: $0 <backup-file>" >&2
  exit 1
fi

FILE="$1"
if [ ! -f "$FILE" ]; then
  echo "Backup file not found: $FILE" >&2
  exit 1
fi

if [ -f .env ]; then set -a; . ./.env; set +a; fi
DB="${POSTGRES_DB:-teambaze}"
USER="${POSTGRES_USER:-teambaze}"

echo "This will OVERWRITE database '$DB' with contents of $FILE."
read -r -p "Type the database name to confirm: " CONFIRM
if [ "$CONFIRM" != "$DB" ]; then
  echo "Aborted: confirmation did not match." >&2
  exit 1
fi

echo "Restoring $FILE into '$DB' ..."
docker compose exec -T postgres pg_restore -U "$USER" -d "$DB" --clean --if-exists < "$FILE"
echo "Restore complete. Verify with: docker compose exec postgres psql -U $USER -d $DB -c '\\dt'"
