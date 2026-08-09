#!/usr/bin/env bash
# SPDX-License-Identifier: BUSL-1.1
# Stages the host `node` binary into desktop/electron/binaries/ for packaged Tauri
# (Nest sidecar). Dev uses PATH directly; the bundle needs a copy beside nest-api.
#
# No network download — use the Node already on this machine (e.g. nvm, apt, fnm).
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OUT_DIR="${1:-${SCRIPT_DIR}/../electron/binaries}"
MIN_NODE_MAJOR="${MIN_NODE_MAJOR:-20}"

node_is_installed() {
  local dir="$1"
  case "$(uname -s)" in
    MINGW* | MSYS* | CYGWIN*) [[ -x "${dir}/node.exe" ]] ;;
    *) [[ -x "${dir}/node" ]] ;;
  esac
}

stage_from_path() {
  local src version major dest
  src="$(command -v node)" || {
    echo "node not found on PATH. Install Node ${MIN_NODE_MAJOR}+ (you have it for frontend builds)." >&2
    return 1
  }
  version="$("${src}" -v 2>/dev/null | sed 's/^v//')" || {
    echo "Could not read version from: ${src}" >&2
    return 1
  }
  major="${version%%.*}"
  if [[ -z "${major}" || "${major}" -lt "${MIN_NODE_MAJOR}" ]]; then
    echo "Node v${version} at ${src} is too old; need v${MIN_NODE_MAJOR}+" >&2
    return 1
  fi
  mkdir -p "${OUT_DIR}"
  case "$(uname -s)" in
    MINGW* | MSYS* | CYGWIN*)
      dest="${OUT_DIR}/node.exe"
      install -m 755 "${src}" "${dest}"
      ;;
    *)
      dest="${OUT_DIR}/node"
      install -m 755 "${src}" "${dest}"
      ;;
  esac
  echo "Staged Node.js v${version} from ${src} -> ${dest}"
}

if node_is_installed "${OUT_DIR}" && [[ "${NODE_FORCE_STAGE:-0}" != "1" ]]; then
  echo "Using existing staged Node in ${OUT_DIR} (set NODE_FORCE_STAGE=1 to refresh from PATH)"
  exit 0
fi

stage_from_path
