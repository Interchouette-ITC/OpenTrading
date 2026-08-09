# Copyright (c) 2026 Interchouette-ITC
# SPDX-License-Identifier: BUSL-1.1

# Version management (canonical: backend/Cargo.toml [workspace.package].version)
metadata-check:
	@bash make/version/metadata-check.sh

version-check:
	@node make/version/version-check.mjs

.PHONY: version-check

version-show:
	@bash make/version/version-sync.sh show

version-bump-patch:
	@bash make/version/version-sync.sh bump patch

version-bump-minor:
	@bash make/version/version-sync.sh bump minor

version-bump-major:
	@bash make/version/version-sync.sh bump major

version-set:
	@if [ -z "$(VERSION)" ]; then \
		echo "❌ Usage: make version-set VERSION=x.y.z"; \
		echo "   Example: make version-set VERSION=1.0.1"; \
		exit 1; \
	fi
	@bash make/version/version-sync.sh set "$(VERSION)"


pack:
	cd wasm && make pack
