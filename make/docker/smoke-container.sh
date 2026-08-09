#!/usr/bin/env bash
# Copyright (c) 2026 Interchouette-ITC
# SPDX-License-Identifier: BUSL-1.1
set -euo pipefail

image="${1:?Usage: smoke-container.sh IMAGE}"
cid="$(docker run -d --rm --network none -e POSTGRES_PASSWORD=ci-only-open-trading "$image")"
cleanup() {
  if docker inspect "$cid" > /dev/null 2>&1; then
    docker stop "$cid" > /dev/null || echo "Failed to stop test container $cid" >&2
  fi
}
trap cleanup EXIT

for ((attempt = 1; attempt <= 60; attempt++)); do
  if docker exec "$cid" curl -fsS http://127.0.0.1/api/health > /dev/null 2>&1 &&
     docker exec "$cid" curl -fsS http://127.0.0.1/trading/health > /dev/null 2>&1; then
    docker exec -i "$cid" psql -X -v ON_ERROR_STOP=1 -U open_trading -d open_trading <<'SQL'
DO $$
BEGIN
  IF (SELECT count(*) FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name IN ('watchlists', 'alerts')
        AND column_name = 'market_type') <> 2 THEN
    RAISE EXCEPTION 'Fresh schema is missing market_type columns';
  END IF;
  IF (SELECT count(*) FROM pg_constraint
      WHERE conrelid = 'public.watchlists'::regclass
        AND pg_get_constraintdef(oid) = 'UNIQUE (user_id, symbol, exchange_id, list_id, market_type)') <> 1 THEN
    RAISE EXCEPTION 'Fresh schema must have exactly one watchlist market constraint';
  END IF;
  IF to_regclass('public.seaql_migrations') IS NOT NULL THEN
    RAISE EXCEPTION 'Fresh schema must not create migration history';
  END IF;
END $$;
SQL
    echo "Container API and Rust health endpoints are ready"
    exit 0
  fi
  if ! docker inspect "$cid" > /dev/null 2>&1; then
    echo "Test container exited before becoming ready" >&2
    exit 1
  fi
  sleep 2
done
echo "Container health check timed out" >&2
docker logs "$cid" >&2
exit 1
