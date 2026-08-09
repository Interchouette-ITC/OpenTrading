# Copyright (c) 2026 Interchouette-ITC
# SPDX-License-Identifier: BUSL-1.1

.PHONY: test-release
test-release:
	node --test make/release/release.test.mjs
