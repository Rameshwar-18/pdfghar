#!/usr/bin/env bash
# Called over SSH with the existing Compose directory as the working directory.
set -euo pipefail

stage=$(cd "$(dirname "$0")/.." && pwd)
src="$stage/libreoffice-api"
previous="$stage/previous"
live=$PWD
[[ -s .env && -f docker-compose.yml ]] || {
  echo "DEPLOY_PATH must contain the existing docker-compose.yml and .env" >&2
  exit 1
}
exec 9>.pdfghar-deploy.lock
flock -n 9 || { echo "Another deployment is in progress" >&2; exit 1; }

# Use the live server's .env, never the previous container's stale configuration.
unset SUPABASE_URL SUPABASE_SERVICE_ROLE_KEY

compose=(docker compose --env-file "$PWD/.env" -f "$PWD/docker-compose.yml")
project=$("${compose[@]}" config --format json | python3 -c 'import json,sys; print(json.load(sys.stdin)["name"])')
candidate=(docker compose -p "$project" --env-file "$PWD/.env" -f "$src/docker-compose.yml")

# Build from the isolated archive so Docker never sees the SSH user's home directory.
"${candidate[@]}" config --format json | python3 -c '
import json, sys
services = json.load(sys.stdin)["services"]
env = services["libreoffice-api"]["environment"]
if not env.get("SUPABASE_URL","").startswith("https://") or not env.get("SUPABASE_SERVICE_ROLE_KEY"):
    sys.exit("Configure Supabase on the server for admin monitoring and conversion statistics")
key = services["libreoffice-api"]["environment"]["SERVER_API_KEY"]
password = services["redis"]["healthcheck"]["test"][3]
if not password or password.startswith(("change-this", "your-strong-")):
    sys.exit("Set REDIS_PASSWORD in the server .env first")
if key and (len(key) < 32 or key == password):
    sys.exit("Use a fresh independent SERVER_API_KEY or leave it empty")
'
docker run --rm --add-host libreoffice-api:127.0.0.1 \
  -v "$src/nginx.conf:/etc/nginx/conf.d/default.conf:ro" \
  -v /etc/letsencrypt:/etc/letsencrypt:ro nginx:alpine nginx -t

# Back up exactly the files carried in the archive. Keep the existing project and volumes.
mkdir "$previous"
mapfile -d '' files < <(cd "$src" && find . -type f -print0)
existing=()
new_files=()
for f in "${files[@]}"; do
  if [[ -f "$f" ]]; then existing+=("$f"); else new_files+=("$f"); fi
done
cp --parents -- "${existing[@]}" "$previous/"
docker inspect --format '{{.Image}} {{.Config.Image}}' libreoffice-api python-api > "$previous/images"

activate() {
  "${compose[@]}" up -d --no-build --wait --wait-timeout 180 libreoffice-api python-api
  # Recreate Nginx so the new bind mount and upstream address are both picked up.
  "${compose[@]}" up -d --no-deps --force-recreate nginx
  curl -fsS --retry 8 --retry-delay 2 --retry-all-errors --max-time 10 \
    --resolve api.pdfghar.in:443:127.0.0.1 https://api.pdfghar.in/health |
    python3 -c 'import json,sys; sys.exit(json.load(sys.stdin).get("status") != "ok")'
  if [[ "$verifying_candidate" == true ]]; then
    curl -fsS --max-time 10 --resolve api.pdfghar.in:443:127.0.0.1 \
      -H 'Origin: https://pdfghar.in' -H 'Content-Type: application/json' \
      -d '{"route":"convert/pdf-to-docx"}' https://api.pdfghar.in/conversion-ticket |
      python3 -c 'import json,sys; sys.exit(not json.load(sys.stdin).get("ticket"))'
  fi
}

rollback() {
  verifying_candidate=false
  echo "Deployment failed. Restoring previous image tags." >&2
  while read -r id tag; do
    docker image tag "$id" "$tag"
  done < "$previous/images"
  if [[ "$installing" == true ]]; then
    (cd "$previous" && cp --parents -- "${existing[@]}" "$live/")
    for f in "${new_files[@]}"; do rm -f -- "$live/$f"; done
    activate
    echo "Previous API restored." >&2
  fi
}

verifying_candidate=true
installing=false
trap rollback EXIT
"${candidate[@]}" build libreoffice-api python-api
installing=true
(cd "$src" && cp --parents -- "${files[@]}" "$live/")
activate
trap - EXIT
echo "API deployment healthy"
