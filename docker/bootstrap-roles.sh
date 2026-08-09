#!/bin/bash
# Copyright (c) 2026 Interchouette-ITC
# SPDX-License-Identifier: BUSL-1.1

set -e

: "${POSTGRES_PASSWORD_API:=dev-secret-rust-api}"
: "${POSTGRES_PASSWORD_REST:=dev-secret-postgrest}"

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" \
  -v password_api="${POSTGRES_PASSWORD_API}" \
  -v password_rest="${POSTGRES_PASSWORD_REST}" \
  -f /docker/bootstrap-roles.sql
