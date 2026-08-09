#!/usr/bin/env bash
# Copyright (c) 2026 Interchouette-ITC
# SPDX-License-Identifier: BUSL-1.1

# Product MCP smoke: build binary + domain checklist against host hybrid stack.
# Requires Nest (:3000) and preferably Rust API (:2000) for plan/markets.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "${ROOT}/backend"

export OT_RUST_URL="${OT_RUST_URL:-http://localhost:2000}"
export OT_NEST_URL="${OT_NEST_URL:-http://localhost:3000}"

echo "== build open-trading-mcp =="
cargo build --quiet --bin open-trading-mcp

echo "== catalog / unit gates =="
cargo test -p open-trading-mcp --quiet --lib definitions_cover_catalog
cargo test -p open-trading-mcp --quiet --lib public_router_expected_set
cargo test -p open-trading-mcp --quiet --lib handler_descriptions_match_catalog
cargo test -p open-trading-mcp --quiet --lib in_app_definitions_include_nest_domains

echo "== live domain smoke (Nest + markets) =="
cargo test -p open-trading-mcp --quiet --lib smoke_product_domains -- --ignored --nocapture

echo "OK: product MCP smoke passed"
