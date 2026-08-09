// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Session-open (UTC midnight) price from hourly candles with TTL cache.

use std::future::Future;

use crate::{
    Cache, Candle, ExchangeError, find_utc_midnight_price, session_open_timestamp_utc_secs,
};

/// Fetches hourly candles, finds open closest to UTC session start, caches by symbol+session.
///
/// # Errors
///
/// Returns `ExchangeError` when candles are empty or no session-open price is found.
pub async fn price_at_utc_midnight<F, Fut>(
    cache: &Cache<String, f64>,
    symbol: &str,
    midnight_timestamp: i64,
    fetch_hourly: F,
    empty_candles_message: &str,
    missing_price_message: &str,
) -> Result<f64, ExchangeError>
where
    F: FnOnce() -> Fut,
    Fut: Future<Output = Result<Vec<Candle>, ExchangeError>>,
{
    let session_open_secs = session_open_timestamp_utc_secs();
    let cache_key = format!("{symbol}:{session_open_secs}");

    if let Some(cached) = cache.get(&cache_key).await {
        return Ok(cached);
    }

    let hourly_candles = fetch_hourly().await?;
    if hourly_candles.is_empty() {
        return Err(ExchangeError::Api(empty_candles_message.to_string()));
    }

    let price_at_utc_midnight = find_utc_midnight_price(&hourly_candles, midnight_timestamp)
        .ok_or_else(|| ExchangeError::Api(missing_price_message.to_string()))?;

    cache.set(cache_key, price_at_utc_midnight).await;
    Ok(price_at_utc_midnight)
}
