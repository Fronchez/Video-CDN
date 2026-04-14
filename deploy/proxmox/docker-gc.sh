#!/usr/bin/env bash
set -euo pipefail

log() {
  printf '[docker-gc] %s\n' "$*"
}

log "started on $(hostname)"
docker system df || true

# Remove stopped containers older than 24 hours.
docker container prune -f --filter "until=24h"

# Remove dangling images aggressively.
docker image prune -f

# Remove unused images older than 7 days. This does not touch images used by running containers.
docker image prune -af --filter "until=168h"

# Remove stale build cache older than 3 days.
docker builder prune -af --filter "until=72h"

log "finished"
docker system df || true
