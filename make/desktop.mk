# Copyright (c) 2026 Interchouette-ITC
# SPDX-License-Identifier: BUSL-1.1

# --- Desktop (Electron) ---

desktop-build-frontend:
	cd frontend && npm install && npx nx build www --configuration=electron && npm run build:api
	bash desktop/scripts/install-nest-dist-deps.sh

desktop-download-postgrest:
	@bash desktop/scripts/download-postgrest.sh

desktop-download-postgres:
	@bash desktop/scripts/download-postgres.sh

$(DESKTOP_PG_TEMPLATE_STAMP): docker/init.sql docker/bootstrap-roles.sql desktop/scripts/build-postgres-template.sh
	@test -x $(DESKTOP_BINARIES)/postgres/bin/pg_ctl || $(MAKE) desktop-download-postgres POSTGRES_TARGETS=host
	@POSTGRES_VERSION=$(POSTGRES_VERSION) bash desktop/scripts/build-postgres-template.sh
	@date -Iseconds > $@

desktop-build-postgres-template: $(DESKTOP_PG_TEMPLATE_STAMP)

# Electron dev: start Docker first (make docker-run), then run this target.
desktop-dev: desktop-build-frontend
	cd backend && cargo build --bin open-trading-api --bin open-trading-mcp
	$(MAKE) desktop-stage-binaries RUST_TARGET=$(RUST_DEBUG)
	cd $(DESKTOP_DIR) && npm install && npm start

desktop-stage-binaries:
	@mkdir -p $(DESKTOP_BINARIES)
	@if [ -f $(RUST_TARGET)/open-trading-api.exe ]; then \
		cp $(RUST_TARGET)/open-trading-api.exe $(DESKTOP_BINARIES)/; \
		cp $(RUST_TARGET)/open-trading-mcp.exe $(DESKTOP_BINARIES)/; \
	else \
		cp $(RUST_TARGET)/open-trading-api $(DESKTOP_BINARIES)/; \
		cp $(RUST_TARGET)/open-trading-mcp $(DESKTOP_BINARIES)/; \
	fi

desktop-clean:
	rm -rf $(DESKTOP_DIR)/release $(DESKTOP_BINARIES)

# --- Desktop (Tauri; parallel to Electron; do not replace Electron) ---

tauri-build-frontend: desktop-build-frontend

# Phase 0 spike: UI only; expects Nest/Rust already up.
tauri-spike: tauri-build-frontend
	cd $(TAURI_DIR) && npm install && env -u CARGO_TARGET_DIR npm run dev

# Phase 1: build frontend + Rust bins, stage binaries, spawn sidecars in Tauri.
# Requires Docker Postgres (:5433) + PostgREST (:2345). See desktop/tauri/README.md.
tauri-dev: tauri-build-frontend
	cd backend && cargo build --bin open-trading-api --bin open-trading-mcp
	$(MAKE) desktop-stage-binaries RUST_TARGET=$(RUST_DEBUG)
	cd $(TAURI_DIR) && npm install && env -u CARGO_TARGET_DIR npm run dev

# Package Electron for this OS (AppImage/.deb on Linux, portable/NSIS on Windows).
desktop-electron:
	bash desktop/scripts/ci-build.sh

# Package Tauri for this OS (AppImage on Linux).
desktop-tauri:
	bash desktop/scripts/tauri-ci-build.sh

desktop-stage-node:
	bash desktop/scripts/stage-node.sh
