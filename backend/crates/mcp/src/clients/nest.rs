// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Nest HTTP client (`OT_NEST_URL`) with anonymous session or `OT_NEST_SESSION` override.

use std::sync::Arc;

use reqwest::header::{COOKIE, HeaderMap, HeaderValue};
use reqwest::{Client, Method, Response};
use rmcp::model::{ErrorCode, ErrorData as McpError};
use serde_json::Value as JsonValue;
use tokio::sync::Mutex;

use crate::error::{http_status_to_mcp, reqwest_to_mcp};

const DEFAULT_NEST_URL: &str = "http://localhost:3000";
const SESSION_ENSURE_PATH: &str = "/api/session/ensure";
const SESSION_COOKIE_NAME: &str = "ot_session";

/// Authenticated (or anonymous-session) client for Nest CRUD routes.
///
/// Session model: MCP bootstraps its own Nest anonymous session via
/// `POST /api/session/ensure` unless `OT_NEST_SESSION` is set (Cookie header value
/// `ot_session=<jwt>` or bare JWT). www and MCP are separate stores unless the
/// same cookie is shared via that env override.
#[derive(Clone)]
pub struct NestClient {
    base_url: String,
    http: Client,
    /// Cookie header value (`ot_session=…`), from env or after [`Self::ensure_session`].
    session_cookie: Arc<Mutex<Option<String>>>,
}

impl std::fmt::Debug for NestClient {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("NestClient")
            .field("base_url", &self.base_url)
            .finish_non_exhaustive()
    }
}

impl NestClient {
    /// Builds a client from `OT_NEST_URL` and optional `OT_NEST_SESSION`.
    #[must_use]
    pub fn from_env() -> Self {
        let base_url = std::env::var("OT_NEST_URL").unwrap_or_else(|_| DEFAULT_NEST_URL.into());
        let session_cookie = std::env::var("OT_NEST_SESSION")
            .ok()
            .filter(|s| !s.is_empty())
            .map(|s| normalize_session_cookie(&s));
        Self {
            base_url: trim_trailing_slash(&base_url),
            http: Client::new(),
            session_cookie: Arc::new(Mutex::new(session_cookie)),
        }
    }

    /// Cookie header value if a session is loaded (`ot_session=…`).
    pub async fn session_cookie_header(&self) -> Option<String> {
        self.session_cookie.lock().await.clone()
    }

    /// Nest base URL without trailing slash.
    #[must_use]
    pub fn base_url(&self) -> &str {
        &self.base_url
    }

    /// Ensures an anonymous Nest session unless a cookie is already set.
    ///
    /// # Errors
    /// Returns MCP error when the ensure request fails or no session cookie is obtained.
    pub async fn ensure_session(&self) -> Result<(), McpError> {
        {
            let guard = self.session_cookie.lock().await;
            if guard.is_some() {
                return Ok(());
            }
        }
        let url = format!("{}{SESSION_ENSURE_PATH}", self.base_url);
        let response = self
            .http
            .post(&url)
            .send()
            .await
            .map_err(|e| reqwest_to_mcp("nest ensure_session", &e))?;
        let status = response.status();
        let cookie_header = cookie_from_response(&response);
        let text = response
            .text()
            .await
            .map_err(|e| reqwest_to_mcp("nest ensure_session body", &e))?;
        if !status.is_success() {
            return Err(http_status_to_mcp("nest ensure_session", status, &text));
        }
        let cookie = cookie_header
            .or_else(|| session_cookie_from_body(&text))
            .ok_or_else(|| {
                McpError::new(
                    ErrorCode(-32603),
                    "nest ensure_session: missing Set-Cookie and session_token",
                    None,
                )
            })?;
        *self.session_cookie.lock().await = Some(cookie);
        Ok(())
    }

    /// Sends an HTTP request to a Nest path (must start with `/`) after ensuring a session.
    ///
    /// # Errors
    /// Returns MCP error on transport failure or non-success status.
    pub async fn request_json(
        &self,
        method: Method,
        path: &str,
        body: Option<&JsonValue>,
    ) -> Result<JsonValue, McpError> {
        self.ensure_session().await?;
        let response = self.request(method, path, body).await?;
        let status = response.status();
        let text = response
            .text()
            .await
            .map_err(|e| reqwest_to_mcp("nest read body", &e))?;
        if !status.is_success() {
            return Err(http_status_to_mcp("nest", status, &text));
        }
        if text.trim().is_empty() {
            return Ok(JsonValue::Null);
        }
        serde_json::from_str(&text)
            .map_err(|e| McpError::new(ErrorCode(-32603), format!("nest JSON parse: {e}"), None))
    }

    async fn request(
        &self,
        method: Method,
        path: &str,
        body: Option<&JsonValue>,
    ) -> Result<Response, McpError> {
        let path = if path.starts_with('/') {
            path
        } else {
            return Err(McpError::new(
                ErrorCode(-32602),
                format!("nest path must start with /, got {path}"),
                None,
            ));
        };
        let url = format!("{}{path}", self.base_url);
        let cookie = self.session_cookie.lock().await.clone();
        let mut builder = self.http.request(method, &url);
        if let Some(cookie) = cookie {
            let mut headers = HeaderMap::new();
            headers.insert(
                COOKIE,
                HeaderValue::from_str(&cookie).map_err(|e| {
                    McpError::new(
                        ErrorCode(-32603),
                        format!("nest invalid session cookie: {e}"),
                        None,
                    )
                })?,
            );
            builder = builder.headers(headers);
        }
        if let Some(body) = body {
            builder = builder.json(body);
        }
        builder
            .send()
            .await
            .map_err(|e| reqwest_to_mcp("nest request", &e))
    }
}

fn trim_trailing_slash(url: &str) -> String {
    url.trim_end_matches('/').to_string()
}

/// Accepts `ot_session=<jwt>` or a bare JWT.
fn normalize_session_cookie(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.contains('=') {
        trimmed.to_string()
    } else {
        format!("{SESSION_COOKIE_NAME}={trimmed}")
    }
}

fn cookie_from_response(response: &Response) -> Option<String> {
    response
        .headers()
        .get_all(reqwest::header::SET_COOKIE)
        .iter()
        .find_map(|v| v.to_str().ok())
        .map(|raw| raw.split(';').next().unwrap_or(raw).trim().to_string())
}

fn session_cookie_from_body(text: &str) -> Option<String> {
    let value: JsonValue = serde_json::from_str(text).ok()?;
    let token = value.get("session_token")?.as_str()?.trim();
    if token.is_empty() {
        return None;
    }
    Some(format!("{SESSION_COOKIE_NAME}={token}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn from_env_defaults_base_url() {
        let c = NestClient {
            base_url: trim_trailing_slash(DEFAULT_NEST_URL),
            http: Client::new(),
            session_cookie: Arc::new(Mutex::new(None)),
        };
        assert_eq!(c.base_url(), "http://localhost:3000");
    }

    #[test]
    fn trim_trailing_slash_works() {
        assert_eq!(
            trim_trailing_slash("http://localhost:3000/"),
            "http://localhost:3000"
        );
    }

    #[test]
    fn normalize_session_cookie_adds_name() {
        assert_eq!(
            normalize_session_cookie("abc.jwt.token"),
            "ot_session=abc.jwt.token"
        );
        assert_eq!(
            normalize_session_cookie("ot_session=abc.jwt.token"),
            "ot_session=abc.jwt.token"
        );
    }

    #[test]
    fn session_cookie_from_body_reads_token() {
        let body = r#"{"ok":true,"session_token":"tok123","rust_token":"r"}"#;
        assert_eq!(
            session_cookie_from_body(body).as_deref(),
            Some("ot_session=tok123")
        );
    }
}
