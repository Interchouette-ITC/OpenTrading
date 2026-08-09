// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/** Coalesce window (ms) for initial OHLC snapshots before a single commit. */
export const CHART_LOAD_COALESCE_MS = 50;

/** Max rAF attempts while waiting for chart panes to register after commit. */
export const CHART_LOAD_SETTLE_MAX_ATTEMPTS = 16;
