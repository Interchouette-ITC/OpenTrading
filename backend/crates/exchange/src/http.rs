// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Shared HTTP GET with rate limiting and retry. Used by exchange REST clients.

use crate::ExchangeError;
use crate::rate_limit::RateLimiter;
use crate::retry::{RetryConfig, retry_with_backoff};
use reqwest::Client;

/// Performs a GET with rate limit and retry. Returns the response on success; on non-2xx status returns Api error with first line of body.
pub async fn get_with_retry(
    client: &Client,
    url: &str,
    rate_limiter: &RateLimiter,
    retry_config: &RetryConfig,
    error_prefix: &str,
) -> Result<reqwest::Response, ExchangeError> {
    rate_limiter.acquire().await;
    let url = url.to_string();
    let client = client.clone();
    retry_with_backoff(retry_config, || {
        let url = url.clone();
        let client = client.clone();
        async move {
            let res = client.get(&url).send().await?;
            if !res.status().is_success() {
                let status = res.status();
                let body = res.text().await.unwrap_or_default();
                return Err(ExchangeError::Api(format!(
                    "{} {}: {}",
                    error_prefix,
                    status,
                    body.lines().next().unwrap_or("")
                )));
            }
            Ok(res)
        }
    })
    .await
}
