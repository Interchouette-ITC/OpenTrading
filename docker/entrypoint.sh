#!/bin/bash
# Copyright (c) 2026 Interchouette-ITC
# SPDX-License-Identifier: BUSL-1.1

set -euo pipefail

export POSTGRES_HOST=127.0.0.1
export POSTGRES_PORT=5432
export POSTGRES_NAME="${POSTGRES_NAME:-open_trading}"
export POSTGRES_USER="${POSTGRES_USER:-open_trading}"
export POSTGRES_DB="${POSTGRES_DB:-open_trading}"
export POSTGRES_USER_API="${POSTGRES_USER_API:-rust_api}"

: "${POSTGRES_PASSWORD_API:=dev-secret-rust-api}"
: "${POSTGRES_PASSWORD_REST:=dev-secret-postgrest}"
: "${PGRST_JWT_SECRET:=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa}"
: "${BASE_HREF:=/}"
: "${SESSION_SECRET:=dev-secret-change-me}"
export POSTGRES_PASSWORD_API POSTGRES_PASSWORD_REST PGRST_JWT_SECRET

shutdown() {
  echo "Shutting down..."
  jobs -p | xargs -r kill 2>/dev/null || true
  wait || true
}
trap shutdown SIGTERM SIGINT

echo "Starting PostgreSQL..."
/usr/local/bin/docker-entrypoint.sh postgres \
  -c ssl=on \
  -c ssl_cert_file=/etc/postgresql/certs/server.crt \
  -c ssl_key_file=/etc/postgresql/certs/server.key \
  -c log_checkpoints=off \
  -c log_min_messages=warning &

until pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB" >/dev/null 2>&1; do
  sleep 1
done

if [ "${MCP_HTTP_ENABLED:-true}" = "true" ]; then
  echo "Starting MCP HTTP server on :${MCP_PORT:-81}..."
  MCP_ADDR=0.0.0.0 MCP_PORT="${MCP_PORT:-81}" MCP_CORS_ENABLED="${MCP_CORS_ENABLED:-true}" \
    /usr/local/bin/open-trading-mcp --http &
fi

echo "Starting PostgREST..."
PGRST_DB_URI="postgres://authenticator:${POSTGRES_PASSWORD_REST}@127.0.0.1:5432/${POSTGRES_DB}" \
PGRST_DB_SCHEMA=public \
PGRST_DB_ANON_ROLE=web_user \
PGRST_JWT_SECRET="$PGRST_JWT_SECRET" \
PGRST_SERVER_PORT=2345 \
  /usr/local/bin/postgrest &

echo "Starting Rust API..."
ADDR=0.0.0.0 PORT=2000 MCP_BIN=/usr/local/bin/open-trading-mcp \
  /usr/local/bin/open-trading-api &

echo "Waiting for Rust API..."
until curl -sf http://127.0.0.1:2000/health >/dev/null; do
  sleep 1
done
echo "Rust API is ready."

echo "Starting Nest API..."
cd /app/nest
HOST=0.0.0.0 PORT=3000 NODE_ENV=production \
PGRST_URL=http://127.0.0.1:2345 \
RUST_BACKEND_URL=http://127.0.0.1:2000 \
SESSION_SECRET="$SESSION_SECRET" \
  node main.js &

INDEX_FILE="/usr/share/nginx/html/index.html"
case "$BASE_HREF" in
  /) ;;
  */) ;;
  *) BASE_HREF="${BASE_HREF}/" ;;
esac

if grep -q '<base href' "$INDEX_FILE"; then
  sed -i -E "s|<base href=\"[^\"]*\"[[:space:]]*/?>|<base href=\"$BASE_HREF\" />|g" "$INDEX_FILE"
else
  sed -i "/<head>/a\\
    <base href=\"$BASE_HREF\" />" "$INDEX_FILE"
fi
echo "BASE_HREF=$BASE_HREF"

echo "Starting nginx..."
exec nginx -g 'daemon off;'
