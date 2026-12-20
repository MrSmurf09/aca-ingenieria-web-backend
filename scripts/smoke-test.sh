#!/usr/bin/env bash
# Quick smoke test against the local backend (mise run smoke): logs in as a seeded user and hits
# a handful of key endpoints to confirm the stack is actually working, not just that it compiles.
# Needs the local stack running (`mise run dev`) and the team seed applied (`node --run seed:local`
# with SEEDERS_ACTIVE/CATALOG_SEEDERS_ACTIVE true at least once).
#
# bash on purpose (not POSIX sh): this runs on the host, not inside the runtime image, so the
# POSIX-sh constraint from scripts/docker-entrypoint.sh does not apply here.
set -euo pipefail

BASE_URL="${SMOKE_BASE_URL:-http://localhost:3002/api/v1}"
EMAIL="${SMOKE_EMAIL:-jonathan.rubio@example.com}"
PASSWORD="${SEED_USER_PASSWORD:-Password2026*}"

log() {
  printf '[smoke] %s\n' "$1"
}

fail() {
  printf '[smoke] FAIL: %s\n' "$1" >&2
  exit 1
}

log "Checking health at ${BASE_URL}/health ..."
curl -sf "${BASE_URL}/health" >/dev/null || fail "health endpoint did not respond (is \`mise run dev\` up?)"
log "OK health"

log "Logging in as ${EMAIL} ..."
credential_auth=$(printf '%s' "${PASSWORD}" | base64)
login_response=$(curl -sf -X POST "${BASE_URL}/authentication/login" \
  -H "Content-Type: application/json" \
  -H "credential-auth: ${credential_auth}" \
  -d "{\"email\":\"${EMAIL}\"}") || fail "login request failed"

token=$(printf '%s' "${login_response}" | node -e "
  let data = '';
  process.stdin.on('data', (chunk) => { data += chunk; });
  process.stdin.on('end', () => {
    const parsed = JSON.parse(data);
    if (!parsed.token) process.exit(1);
    process.stdout.write(parsed.token);
  });
") || fail "login response had no token (bad credentials, or SEEDERS_ACTIVE never ran for ${EMAIL}?)"
log "OK login"

check_endpoint() {
  local method="$1"
  local path="$2"
  local expected="$3"
  local status

  status=$(curl -s -o /dev/null -w '%{http_code}' -X "${method}" "${BASE_URL}${path}" \
    -H "Authorization: Bearer ${token}")

  if [ "${status}" = "${expected}" ]; then
    log "OK ${method} ${path} -> ${status}"
  else
    fail "${method} ${path} -> ${status} (expected ${expected})"
  fi
}

check_endpoint GET "/user/list-users" 200
check_endpoint GET "/permissions-administration/workspace-tree" 200
check_endpoint GET "/role/get-all" 200
check_endpoint GET "/action/get-all" 200
check_endpoint GET "/workspace/get-tree" 200

log "All checks passed."
