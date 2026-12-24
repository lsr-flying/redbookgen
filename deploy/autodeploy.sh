#!/usr/bin/env bash
# RedBookGen auto-deploy poller, run once per minute by
# redbookgen-autodeploy.timer (as root).
#
# Fetches origin/main, compares local HEAD with origin/main, and exits quietly
# when there is nothing new. Otherwise executes deploy/deploy.sh.
# Also runs a full deploy when the build output or backend dependencies are
# missing (e.g. right after the initial clone).

set -euo pipefail

REPO_DIR="${REPO_DIR:-/opt/redbookgen}"
APP_USER="${APP_USER:-redbook}"
BRANCH="${BRANCH:-main}"
LOG_FILE="${DEPLOY_LOG:-/var/log/redbookgen-deploy.log}"
DEPLOY_SCRIPT="${DEPLOY_SCRIPT:-$REPO_DIR/deploy/deploy.sh}"

if [ "$(id -u)" -ne 0 ]; then
  echo "autodeploy.sh must be run as root (via systemd timer)" >&2
  exit 1
fi

log_error() {
  mkdir -p "$(dirname "$LOG_FILE")"
  printf '[%s] [autodeploy] ERROR: %s\n' "$(date -Is)" "$*" >> "$LOG_FILE"
}

[ -d "$REPO_DIR/.git" ] || { log_error "Git checkout not found at $REPO_DIR"; exit 1; }
[ -x "$DEPLOY_SCRIPT" ] || { log_error "Deploy script not executable: $DEPLOY_SCRIPT"; exit 1; }
id "$APP_USER" >/dev/null 2>&1 || { log_error "System user '$APP_USER' does not exist"; exit 1; }
command -v runuser >/dev/null 2>&1 || { log_error "runuser is required (install util-linux)"; exit 1; }

APP_HOME="$(getent passwd "$APP_USER" | cut -d: -f6)"
[ -n "$APP_HOME" ] || APP_HOME="/home/$APP_USER"

run_as_app() {
  runuser -u "$APP_USER" -- env HOME="$APP_HOME" GIT_TERMINAL_PROMPT=0 "$@"
}

if ! run_as_app git -C "$REPO_DIR" fetch --prune --quiet origin "$BRANCH"; then
  log_error "git fetch failed (will retry next minute)"
  exit 1
fi

LOCAL_SHA="$(run_as_app git -C "$REPO_DIR" rev-parse HEAD)"
REMOTE_SHA="$(run_as_app git -C "$REPO_DIR" rev-parse "origin/$BRANCH")"

if [ "$LOCAL_SHA" != "$REMOTE_SHA" ]; then
  exec "$DEPLOY_SCRIPT" --if-changed
fi

# Fresh checkout / interrupted deploy: build once even if HEAD is already current.
if [ ! -f "$REPO_DIR/frontend/dist/index.html" ] || [ ! -d "$REPO_DIR/backend/node_modules" ]; then
  exec "$DEPLOY_SCRIPT"
fi

# Nothing new: stay quiet.
exit 0
