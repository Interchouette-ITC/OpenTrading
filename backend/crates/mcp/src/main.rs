// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

use tracing::{error, info};
use tracing_subscriber::{EnvFilter, fmt};

#[tokio::main]
async fn main() {
    let filter = EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info"));
    let http = std::env::args().any(|a| a == "--http");
    // Stdio mode: logs must go to stderr so stdout is pure JSON-RPC for the client.
    if http {
        fmt().with_env_filter(filter).init();
    } else {
        fmt()
            .with_writer(std::io::stderr)
            .with_env_filter(filter)
            .init();
    }

    if http {
        info!("open-trading MCP server (HTTP mode)");
        if let Err(e) = open_trading_mcp::run_http().await {
            error!("Error starting MCP HTTP server: {e}");
            std::process::exit(1);
        }
    } else {
        info!(
            tool_count = open_trading_mcp::public_tool_count(),
            "open-trading MCP server (stdio)"
        );
        if let Err(e) = open_trading_mcp::run().await {
            error!("Error starting MCP server: {e}");
            std::process::exit(1);
        }
    }
}
