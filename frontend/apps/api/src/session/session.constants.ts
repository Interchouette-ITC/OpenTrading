// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

export const SESSION_COOKIE_NAME = 'ot_session';

/** Dev fallback when SESSION_SECRET is unset; must match Rust DEFAULT_SESSION_SECRET. */
export const DEFAULT_SESSION_SECRET = 'dev-secret-change-me';

/** Session cookie lifetime (30 days). */
export const SESSION_COOKIE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

/** Short-lived JWT for Rust LLM routes. */
export const RUST_TOKEN_EXPIRES_IN = '15m';
