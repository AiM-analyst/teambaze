#!/usr/bin/env bash
# Create a timestamped PostgreSQL backup from the Docker container.
# Usage: ./scripts/db-backup.sh [output-dir]
# Never run restore automatically. Backups are local-only, not off-site.
set -euo pipefail

OUT_DIR="${1:-./backups}"
mkdir -p "$OUT_DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
FILE="$OUT_DIR/teambaze-$STAMP.dump"

# Load POSTGRES_* from .env if present (for container user/db names only;
# never echo secrets).
if [ -f .env ]; then set -a; . ./.env; set +a; fi
DB="${POSTGRES_DB:-teambaze}"
USER="${POSTGRES_USER:-teambaze}"

echo "Backing up database '$DB' to $FILE ..."
docker compose exec -T postgres pg_dump -U "$USER" -d "$DB" -Fc > "$FILE"
echo "Backup complete: $FILE"
echo "Size: $(du -h "$FILE" | cut -f1)"
