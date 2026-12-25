#!/usr/bin/env bash

# Pull the latest main branch and safely roll the Docker Compose production
# stack forward. This is intentionally idempotent so it can run from cron.

set -Eeuo pipefail

APP_DIR="${TEAMBAZE_APP_DIR:-/home/aim/teambaze}"
COMPOSE_FILE="${TEAMBAZE_COMPOSE_FILE:-$APP_DIR/docker-compose.prod.yml}"
LOG_FILE="${TEAMBAZE_DEPLOY_LOG:-/home/aim/.teambaze/deploy.log}"
LOCK_FILE="${TEAMBAZE_DEPLOY_LOCK:-/tmp/teambaze-deploy.lock}"
DEPLOYED_SHA_FILE="${TEAMBAZE_DEPLOYED_SHA_FILE:-/home/aim/.teambaze/deployed-sha}"

mkdir -p "$(dirname "$LOG_FILE")"
exec >>"$LOG_FILE" 2>&1

log() {
  printf '[%s] %s\n' "$(date -u '+%Y-%m-%dT%H:%M:%SZ')" "$*"
}

fail() {
  log "ERROR: $*"
  exit 1
}

exec 9>"$LOCK_FILE"
if ! flock -n 9; then
  exit 0
fi

cd "$APP_DIR"

if [[ ! -d .git ]]; then
  fail "${APP_DIR} is not a Git checkout"
fi
if [[ ! -f "$COMPOSE_FILE" ]]; then
  fail "Compose file not found: ${COMPOSE_FILE}"
fi

# Never overwrite an operator's tracked edits. Existing server-only files such
# as .env and the deployment compose file are intentionally left untracked.
if ! git diff --quiet || ! git diff --cached --quiet; then
  fail "Tracked changes exist in ${APP_DIR}; refusing to deploy"
fi

log "Checking origin/main"
git fetch --prune origin main

current_sha="$(git rev-parse HEAD)"
target_sha="$(git rev-parse origin/main)"
deployed_sha=""
if [[ -f "$DEPLOYED_SHA_FILE" ]]; then
  read -r deployed_sha < "$DEPLOYED_SHA_FILE" || true
fi

# The marker is written only after the new container is healthy. This makes a
# failed build or migration retry on the next cron tick instead of getting
# skipped because the checkout itself already advanced.
if [[ "${TEAMBAZE_FORCE_DEPLOY:-0}" != "1" && "$current_sha" == "$target_sha" && "$deployed_sha" == "$target_sha" ]]; then
  exit 0
fi

log "Updating checkout ${current_sha:0:12} -> ${target_sha:0:12}"
git merge --ff-only origin/main

log "Building teambaze-web"
docker compose -f "$COMPOSE_FILE" build teambaze-web

log "Applying database migrations"
docker compose -f "$COMPOSE_FILE" --profile tools run --rm --no-deps teambaze-migrate

log "Restarting TeamBaze services"
docker compose -f "$COMPOSE_FILE" --profile tunnel up -d --no-build teambaze-web teambaze-nginx teambaze-tunnel

log "Waiting for teambaze-web health"
for _ in $(seq 1 40); do
  health="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' teambaze-web 2>/dev/null || true)"
  case "$health" in
    healthy)
      printf '%s\n' "$target_sha" > "$DEPLOYED_SHA_FILE"
      log "Deployment complete at $(git rev-parse --short HEAD)"
      exit 0
      ;;
    unhealthy|exited|dead)
      docker logs --tail 80 teambaze-web || true
      fail "teambaze-web became ${health}"
      ;;
  esac
  sleep 3
done

docker logs --tail 80 teambaze-web || true
fail "teambaze-web did not become healthy in time"
