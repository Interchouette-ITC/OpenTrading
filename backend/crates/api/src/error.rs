// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! API server errors.

use actix_web::{HttpResponse, ResponseError, http::StatusCode};
use thiserror::Error;
use validator::ValidationErrors;

/// Maps `ValidationErrors` to `ApiError::BadRequest` with a formatted message.
#[must_use]
pub fn validation_error_message(err: &ValidationErrors) -> String {
    err.to_string()
}

#[derive(Error, Debug)]
pub enum ApiError {
    #[error("Exchange error: {0}")]
    Exchange(#[from] open_trading_exchange::ExchangeError),
    #[error("LLM error: {0}")]
    Llm(#[from] open_trading_llm::LlmError),
    #[error("Database error: {0}")]
    Database(#[from] sea_orm::DbErr),
    #[error("Not found: {0}")]
    NotFound(String),
    #[error("Bad request: {0}")]
    BadRequest(String),
    #[error("Unauthorized: {0}")]
    Unauthorized(String),
    #[error("Service unavailable: {0}")]
    ServiceUnavailable(String),
    #[error("Bad gateway: {0}")]
    BadGateway(String),
}

impl ResponseError for ApiError {
    fn error_response(&self) -> HttpResponse {
        let (status, error_message) = match self {
            Self::Exchange(e) => {
                let msg = e.to_string();
                if msg.contains("Unsupported") || msg.contains("400100") {
                    tracing::warn!("Pair not available on exchange: {msg}");
                    (
                        StatusCode::NOT_FOUND,
                        "Pair not available on this exchange".to_string(),
                    )
                } else {
                    tracing::error!("Exchange error: {e:?}");
                    (StatusCode::BAD_GATEWAY, format!("Exchange error: {e}"))
                }
            }
            Self::Llm(e) => {
                tracing::error!("LLM error: {e}");
                (StatusCode::INTERNAL_SERVER_ERROR, format!("LLM error: {e}"))
            }
            Self::Database(e) => {
                tracing::error!("Database error: {e}");
                (
                    StatusCode::SERVICE_UNAVAILABLE,
                    "Database unavailable".to_string(),
                )
            }
            Self::NotFound(msg) => {
                tracing::warn!("Not found: {msg}");
                (StatusCode::NOT_FOUND, msg.clone())
            }
            Self::BadRequest(msg) => {
                tracing::warn!("Bad request: {msg}");
                (StatusCode::BAD_REQUEST, msg.clone())
            }
            Self::Unauthorized(msg) => {
                tracing::warn!("Unauthorized: {msg}");
                (StatusCode::UNAUTHORIZED, msg.clone())
            }
            Self::ServiceUnavailable(msg) => {
                tracing::warn!("Service unavailable: {msg}");
                (StatusCode::SERVICE_UNAVAILABLE, msg.clone())
            }
            Self::BadGateway(msg) => {
                tracing::warn!("Bad gateway: {msg}");
                (StatusCode::BAD_GATEWAY, msg.clone())
            }
        };

        let body = serde_json::json!({
            "error": error_message,
            "status": status.as_u16()
        });

        HttpResponse::build(status).json(body)
    }
}
