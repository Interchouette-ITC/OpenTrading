// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Shared helpers for exchange clients and feeds.

use crate::ExchangeError;

/// Maximum character length for error body previews in API error messages.
pub const BODY_PREVIEW_LEN: usize = 300;

/// Returns a truncated UTF-8 preview of raw response bytes for error messages.
#[must_use]
pub fn body_preview_bytes(bytes: &[u8]) -> String {
    let len = bytes.len().min(BODY_PREVIEW_LEN);
    String::from_utf8_lossy(&bytes[..len]).into_owned()
}

/// Returns a truncated string preview for error messages (char-boundary safe).
#[must_use]
pub fn body_preview_str(s: &str) -> String {
    s.chars().take(BODY_PREVIEW_LEN).collect()
}

/// Parses JSON from response body text; on error returns `ExchangeError::Api` with context and body preview.
pub fn parse_json_api_body<T: serde::de::DeserializeOwned>(
    body_text: &str,
    context: &str,
) -> Result<T, ExchangeError> {
    let preview = body_preview_str(body_text);
    serde_json::from_str(body_text)
        .map_err(|e| ExchangeError::Api(format!("{context} JSON: {e} (body: {preview}...)")))
}
