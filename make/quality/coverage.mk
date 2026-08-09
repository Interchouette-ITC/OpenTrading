# Copyright (c) 2026 Interchouette-ITC
# SPDX-License-Identifier: BUSL-1.1

.PHONY: coverage coverage-summary coverage-html tarpaulin

coverage:
	cd backend && mkdir -p coverage && RUSTUP_TOOLCHAIN=stable cargo llvm-cov --workspace --locked --lcov \
		--output-path coverage/lcov.info

coverage-summary:
	cd backend && RUSTUP_TOOLCHAIN=stable cargo llvm-cov --workspace --locked --summary-only

coverage-html:
	cd backend && mkdir -p coverage && RUSTUP_TOOLCHAIN=stable cargo llvm-cov --workspace --locked --html \
		--output-dir coverage/html

tarpaulin:
	cd backend && mkdir -p coverage/tarpaulin && cargo tarpaulin --workspace --locked \
		--out Html --out Xml --output-dir coverage/tarpaulin
