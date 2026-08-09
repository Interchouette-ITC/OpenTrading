// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/** Default Rust backend URL when RUST_BACKEND_URL is unset (non-production). */
export const DEFAULT_RUST_BACKEND_URL = 'http://localhost:2000';

/** Default PostgREST URL when PGRST_URL is unset (non-production). */
export const DEFAULT_PGRST_URL = 'http://localhost:2345';

/** Inclusive lower bound for watchlist/alert group color_index. */
export const COLOR_INDEX_MIN = 0;

/** Inclusive upper bound for watchlist/alert group color_index. */
export const COLOR_INDEX_MAX = 4;
