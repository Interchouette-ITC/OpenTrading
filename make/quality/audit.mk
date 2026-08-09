# Copyright (c) 2026 Interchouette-ITC
# SPDX-License-Identifier: BUSL-1.1

.PHONY: audit audit-wasm audit-tauri deny machete outdated

audit:
	cd backend && cargo audit

audit-wasm:
	cargo audit --file wasm/Cargo.lock

audit-tauri:
	cargo audit --file desktop/tauri/src-tauri/Cargo.lock

deny:
	cd backend && cargo deny check

machete:
	cd backend && cargo machete

outdated:
	cd backend && cargo outdated --workspace
