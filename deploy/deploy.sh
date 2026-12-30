#!/usr/bin/env bash
# Builds the images on this machine and starts the stack on the EC2 instance.
#   backend/deploy/deploy.sh <host-or-ip> <public-host-name>
# Example: deploy.sh 3.14.24.152 3-14-24-152.nip.io
# Needs: docker, ssh access with ~/.ssh/aca-conjunto.pem, and a server prepared with provision-ec2.sh.
set -euo pipefail

SERVER="${1:?server ip}"
HOST="${2:?public host name}"
KEY="${SSH_KEY:-$HOME/.ssh/aca-conjunto.pem}"
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "${HERE}/../.." && pwd)"
REMOTE_DIR=/opt/aca-conjunto
SSH=(ssh -i "${KEY}" -o StrictHostKeyChecking=accept-new "ubuntu@${SERVER}")

log() { printf '[deploy] %s\n' "$1"; }

# The web image runs as an unprivileged user and Docker keeps the file mode: a 600 Caddyfile cannot be read there.
chmod a+r "${ROOT}/frontend/Caddyfile"

log "Building images for the server architecture (linux/arm64)"
docker build --platform linux/arm64 --target runtime -t aca-backend:prod -f "${ROOT}/backend/Dockerfile" "${ROOT}/backend"
docker build --platform linux/arm64 -t aca-web:prod -f "${ROOT}/frontend/Dockerfile" \
  --build-arg "VITE_API_URL=https://${HOST}" --build-arg "VITE_API=/api/v1" "${ROOT}/frontend"

log "Update page ON (visitors see it until you run maintenance.sh off; the bypass link still works)"
"${SSH[@]}" "mkdir -p ${REMOTE_DIR}/maintenance && touch ${REMOTE_DIR}/maintenance/on && grep -q '^MAINTENANCE_TOKEN=' ${REMOTE_DIR}/.env.production || echo MAINTENANCE_TOKEN=\$(openssl rand -hex 16) >> ${REMOTE_DIR}/.env.production"

log "Sending the images (compressed) and the stack files"
docker save aca-backend:prod aca-web:prod | gzip | "${SSH[@]}" 'gunzip | docker load'
scp -q -i "${KEY}" "${HERE}/compose.prod.yaml" "${HERE}/Caddyfile" "${HERE}/gen-env.sh" "ubuntu@${SERVER}:${REMOTE_DIR}/"
scp -q -i "${KEY}" "${HERE}/maintenance/maintenance.html" "ubuntu@${SERVER}:${REMOTE_DIR}/maintenance/"

log "Starting the stack"
"${SSH[@]}" "cd ${REMOTE_DIR} && docker compose --env-file .env.production -f compose.prod.yaml up -d --remove-orphans && docker compose --env-file .env.production -f compose.prod.yaml ps"

log "Reloading the proxy rules"
"${SSH[@]}" "cd ${REMOTE_DIR} && docker compose --env-file .env.production -f compose.prod.yaml up -d --force-recreate proxy >/dev/null"
log "Done. The update page is still ON. Test with: ${HERE}/maintenance.sh link   then open the site: ${HERE}/maintenance.sh off"
