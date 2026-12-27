#!/usr/bin/env bash
# .devcontainer/postStart.sh
#
# Runs every time the Codespace starts (postStartCommand).
# Three jobs:
#   1. Write .env from Codespaces secrets
#   2. Start minikube (idempotent)
#   3. Start docker-compose services and wire minikube into the compose
#      network so the backend container can reach the k8s API server.
#
# The DinD networking problem:
#   minikube --driver=docker exposes its API server on 127.0.0.1:PORT of the
#   devcontainer.  The backend runs inside Docker-in-Docker, so its 127.0.0.1
#   is its own loopback.  Two solutions are applied in combination so that
#   whichever works first wins:
#     a) extra_hosts: host.docker.internal:host-gateway in docker-compose.yml
#        (works when the DinD daemon properly resolves host-gateway)
#     b) docker network connect — join the minikube container onto the compose
#        bridge, patch the kubeconfig to use that directly-reachable IP, then
#        restart the backend so it reads the fresh kubeconfig.

set -uo pipefail   # -e omitted intentionally: individual steps handle errors

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO_ROOT"

# Derive the docker-compose project name the same way Compose v2 does:
# lowercase the directory name, keep only [a-z0-9-].
PROJECT_NAME=$(basename "$REPO_ROOT" | tr '[:upper:]' '[:lower:]' | tr -cs 'a-z0-9' '-' | sed 's/^-//;s/-$//')
COMPOSE_NETWORK="${PROJECT_NAME}_default"

log()  { echo "[postStart] $*"; }
warn() { echo "[postStart] WARNING: $*" >&2; }

# ── 1. Write .env from Codespaces secrets ────────────────────────────────────
log "Writing .env …"
cat > .env <<EOF
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=${NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY:-}
CLERK_SECRET_KEY=${CLERK_SECRET_KEY:-}
CLERK_WEBHOOK_SECRET=${CLERK_WEBHOOK_SECRET:-}
EOF

if [ -z "${CLERK_SECRET_KEY:-}" ]; then
  warn "CLERK_SECRET_KEY is not set."
  warn "Add it at github.com/<you>/settings → Codespaces → Secrets"
fi

# ── 2. Start minikube ─────────────────────────────────────────────────────────
if minikube status --format='{{.Host}}' 2>/dev/null | grep -q "Running"; then
  log "minikube already running — skipping start"
else
  log "Starting minikube (driver=docker, 2 CPU, 2200 MB) …"
  minikube start \
    --driver=docker \
    --cpus=2 \
    --memory=2200mb \
    --wait=all \
    2>&1
  log "minikube ready"
fi

# ── 3. Start docker-compose services ─────────────────────────────────────────
log "Starting compose services …"
docker compose up -d 2>&1
log "Compose services up"

log "Syncing database schema …"
docker compose exec -T backend npx prisma db push --skip-generate 2>&1 || warn "prisma db push failed — run it manually"

# ── 4. Wire minikube into the compose network (Linux DinD networking fix) ─────
#
# Connect the 'minikube' Docker container to the compose bridge so the backend
# container can reach the k8s API server by container IP rather than via
# 127.0.0.1 (which is unreachable across DinD network boundaries).
log "Connecting minikube container to ${COMPOSE_NETWORK} …"

if docker network connect "$COMPOSE_NETWORK" minikube 2>/dev/null; then
  log "Connected"

  # Get the IP minikube was assigned on the compose network
  MINIKUBE_COMPOSE_IP=$(docker inspect minikube \
    --format "{{(index .NetworkSettings.Networks \"${COMPOSE_NETWORK}\").IPAddress}}" \
    2>/dev/null || echo "")

  if [ -n "$MINIKUBE_COMPOSE_IP" ]; then
    log "Patching kubeconfig server → https://${MINIKUBE_COMPOSE_IP}:8443"
    kubectl config set-cluster minikube \
      --server="https://${MINIKUBE_COMPOSE_IP}:8443" \
      --insecure-skip-tls-verify=true 2>/dev/null

    log "Restarting backend so it reads the patched kubeconfig …"
    docker compose restart backend 2>&1
    log "Backend restarted"
  else
    warn "Could not determine minikube IP on ${COMPOSE_NETWORK}; k8s connectivity may fall back to host.docker.internal"
  fi
else
  # network connect returns non-zero if already connected — that's fine
  log "minikube already on ${COMPOSE_NETWORK} (idempotent)"
fi

# ── Done ──────────────────────────────────────────────────────────────────────
echo ""
log "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
log " CloudDeploy is ready"
log "   Frontend  → http://localhost:3000"
log "   Backend   → http://localhost:3001"
log "   kubectl   → minikube context"
log "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
