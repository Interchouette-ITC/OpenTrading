// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Application config loaded from env (`ADDR`, `PORT`, `MCP_ADDR`, `MCP_PORT`, etc.).

use serde::Deserialize;
use tracing::error;

/// Default API bind address when not set via env.
pub const DEFAULT_ADDR: &str = "localhost";
/// Default API port when not set via env.
pub const DEFAULT_PORT: u16 = 2000;
/// Default MCP HTTP bind address when not set via env.
pub const DEFAULT_MCP_ADDR: &str = "localhost";
/// Default MCP HTTP port when not set via env.
pub const DEFAULT_MCP_PORT: u16 = 8181;

#[derive(Debug, Clone, Deserialize)]
pub struct Config {
    #[serde(default = "default_addr")]
    addr: String,
    #[serde(default = "default_port")]
    port: u16,
    #[serde(default = "default_mcp_addr")]
    mcp_addr: String,
    #[serde(default = "default_mcp_port")]
    mcp_port: u16,
    #[serde(default)]
    force_rest_mode: bool,
}

fn default_addr() -> String {
    DEFAULT_ADDR.to_string()
}

const fn default_port() -> u16 {
    DEFAULT_PORT
}

fn default_mcp_addr() -> String {
    DEFAULT_MCP_ADDR.to_string()
}

const fn default_mcp_port() -> u16 {
    DEFAULT_MCP_PORT
}

impl Config {
    /// Loads config from environment. Loads .env first unless `DOTENV_DISABLE` is set.
    #[must_use]
    pub fn load() -> Self {
        Self::from_env().unwrap_or_else(|e| {
            error!("Failed to load config: {e}");
            std::process::exit(1);
        })
    }

    fn from_env() -> Result<Self, config::ConfigError> {
        let dotenv_disabled = std::env::var("DOTENV_DISABLE").is_ok();
        if !dotenv_disabled {
            dotenvy::dotenv().ok();
        }

        // Env keys: ADDR, PORT, MCP_ADDR, MCP_PORT (separator __ so e.g. MCP_PORT works).
        let settings = config::Config::builder()
            .add_source(config::Environment::default().separator("__"))
            .set_default("addr", DEFAULT_ADDR)?
            .set_default("port", DEFAULT_PORT)?
            .set_default("mcp_addr", DEFAULT_MCP_ADDR)?
            .set_default("mcp_port", DEFAULT_MCP_PORT)?
            .set_default("force_rest_mode", false)?
            .build()?;
        settings.try_deserialize()
    }

    #[must_use]
    pub fn addr(&self) -> &str {
        &self.addr
    }

    #[must_use]
    pub const fn port(&self) -> u16 {
        self.port
    }

    /// Full bind address for the API server (e.g. `localhost:2000`).
    #[must_use]
    pub fn listen_addr(&self) -> String {
        format!("{}:{}", self.addr, self.port)
    }

    #[must_use]
    pub fn mcp_addr(&self) -> &str {
        &self.mcp_addr
    }

    #[must_use]
    pub const fn mcp_port(&self) -> u16 {
        self.mcp_port
    }

    /// Full bind address for the MCP HTTP server (e.g. `localhost:8181`).
    #[must_use]
    pub fn mcp_listen_addr(&self) -> String {
        format!("{}:{}", self.mcp_addr, self.mcp_port)
    }

    /// When true, exchange WebSocket feeds are not started; watchlist prices use REST only.
    #[must_use]
    pub const fn force_rest_mode(&self) -> bool {
        self.force_rest_mode
    }
}

/// Backend base URL from config (`http://addr:port`).
#[must_use]
pub fn backend_base_url() -> String {
    let cfg = Config::load();
    format!("http://{}:{}", cfg.addr(), cfg.port())
}

/// MCP HTTP base URL from config (`http://addr:port`).
#[must_use]
pub fn mcp_http_base_url() -> String {
    let cfg = Config::load();
    format!("http://{}:{}", cfg.mcp_addr(), cfg.mcp_port())
}
