#!/usr/bin/env bash
# Only Nginx publishes host ports. Check internal services inside Compose.
set -u
cd "$(dirname "$0")" || exit 1
status=0
check() {
  printf '\n%s\n' "$1"
  shift
  "$@" || status=1
}
check "Services" docker compose ps
check "Nginx configuration" docker compose exec -T nginx nginx -t
check "LibreOffice API" docker compose exec -T libreoffice-api curl -fsS --max-time 10 http://localhost:3000/health
check "Python API" docker compose exec -T python-api curl -fsS --max-time 10 http://localhost:3001/health
check "Redis" docker compose exec -T redis sh -ec '
  export REDISCLI_AUTH="${REDIS_PASSWORD:?Missing Redis password}"
  test "$(redis-cli --raw PING)" = PONG
  echo PONG
'
check "HTTPS through Nginx" curl -fsS --max-time 10 --resolve api.pdfghar.in:443:127.0.0.1 https://api.pdfghar.in/health
printf '\n'
exit "$status"
