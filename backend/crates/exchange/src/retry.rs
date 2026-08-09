// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Retry logic with exponential backoff.

use crate::ExchangeError;
use std::time::Duration;
use tracing::warn;

/// Default initial delay before first retry (milliseconds).
const RETRY_INITIAL_DELAY_MS: u64 = 100;
/// Default maximum delay between retries (seconds).
const RETRY_MAX_DELAY_SECS: u64 = 5;

/// Retry configuration.
pub struct RetryConfig {
    max_attempts: u32,
    initial_delay: Duration,
    max_delay: Duration,
    backoff_multiplier: f64,
}

impl Default for RetryConfig {
    fn default() -> Self {
        Self {
            max_attempts: 3,
            initial_delay: Duration::from_millis(RETRY_INITIAL_DELAY_MS),
            max_delay: Duration::from_secs(RETRY_MAX_DELAY_SECS),
            backoff_multiplier: 2.0,
        }
    }
}

impl RetryConfig {
    /// Create a new retry configuration.
    #[must_use]
    pub const fn new(max_attempts: u32, initial_delay: Duration, max_delay: Duration) -> Self {
        Self {
            max_attempts,
            initial_delay,
            max_delay,
            backoff_multiplier: 2.0,
        }
    }

    /// One attempt only (feed bootstrap REST; no retry log spam).
    #[must_use]
    pub const fn single_attempt() -> Self {
        Self::new(1, Duration::ZERO, Duration::ZERO)
    }
}

/// Execute a function with retry logic and exponential backoff.
///
/// # Errors
/// Returns the last `ExchangeError` when all attempts fail.
pub async fn retry_with_backoff<F, Fut, T>(
    config: &RetryConfig,
    mut f: F,
) -> Result<T, ExchangeError>
where
    F: FnMut() -> Fut,
    Fut: std::future::Future<Output = Result<T, ExchangeError>>,
{
    let mut delay = config.initial_delay;
    let mut last_error = None;

    for attempt in 1..=config.max_attempts {
        match f().await {
            Ok(result) => return Ok(result),
            Err(e) => {
                if e.is_non_retryable() {
                    return Err(e);
                }
                last_error = Some(e);

                if attempt < config.max_attempts {
                    if let Some(err) = last_error.as_ref() {
                        warn!(
                            error = %err,
                            "Request failed (attempt {attempt}/{}, retrying in {delay:?})",
                            config.max_attempts
                        );
                    }
                    tokio::time::sleep(delay).await;

                    let next_secs = (delay.as_secs_f64() * config.backoff_multiplier)
                        .min(config.max_delay.as_secs_f64());
                    delay = Duration::from_secs_f64(next_secs).min(config.max_delay);
                }
            }
        }
    }

    Err(last_error.unwrap_or_else(|| ExchangeError::Api("Max retry attempts reached".to_string())))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_retry_success_on_first_attempt() {
        let config = RetryConfig::default();
        let result = retry_with_backoff(&config, || async { Ok(42) }).await;
        assert!(result.is_ok());
        assert_eq!(result.unwrap(), 42);
    }

    #[tokio::test]
    async fn test_retry_success_on_second_attempt() {
        let config = RetryConfig::default();
        let mut attempts = 0;
        let result = retry_with_backoff(&config, || {
            attempts += 1;
            async move {
                if attempts == 1 {
                    Err(ExchangeError::Api("First attempt failed".to_string()))
                } else {
                    Ok(42)
                }
            }
        })
        .await;
        assert!(result.is_ok());
        assert_eq!(result.unwrap(), 42);
        assert_eq!(attempts, 2);
    }

    const TEST_RETRY_INITIAL_MS: u64 = 10;
    const TEST_RETRY_MAX_SECS: u64 = 1;

    #[tokio::test]
    async fn test_retry_fails_after_max_attempts() {
        let config = RetryConfig::new(
            3,
            Duration::from_millis(TEST_RETRY_INITIAL_MS),
            Duration::from_secs(TEST_RETRY_MAX_SECS),
        );
        let result: Result<i32, ExchangeError> = retry_with_backoff(&config, || async {
            Err(ExchangeError::Api("Always fails".to_string()))
        })
        .await;
        assert!(result.is_err());
    }

    #[tokio::test]
    async fn test_retry_does_not_repeat_client_errors() {
        let config = RetryConfig::default();
        let mut attempts = 0;
        let result: Result<i32, ExchangeError> = retry_with_backoff(&config, || {
            attempts += 1;
            async move {
                Err(ExchangeError::Api(
                    "Deribit 400 Bad Request: unsupported resolution".to_string(),
                ))
            }
        })
        .await;
        assert!(result.is_err());
        assert_eq!(attempts, 1);
    }
}
