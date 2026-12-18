#!/usr/bin/env bash
set -Eeuo pipefail

checkout=/opt/lineup
state=/var/lib/lineup-deploy
repo=Pipsn4K/LineUp

if [[ $EUID -ne 0 ]]; then
  echo "Run as root." >&2
  exit 1
fi

mkdir -p "$state"
exec 9>"$state/lock"
flock -n 9 || exit 0

git -C "$checkout" fetch --quiet origin main
candidate=$(git -C "$checkout" rev-parse refs/remotes/origin/main)
runs=$(curl --fail --silent --show-error --max-time 30 \
  "https://api.github.com/repos/$repo/actions/workflows/ci.yml/runs?branch=main&event=push&status=success&per_page=1")
verified=$(printf '%s' "$runs" | python3 -c \
  'import json,sys; r=json.load(sys.stdin)["workflow_runs"]; print(r[0]["head_sha"] if r else "")')

if [[ "$candidate" != "$verified" ]]; then
  echo "Current main has not completed CI successfully; skipping."
  exit 0
fi
if [[ ${1:-} == --check ]]; then
  echo "CI verified: $candidate"
  exit 0
fi
if [[ ! -f "$state/activated" ]]; then
  echo "Deployment is not activated. Complete the data migration first."
  exit 0
fi
if [[ -f "$state/revision" && $(cat "$state/revision") == "$candidate" ]]; then
  echo "Already deployed: $candidate"
  exit 0
fi
if [[ ! -f "$checkout/.env" ]]; then
  echo "Missing server environment file." >&2
  exit 1
fi

git -C "$checkout" checkout --quiet --detach "$candidate"
cd "$checkout"
export COMPOSE_PROJECT_NAME=lineup
docker compose build api

# Make a consistent SQLite backup before the container can change the schema.
volume=lineup_teamplaner_data
if docker volume inspect "$volume" >/dev/null 2>&1; then
  dbdir=$(docker volume inspect --format '{{.Mountpoint}}' "$volume")
  if [[ -f "$dbdir/teamplaner.db" ]]; then
    mkdir -p "$state/backups"
    chmod 700 "$state/backups"
    backup="$state/backups/$(date -u +%Y%m%dT%H%M%SZ)-$candidate.db"
    umask 077
    python3 - "$dbdir/teamplaner.db" "$backup" <<'PY'
import sqlite3, sys
from pathlib import Path
source = sqlite3.connect(Path(sys.argv[1]).as_uri() + "?mode=ro", uri=True)
target = sqlite3.connect(sys.argv[2])
try:
    source.backup(target)
finally:
    target.close()
    source.close()
PY
  fi
fi

docker compose up -d --no-deps api
for attempt in $(seq 1 60); do
  if curl --fail --silent --max-time 3 http://127.0.0.1:3000/health >/dev/null; then
    printf '%s\n' "$candidate" > "$state/revision.tmp"
    mv "$state/revision.tmp" "$state/revision"
    echo "Deployed: $candidate"
    exit 0
  fi
  sleep 2
done
echo "Backend health check failed. Inspect docker compose logs api and the database backup." >&2
exit 1
