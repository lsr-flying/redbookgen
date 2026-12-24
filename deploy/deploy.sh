#!/usr/bin/env bash
# RedBookGen server-side deploy script (run as root on the server).
#
# Fetches origin/main, hard-resets the checkout to origin/main, installs
# dependencies, builds the frontend and restarts the backend service.
# Untracked/ignored runtime files (backend/.env, backend/src/data/*) are
# preserved: this script never runs `git clean`.
#
# Usage:
#   sudo /opt/redbookgen/deploy/deploy.sh              # always install/build/restart
#   sudo /opt/redbookgen/deploy/deploy.sh --if-changed  # skip if already at origin/main

set -euo pipefail

REPO_DIR="${REPO_DIR:-/opt/redbookgen}"
APP_USER="${APP_USER:-redbook}"
BRANCH="${BRANCH:-main}"
SERVICE_NAME="${SERVICE_NAME:-redbookgen-backend.service}"
LOG_FILE="${DEPLOY_LOG:-/var/log/redbookgen-deploy.log}"
LOCK_FILE="${DEPLOY_LOCK:-/run/lock/redbookgen-deploy.lock}"
NODE_HEAP_MB="${NODE_HEAP_MB:-512}"
NPM_CACHE_DIR="${NPM_CACHE_DIR:-/var/cache/redbookgen-npm}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:${PORT:-3001}/api/health}"
ONLY_IF_CHANGED=0

for arg in "$@"; do
  case "$arg" in
    --if-changed) ONLY_IF_CHANGED=1 ;;
    *) echo "Unknown argument: $arg" >&2; exit 2 ;;
  esac
done

if [ "$(id -u)" -ne 0 ]; then
  echo "deploy.sh must be run as root (e.g. sudo $0)" >&2
  exit 1
fi

mkdir -p "$(dirname "$LOG_FILE")" "$(dirname "$LOCK_FILE")"
touch "$LOG_FILE"

log() {
  printf '[%s] %s\n' "$(date -Is)" "$*" | tee -a "$LOG_FILE"
}

die() {
  log "ERROR: $*"
  exit 1
}

# Serialize deploys (timer vs. manual run).
exec 9>"$LOCK_FILE"
if ! flock -n 9; then
  log "Another deploy is already running ($LOCK_FILE); skipping."
  exit 0
fi

[ -d "$REPO_DIR/.git" ] || die "Git checkout not found at $REPO_DIR"
id "$APP_USER" >/dev/null 2>&1 || die "System user '$APP_USER' does not exist"
command -v runuser >/dev/null 2>&1 || die "runuser is required (install util-linux)"
command -v node >/dev/null 2>&1 || die "node is not installed or not in PATH"
command -v npm >/dev/null 2>&1 || die "npm is not installed or not in PATH"

APP_HOME="$(getent passwd "$APP_USER" | cut -d: -f6)"
[ -n "$APP_HOME" ] || APP_HOME="/home/$APP_USER"

mkdir -p "$NPM_CACHE_DIR"
chown "$APP_USER:" "$NPM_CACHE_DIR"

# Run git/npm as the app user so files in the checkout stay owned by $APP_USER
# (and git does not complain about dubious ownership when invoked by root).
run_as_app() {
  runuser -u "$APP_USER" -- env HOME="$APP_HOME" GIT_TERMINAL_PROMPT=0 "$@"
}

log "=== Deploy started (repo=$REPO_DIR branch=$BRANCH user=$APP_USER) ==="

cd "$REPO_DIR"

log "Fetching origin/$BRANCH..."
run_as_app git -C "$REPO_DIR" fetch --prune origin "$BRANCH" || die "git fetch failed"

LOCAL_SHA="$(run_as_app git -C "$REPO_DIR" rev-parse HEAD)"
REMOTE_SHA="$(run_as_app git -C "$REPO_DIR" rev-parse "origin/$BRANCH")"

if [ "$ONLY_IF_CHANGED" -eq 1 ] && [ "$LOCAL_SHA" = "$REMOTE_SHA" ]; then
  log "Already up to date at $LOCAL_SHA; nothing to do."
  exit 0
fi

if [ "$LOCAL_SHA" != "$REMOTE_SHA" ]; then
  log "Updating $LOCAL_SHA -> $REMOTE_SHA"
else
  log "Already at latest commit $LOCAL_SHA; rebuilding anyway."
fi

# Hard reset to origin/main. This discards tracked-file changes only; untracked
# and ignored files (backend/.env, backend/src/data/*) are preserved.
run_as_app git -C "$REPO_DIR" checkout -f -B "$BRANCH" "origin/$BRANCH" || die "git checkout failed"
run_as_app git -C "$REPO_DIR" reset --hard "origin/$BRANCH" || die "git reset failed"

log "Installing backend dependencies (npm ci)..."
run_as_app env npm_config_cache="$NPM_CACHE_DIR" NODE_OPTIONS="--max-old-space-size=$NODE_HEAP_MB" \
  npm --prefix "$REPO_DIR/backend" ci --no-audit --no-fund || die "backend npm ci failed"

log "Installing frontend dependencies and building (npm ci && npm run build)..."
run_as_app env npm_config_cache="$NPM_CACHE_DIR" NODE_OPTIONS="--max-old-space-size=$NODE_HEAP_MB" \
  npm --prefix "$REPO_DIR/frontend" ci --no-audit --no-fund || die "frontend npm ci failed"
run_as_app env npm_config_cache="$NPM_CACHE_DIR" NODE_OPTIONS="--max-old-space-size=$NODE_HEAP_MB" \
  npm --prefix "$REPO_DIR/frontend" run build || die "frontend build failed"

[ -f "$REPO_DIR/frontend/dist/index.html" ] || die "frontend build output missing: $REPO_DIR/frontend/dist/index.html"

if [ ! -f "$REPO_DIR/backend/.env" ]; then
  log "WARNING: $REPO_DIR/backend/.env not found; backend starts, but AI endpoints return 503 until configured."
fi

log "Restarting $SERVICE_NAME..."
systemctl restart "$SERVICE_NAME" || die "systemctl restart $SERVICE_NAME failed"

if command -v curl >/dev/null 2>&1; then
  HEALTH_OK=0
  for _ in $(seq 1 15); do
    if curl -fsS --max-time 2 "$HEALTH_URL" >/dev/null 2>&1; then
      HEALTH_OK=1
      break
    fi
    sleep 1
  done
  if [ "$HEALTH_OK" -ne 1 ]; then
    log "WARNING: backend health check failed at $HEALTH_URL (see: journalctl -u $SERVICE_NAME -n 50)"
  else
    log "Backend health check OK ($HEALTH_URL)"
  fi
else
  log "curl not installed; skipping backend health check"
fi

log "=== Deploy finished at $(run_as_app git -C "$REPO_DIR" rev-parse --short HEAD) ==="
