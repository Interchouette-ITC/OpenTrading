// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Maps shared and HTTP errors to MCP `ErrorData`.

use reqwest::StatusCode;
use rmcp::model::{ErrorCode, ErrorData as McpError};

/// Builds MCP error with message that includes `exchange_id` and exchange label.
pub fn market_error_to_mcp(e: &shared::markets::MarketError, exchange_id: u64) -> McpError {
    let label = shared::markets::list_exchanges()
        .into_iter()
        .find(|x| x.exchange_id == exchange_id)
        .map_or_else(|| "unknown".to_string(), |x| x.exchange);
    let msg = format!("exchange_id={exchange_id} ({label}): {e}");
    McpError::new(ErrorCode(-32603), msg, None)
}

/// Maps a `reqwest` transport error to MCP.
pub fn reqwest_to_mcp(context: &str, err: &reqwest::Error) -> McpError {
    McpError::new(ErrorCode(-32603), format!("{context}: {err}"), None)
}

/// Maps a non-success HTTP status and body snippet to MCP.
pub fn http_status_to_mcp(context: &str, status: StatusCode, body: &str) -> McpError {
    let snippet: String = body.chars().take(500).collect();
    McpError::new(
        ErrorCode(-32603),
        format!("{context}: HTTP {status}: {snippet}"),
        None,
    )
}
