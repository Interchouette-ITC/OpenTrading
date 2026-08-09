#!/usr/bin/env bash
# Copyright (c) 2026 Interchouette-ITC
# SPDX-License-Identifier: BUSL-1.1

# Downloads PostgREST static binaries into desktop/electron/binaries/ (not committed).
set -euo pipefail

POSTGREST_VERSION="${POSTGREST_VERSION:-v14.13}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=download-common.sh
source "${SCRIPT_DIR}/download-common.sh"
OUT_DIR="${1:-${SCRIPT_DIR}/../electron/binaries}"
TMP_DIR="$(mktemp -d)"
BASE_URL="https://github.com/PostgREST/postgrest/releases/download/${POSTGREST_VERSION}"

cleanup() {
  rm -rf "${TMP_DIR}"
}
trap cleanup EXIT

mkdir -p "${OUT_DIR}"

postgrest_is_installed() {
  local dir="$1"
  case "$(uname -s)" in
    MINGW* | MSYS* | CYGWIN*) [[ -x "${dir}/postgrest.exe" ]] ;;
    *) [[ -x "${dir}/postgrest" ]] ;;
  esac
}

download_failed() {
  if postgrest_is_installed "${OUT_DIR}"; then
    echo "WARNING: PostgREST download failed or timed out; using existing install in ${OUT_DIR}" >&2
    echo "Set POSTGREST_FORCE_DOWNLOAD=1 to require a fresh download." >&2
    return 0
  fi
  echo "PostgREST download failed and no existing install found in ${OUT_DIR}" >&2
  return 1
}

download_linux() {
  local archive="postgrest-${POSTGREST_VERSION}-linux-static-x86-64.tar.xz"
  if ! curl_download "${BASE_URL}/${archive}" "${TMP_DIR}/${archive}"; then
    download_failed
    return $?
  fi
  tar -xJf "${TMP_DIR}/${archive}" -C "${TMP_DIR}"
  install -m 755 "${TMP_DIR}/postgrest" "${OUT_DIR}/postgrest"
  echo "Installed ${OUT_DIR}/postgrest"
}

download_windows() {
  local archive="postgrest-${POSTGREST_VERSION}-windows-x86-64.zip"
  if ! curl_download "${BASE_URL}/${archive}" "${TMP_DIR}/${archive}"; then
    download_failed
    return $?
  fi
  unzip -q "${TMP_DIR}/${archive}" -d "${TMP_DIR}/win"
  install -m 755 "${TMP_DIR}/win/postgrest.exe" "${OUT_DIR}/postgrest.exe"
  echo "Installed ${OUT_DIR}/postgrest.exe"
}

download_macos() {
  local arch suffix archive
  arch="$(uname -m)"
  case "${arch}" in
    arm64) suffix="macos-aarch64" ;;
    x86_64) suffix="macos-x86-64" ;;
    *)
      echo "Unsupported macOS architecture: ${arch}" >&2
      exit 1
      ;;
  esac
  archive="postgrest-${POSTGREST_VERSION}-${suffix}.tar.xz"
  if ! curl_download "${BASE_URL}/${archive}" "${TMP_DIR}/${archive}"; then
    download_failed
    return $?
  fi
  tar -xJf "${TMP_DIR}/${archive}" -C "${TMP_DIR}"
  install -m 755 "${TMP_DIR}/postgrest" "${OUT_DIR}/postgrest"
  echo "Installed ${OUT_DIR}/postgrest"
}

if postgrest_is_installed "${OUT_DIR}" && [[ "${POSTGREST_FORCE_DOWNLOAD:-0}" != "1" ]]; then
  echo "Using existing PostgREST in ${OUT_DIR} (set POSTGREST_FORCE_DOWNLOAD=1 to re-download)"
  exit 0
fi

case "${POSTGREST_TARGETS:-host}" in
  all)
    download_linux
    download_windows
    ;;
  host)
    case "$(uname -s)" in
      Linux) download_linux ;;
      Darwin) download_macos ;;
      MINGW* | MSYS* | CYGWIN*)
        download_windows
        ;;
      *)
        echo "Unsupported host OS for PostgREST download: $(uname -s)" >&2
        exit 1
        ;;
    esac
    ;;
  *)
    echo "Unknown POSTGREST_TARGETS=${POSTGREST_TARGETS} (use host or all)" >&2
    exit 1
    ;;
esac
