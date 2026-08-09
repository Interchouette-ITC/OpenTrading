// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Rust API HTTP client (`OT_RUST_URL`) for live feed and later pattern invoke.

use reqwest::{Client, Method};
use rmcp::model::{ErrorCode, ErrorData as McpError};
use serde_json::Value as JsonValue;

use crate::error::{http_status_to_mcp, reqwest_to_mcp};

const DEFAULT_RUST_URL: &str = "http://localhost:2000";

/// HTTP client for the `OpenTrading` Rust API.
#[derive(Clone, Debug)]
pub struct RustApiClient {
    base_url: String,
    http: Client,
}

impl RustApiClient {
    /// Builds a client from `OT_RUST_URL` (default `http://localhost:2000`).
    #[must_use]
    pub fn from_env() -> Self {
        let base_url = std::env::var("OT_RUST_URL").unwrap_or_else(|_| DEFAULT_RUST_URL.into());
        Self {
            base_url: trim_trailing_slash(&base_url),
            http: Client::new(),
        }
    }

    /// Rust API base URL without trailing slash.
    #[must_use]
    pub fn base_url(&self) -> &str {
        &self.base_url
    }

    /// GET JSON from a path that starts with `/`.
    ///
    /// # Errors
    /// Returns MCP error on transport failure, non-success status, or JSON parse failure.
    pub async fn get_json(&self, path: &str) -> Result<JsonValue, McpError> {
        self.request_json(Method::GET, path, None).await
    }

    /// GET JSON from a path with query pairs (values are form-urlencoded).
    ///
    /// # Errors
    /// Returns MCP error on transport failure, non-success status, or JSON parse failure.
    pub async fn get_json_query(
        &self,
        path: &str,
        query: &[(&str, String)],
    ) -> Result<JsonValue, McpError> {
        if !path.starts_with('/') {
            return Err(McpError::new(
                ErrorCode(-32602),
                format!("rust API path must start with /, got {path}"),
                None,
            ));
        }
        let mut url = format!("{}{path}", self.base_url);
        if !query.is_empty() {
            url.push('?');
            for (i, (key, value)) in query.iter().enumerate() {
                if i > 0 {
                    url.push('&');
                }
                url.push_str(key);
                url.push('=');
                url.push_str(&form_urlencoded_value(value));
            }
        }
        let response = self
            .http
            .get(&url)
            .send()
            .await
            .map_err(|e| reqwest_to_mcp("rust_api request", &e))?;
        let status = response.status();
        let text = response
            .text()
            .await
            .map_err(|e| reqwest_to_mcp("rust_api read body", &e))?;
        if !status.is_success() {
            return Err(http_status_to_mcp("rust_api", status, &text));
        }
        if text.trim().is_empty() {
            return Ok(JsonValue::Null);
        }
        serde_json::from_str(&text).map_err(|e| {
            McpError::new(ErrorCode(-32603), format!("rust_api JSON parse: {e}"), None)
        })
    }

    /// Sends an HTTP request and parses a JSON body.
    ///
    /// # Errors
    /// Returns MCP error on transport failure, non-success status, or JSON parse failure.
    pub async fn request_json(
        &self,
        method: Method,
        path: &str,
        body: Option<&JsonValue>,
    ) -> Result<JsonValue, McpError> {
        if !path.starts_with('/') {
            return Err(McpError::new(
                ErrorCode(-32602),
                format!("rust API path must start with /, got {path}"),
                None,
            ));
        }
        let url = format!("{}{path}", self.base_url);
        let mut builder = self.http.request(method, &url);
        if let Some(body) = body {
            builder = builder.json(body);
        }
        let response = builder
            .send()
            .await
            .map_err(|e| reqwest_to_mcp("rust_api request", &e))?;
        let status = response.status();
        let text = response
            .text()
            .await
            .map_err(|e| reqwest_to_mcp("rust_api read body", &e))?;
        if !status.is_success() {
            return Err(http_status_to_mcp("rust_api", status, &text));
        }
        if text.trim().is_empty() {
            return Ok(JsonValue::Null);
        }
        serde_json::from_str(&text).map_err(|e| {
            McpError::new(ErrorCode(-32603), format!("rust_api JSON parse: {e}"), None)
        })
    }
}

fn trim_trailing_slash(url: &str) -> String {
    url.trim_end_matches('/').to_string()
}

fn form_urlencoded_value(value: &str) -> String {
    let mut out = String::with_capacity(value.len());
    for b in value.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(b as char);
            }
            b' ' => out.push('+'),
            _ => {
                use std::fmt::Write as _;
                let _ = write!(out, "%{b:02X}");
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_base_url() {
        let c = RustApiClient {
            base_url: trim_trailing_slash(DEFAULT_RUST_URL),
            http: Client::new(),
        };
        assert_eq!(c.base_url(), "http://localhost:2000");
    }
}
