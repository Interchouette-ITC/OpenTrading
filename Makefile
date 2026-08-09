# Copyright (c) 2026 Interchouette-ITC
# SPDX-License-Identifier: BUSL-1.1

.DEFAULT_GOAL := test

include make/common.mk
include make/core.mk
include make/docker/docker.mk
include make/quality.mk
include make/version/version.mk
include make/release/release.mk
include make/desktop.mk
include make/help.mk
