#!/usr/bin/env bash
# SPDX-License-Identifier: BUSL-1.1
# Installs production node_modules for the packaged Nest API dist.
#
# Nx generatePackageJson may produce a lockfile that npm ci cannot use.
set -euo pipefail

export SCARF_ANALYTICS=false

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
NEST_DIST="${1:-${REPO_ROOT}/frontend/dist/apps/api}"

if [[ ! -f "${NEST_DIST}/package.json" ]]; then
  echo "Nest API dist not found: ${NEST_DIST}/package.json" >&2
  echo "Run: cd frontend && npm run build:api" >&2
  exit 1
fi

echo "==> Installing Nest API production dependencies"
cd "${NEST_DIST}"
npm install --omit=dev
