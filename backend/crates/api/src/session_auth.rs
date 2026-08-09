// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

use actix_web::HttpRequest;
use jsonwebtoken::{Algorithm, DecodingKey, Validation, decode};
use serde::Deserialize;

use crate::error::ApiError;

const DEFAULT_SESSION_SECRET: &str = "dev-secret-change-me";

#[derive(Debug, Deserialize)]
struct SessionClaims {
    sub: String,
}

fn session_secret() -> String {
    std::env::var("SESSION_SECRET").unwrap_or_else(|_| DEFAULT_SESSION_SECRET.to_string())
}

/// Verifies a session JWT and returns the user id (`sub`).
pub fn verify_session_token(token: &str) -> Result<String, ApiError> {
    let secret = session_secret();
    let key = DecodingKey::from_secret(secret.as_bytes());
    let mut validation = Validation::new(Algorithm::HS256);
    validation.validate_exp = true;
    let data = decode::<SessionClaims>(token, &key, &validation)
        .map_err(|_| ApiError::Unauthorized("Invalid session token".into()))?;
    if data.claims.sub.is_empty() {
        return Err(ApiError::Unauthorized("Invalid session token".into()));
    }
    Ok(data.claims.sub)
}

/// Reads Bearer token or `token` query param from an HTTP request.
pub fn extract_token_from_request(req: &HttpRequest) -> Option<String> {
    if let Some(auth) = req.headers().get(actix_web::http::header::AUTHORIZATION)
        && let Ok(value) = auth.to_str()
        && let Some(token) = value.strip_prefix("Bearer ")
        && !token.is_empty()
    {
        return Some(token.to_string());
    }

    req.uri().query().and_then(|query| {
        query.split('&').find_map(|pair| {
            pair.strip_prefix("token=")
                .filter(|value| !value.is_empty())
                .map(str::to_string)
        })
    })
}

/// Extracts and verifies session identity from request headers or query.
pub fn user_id_from_request(req: &HttpRequest) -> Result<String, ApiError> {
    let token = extract_token_from_request(req)
        .ok_or_else(|| ApiError::Unauthorized("Session required".into()))?;
    let decoded = urlencoding::decode(&token)
        .map(std::borrow::Cow::into_owned)
        .unwrap_or(token);
    verify_session_token(&decoded)
}
