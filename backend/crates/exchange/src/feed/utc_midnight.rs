// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Shared UTC midnight price utilities for WebSocket feeds.

use super::logging;
use super::state::TickerState;
use crate::instrument::InstrumentKey;
use std::time::{SystemTime, UNIX_EPOCH};

/// Parse string to f64 (shared across all WS feeds).
pub fn parse_f64(s: &str) -> f64 {
    s.parse().unwrap_or(0.0)
}

/// Milliseconds since Unix epoch for live order book snapshots.
pub fn now_epoch_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |duration| {
            i64::try_from(duration.as_millis()).unwrap_or(0)
        })
}

/// Fetches spot UTC-midnight prices over REST without blocking the WebSocket read loop.
pub fn spawn_spot_midnight_fetches<F, Fut, E>(
    state: TickerState,
    exchange_id: u64,
    label: &'static str,
    symbols: Vec<String>,
    fetch_one: F,
) where
    F: Fn(String) -> Fut + Send + Sync + 'static,
    Fut: std::future::Future<Output = Result<f64, E>> + Send + 'static,
    E: std::fmt::Display + Send + 'static,
{
    tokio::spawn(async move {
        for symbol in symbols {
            match fetch_one(symbol.clone()).await {
                Ok(price) => {
                    state
                        .set_utc_midnight_price(symbol.clone(), exchange_id, price)
                        .await;
                    logging::utc_midnight_price_stored(label, &symbol, price);
                }
                Err(error) => {
                    logging::utc_midnight_price_failed(label, &symbol, &error);
                }
            }
        }
    });
}

/// Fetches perpetual UTC-midnight prices over REST without blocking the WebSocket read loop.
pub fn spawn_perpetual_midnight_fetches<F, Fut, E>(
    state: TickerState,
    exchange_id: u64,
    label: &'static str,
    symbols: Vec<String>,
    fetch_one: F,
) where
    F: Fn(String) -> Fut + Send + Sync + 'static,
    Fut: std::future::Future<Output = Result<f64, E>> + Send + 'static,
    E: std::fmt::Display + Send + 'static,
{
    tokio::spawn(async move {
        for symbol in symbols {
            let key = InstrumentKey {
                symbol: symbol.trim().to_lowercase(),
                exchange_id,
                market_type: crate::MarketType::Perpetual,
            };
            match fetch_one(symbol.clone()).await {
                Ok(price) => {
                    state.set_utc_midnight_price_for(key, price).await;
                    logging::utc_midnight_price_stored(label, &symbol, price);
                }
                Err(error) => {
                    logging::utc_midnight_price_failed(label, &symbol, &error);
                }
            }
        }
    });
}
