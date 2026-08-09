#!/usr/bin/env bash
# Copyright (c) 2026 Interchouette-ITC
# SPDX-License-Identifier: BUSL-1.1

# Shared download helpers for desktop binary scripts.

DOWNLOAD_CONNECT_TIMEOUT="${DOWNLOAD_CONNECT_TIMEOUT:-30}"
DOWNLOAD_MAX_TIME="${DOWNLOAD_MAX_TIME:-600}"

# Downloads URL to output path; returns non-zero on timeout or HTTP error.
curl_download() {
  local url="$1"
  local out="$2"
  curl -fsSL \
    --connect-timeout "${DOWNLOAD_CONNECT_TIMEOUT}" \
    --max-time "${DOWNLOAD_MAX_TIME}" \
    --retry 2 \
    --retry-delay 5 \
    "${url}" -o "${out}"
}
