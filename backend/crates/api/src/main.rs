// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

use crate::server::run_server;
use open_trading_api::VERSION;
use std::sync::LazyLock;
use tracing::error;
use tracing::info;
use tracing_subscriber::{EnvFilter, fmt};

mod app_config;
mod constants;
mod conversation_messages;
mod database;
mod error;
mod llm_dump;
mod pattern_geometry;
pub(crate) mod routes;
pub(crate) mod server;
mod session_auth;
pub(crate) mod slack;
mod utils;

static TRACING_INIT: LazyLock<()> = LazyLock::new(|| {
    let filter = EnvFilter::try_from_default_env()
        .unwrap_or_else(|_| EnvFilter::new("info"))
        .add_directive(
            "sqlx::query=warn"
                .parse()
                .expect("invalid tracing directive"),
        )
        .add_directive(
            "sqlx::query_as=warn"
                .parse()
                .expect("invalid tracing directive"),
        )
        .add_directive(
            "sqlx::postgres::notice=warn"
                .parse()
                .expect("invalid tracing directive"),
        )
        .add_directive(
            "sea_orm::query=warn"
                .parse()
                .expect("invalid tracing directive"),
        )
        .add_directive(
            "open_trading_llm=info"
                .parse()
                .expect("invalid tracing directive"),
        )
        .add_directive(
            "open_trading_api::routes::handlers::llm_stream=info"
                .parse()
                .expect("invalid tracing directive"),
        );
    fmt()
        .with_env_filter(filter)
        .with_writer(std::io::stdout)
        .init();
});

#[tokio::main]
async fn main() {
    // Initialize tracing
    LazyLock::force(&TRACING_INIT);

    let args: Vec<String> = std::env::args().collect();
    if args.len() >= 2 && args[1] == "llm-dump-models" {
        let _ = app_config::Config::load();
        if let Err(e) = llm_dump::run(&args[2..]).await {
            error!("llm-dump-models failed: {e}");
            std::process::exit(1);
        }
        return;
    }

    info!("OpenTrading API {}", VERSION);

    // Initialize config
    let config = app_config::Config::load();

    if let Err(e) = run_server(config).await {
        error!("Server error: {e}");
        std::process::exit(1);
    }
}
