#!/usr/bin/env bash
# Copyright (c) 2026 Interchouette-ITC
# SPDX-License-Identifier: BUSL-1.1
set -euo pipefail

: "${DOCKER_USERNAME:?DOCKER_USERNAME is required}"
: "${VERSION:?VERSION is required}"
: "${CHANNEL:?CHANNEL is required}"
[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "Invalid version: $VERSION" >&2; exit 1; }
case "$CHANNEL" in
  stable) tags=("$VERSION" latest) ;;
  preview) tags=(dev-preview) ;;
  *) echo "Invalid release channel: $CHANNEL" >&2; exit 1 ;;
esac

images=(
  "${DOCKER_USERNAME}/open-trading"
  ghcr.io/groussac/open-trading
  ghcr.io/open-trading-ai/open-trading
  ghcr.io/interchouette-itc/open-trading
  ghcr.io/opentradingai/open-trading
)
docker buildx build --platform linux/amd64 --load \
  --build-arg "APP_VERSION=$VERSION" -t open-trading-release:local -f docker/Dockerfile .
for image in "${images[@]}"; do
  for tag in "${tags[@]}"; do
    docker tag open-trading-release:local "$image:$tag"
    docker push "$image:$tag"
  done
done
