// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Single source for Postgres connection URL and sslmode.
//!
//! Used by the API server. Env vars and defaults: required
//! `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_NAME`, `POSTGRES_USER_API`, `POSTGRES_PASSWORD_API`;
//! optional `POSTGRES_SSLMODE` (default: disable).

/// Default sslmode when `POSTGRES_SSLMODE` is unset.
pub const DEFAULT_SSLMODE: &str = "disable";

/// Default host when `POSTGRES_HOST` is unset (e.g. local dev).
pub const DEFAULT_HOST: &str = "localhost";

/// Default port when `POSTGRES_PORT` is unset.
pub const DEFAULT_PORT: &str = "5433";

/// Default database name when `POSTGRES_NAME` is unset.
pub const DEFAULT_NAME: &str = "open_trading";

/// Returns the Postgres connection URL from `POSTGRES_*` env vars.
///
/// Required: `POSTGRES_USER_API`, `POSTGRES_PASSWORD_API`. Optional with defaults:
/// `POSTGRES_HOST` (localhost), `POSTGRES_PORT` (5433), `POSTGRES_NAME` (`open_trading`),
/// `POSTGRES_SSLMODE` (disable).
#[must_use]
pub fn database_url() -> String {
    let host = std::env::var("POSTGRES_HOST").unwrap_or_else(|_| DEFAULT_HOST.to_string());
    let port = std::env::var("POSTGRES_PORT").unwrap_or_else(|_| DEFAULT_PORT.to_string());
    let name = std::env::var("POSTGRES_NAME").unwrap_or_else(|_| DEFAULT_NAME.to_string());
    let user = required_env("POSTGRES_USER_API");
    let password = required_env("POSTGRES_PASSWORD_API");
    let sslmode = std::env::var("POSTGRES_SSLMODE").unwrap_or_else(|_| DEFAULT_SSLMODE.to_string());

    format!("postgres://{user}:{password}@{host}:{port}/{name}?sslmode={sslmode}")
}

fn required_env(key: &str) -> String {
    std::env::var(key).unwrap_or_else(|_| {
        tracing::error!("Missing required environment variable: {key}");
        std::process::exit(1);
    })
}
