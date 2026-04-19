#!/usr/bin/env bash
# End-to-end smoke test for the deos v0 telemetry slice.
#
# 1. Ensures the docker compose stack (db + ingest + simulator) is up.
# 2. Waits up to HEALTH_TIMEOUT seconds for ingest /healthz to return { ok: true }.
# 3. Polls the series endpoint for up to READING_TIMEOUT seconds and asserts
#    at least one point is returned.
#
# Env knobs:
#   INGEST_URL           default http://localhost:4000
#   SIMULATOR_DEVICE_ID  default 11111111-1111-1111-1111-111111111111
#   HEALTH_TIMEOUT       seconds to wait for ingest /healthz (default 60)
#   READING_TIMEOUT      seconds to wait for first reading after healthy (default 10)
#   SMOKE_TEARDOWN=1     run `docker compose down` before exiting (CI mode)
set -euo pipefail

INGEST_URL="${INGEST_URL:-http://localhost:4000}"
SIMULATOR_DEVICE_ID="${SIMULATOR_DEVICE_ID:-11111111-1111-1111-1111-111111111111}"
HEALTH_TIMEOUT="${HEALTH_TIMEOUT:-60}"
READING_TIMEOUT="${READING_TIMEOUT:-10}"

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$repo_root"

log() {
  echo "[smoke] $*"
}

cleanup_on_exit() {
  local rc=$?
  if [[ "${SMOKE_TEARDOWN:-0}" == "1" ]]; then
    log "SMOKE_TEARDOWN=1 — running 'docker compose down'"
    docker compose down >/dev/null 2>&1 || true
  fi
  exit "$rc"
}
trap cleanup_on_exit EXIT

log "ensuring stack is up (db + ingest + simulator)"
docker compose up -d --build db ingest simulator >/dev/null

log "waiting up to ${HEALTH_TIMEOUT}s for ingest /healthz at ${INGEST_URL}"
health_deadline=$(( $(date +%s) + HEALTH_TIMEOUT ))
healthy=0
while [[ $(date +%s) -lt $health_deadline ]]; do
  response="$(curl -fsS "${INGEST_URL}/healthz" 2>/dev/null || true)"
  if [[ "$response" == *'"ok":true'* ]]; then
    healthy=1
    break
  fi
  sleep 1
done

if [[ $healthy -ne 1 ]]; then
  log "FAIL: ingest did not become healthy within ${HEALTH_TIMEOUT}s"
  log "last response: ${response:-<empty>}"
  exit 1
fi
log "ingest healthy"

# Ask for readings in the last 5 minutes so we only see fresh points.
if date -u -d "5 minutes ago" +%Y-%m-%dT%H:%M:%SZ >/dev/null 2>&1; then
  since="$(date -u -d "5 minutes ago" +%Y-%m-%dT%H:%M:%SZ)"
else
  # BSD date (macOS) fallback
  since="$(date -u -v-5M +%Y-%m-%dT%H:%M:%SZ)"
fi

series_url="${INGEST_URL}/api/v0/devices/${SIMULATOR_DEVICE_ID}/series?metric=power_w&since=${since}"
log "polling series endpoint for up to ${READING_TIMEOUT}s: ${series_url}"

reading_deadline=$(( $(date +%s) + READING_TIMEOUT ))
last_body=""
while [[ $(date +%s) -lt $reading_deadline ]]; do
  status="$(curl -s -o /tmp/smoke-series.json -w '%{http_code}' "$series_url" || echo "000")"
  last_body="$(cat /tmp/smoke-series.json 2>/dev/null || true)"
  if [[ "$status" == "200" ]] && [[ "$last_body" == *'"points":['*'"ts":'* ]]; then
    log "PASS: received at least one point"
    log "body: $last_body"
    exit 0
  fi
  sleep 1
done

log "FAIL: no readings returned within ${READING_TIMEOUT}s after healthcheck"
log "last http status: ${status:-unknown}"
log "last body: ${last_body:-<empty>}"
exit 1
