// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Exchange API errors.

use thiserror::Error;

#[derive(Error, Debug)]
pub enum ExchangeError {
    #[error("HTTP request failed: {0}")]
    Request(#[from] reqwest::Error),
    #[error("JSON error: {0}")]
    Json(#[from] serde_json::Error),
    #[error("Exchange API error: {0}")]
    Api(String),
    #[error("Unsupported: {0}")]
    Unsupported(String),
}

impl ExchangeError {
    /// Returns true when repeating the request cannot succeed (client/validation errors).
    #[must_use]
    pub fn is_non_retryable(&self) -> bool {
        match self {
            Self::Api(message) => {
                message.contains("400 Bad Request")
                    || message.contains("404 Not Found")
                    || message.contains("unsupported resolution")
                    || message.contains("\"code\":-32602")
                    || message.contains("Invalid params")
                    || message.contains("Invalid symbol")
                    || message.contains("Unknown asset pair")
                    || message.contains("EQuery")
                    || message.contains("unsupported Deribit interval")
                    || message.contains("requires aggregation")
            }
            Self::Unsupported(_) => true,
            Self::Request(_) | Self::Json(_) => false,
        }
    }
}
