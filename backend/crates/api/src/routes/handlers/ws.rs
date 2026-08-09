// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Shared helpers for WebSocket upgrade handlers.

use actix_web::{HttpResponse, http::StatusCode};

/// Returns `Some(HttpResponse)` with 503 when WS handling is disabled.
#[must_use]
pub fn service_unavailable_if_rest(
    force_rest_mode: bool,
    reason: &'static str,
) -> Option<HttpResponse> {
    if force_rest_mode {
        Some(
            HttpResponse::build(StatusCode::SERVICE_UNAVAILABLE)
                .reason(reason)
                .finish(),
        )
    } else {
        None
    }
}

/// Sends a JSON `{"type": "error", "error": "<msg>"}` text frame. Ignores send failure.
pub async fn send_ws_error(session: &mut actix_ws::Session, error_msg: impl std::fmt::Display) {
    let _ = session
        .text(
            serde_json::json!({
                "type": "error",
                "error": error_msg.to_string()
            })
            .to_string(),
        )
        .await;
}
