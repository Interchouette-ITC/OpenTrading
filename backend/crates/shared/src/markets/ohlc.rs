// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

use open_trading_exchange::{
    ALL_CANONICAL_OHLC_INTERVALS, Candle, ExchangeError, MarketDataClient, OhlcFetchStrategy,
    descriptor_for_id,
};
use thiserror::Error;

/// Errors for shared market helpers.
#[derive(Debug, Error)]
pub enum MarketError {
    #[error("Bad request: {0}")]
    BadRequest(String),
    #[error(transparent)]
    Exchange(#[from] ExchangeError),
}

/// All supported OHLC intervals for shared market helpers (used by API, MCP, and logging).
pub const ALL_OHLC_INTERVALS: &[&str] = ALL_CANONICAL_OHLC_INTERVALS;

/// Returns OHLC intervals that `get_ohlc` can serve for the given exchange.
#[must_use]
pub fn supported_ohlc_intervals(exchange_id: u64) -> Vec<&'static str> {
    let Some(desc) = descriptor_for_id(exchange_id) else {
        return Vec::new();
    };
    let unsupported = desc.ohlc_policy.unsupported_intervals();
    ALL_OHLC_INTERVALS
        .iter()
        .copied()
        .filter(|i| !unsupported.contains(i))
        .collect()
}

fn is_supported_ohlc_interval(interval: &str) -> bool {
    ALL_OHLC_INTERVALS.contains(&interval)
}

/// Reduces a slice of candles to one OHLCV bar (open=first, high=max, low=min, close=last, volume=sum).
fn chunk_to_candle(chunk: &[Candle]) -> Candle {
    let first = &chunk[0];
    let last = chunk.last().expect("chunk non-empty");
    let high = chunk
        .iter()
        .map(|c| c.high)
        .fold(f64::NEG_INFINITY, f64::max);
    let low = chunk.iter().map(|c| c.low).fold(f64::INFINITY, f64::min);
    let volume: f64 = chunk.iter().map(|c| c.volume).sum();
    Candle {
        open_time: first.open_time,
        open: first.open,
        high,
        low,
        close: last.close,
        volume,
    }
}

/// Aggregates OHLCV candles into larger bars.
///
/// Each `group_size` consecutive candles become one (open=first, high=max, low=min, close=last, volume=sum).
#[must_use]
pub fn aggregate_ohlc(candles: Vec<Candle>, group_size: usize) -> Vec<Candle> {
    if group_size <= 1 || candles.is_empty() {
        return candles;
    }
    let n = candles.len();
    let full_chunks = n / group_size;
    let remainder = n % group_size;
    let mut out: Vec<Candle> = candles
        .chunks(group_size)
        .filter(|chunk| chunk.len() == group_size)
        .map(chunk_to_candle)
        .collect();
    if remainder > 0 {
        let start = full_chunks * group_size;
        out.push(chunk_to_candle(&candles[start..]));
    }
    out
}

const OHLC_AGGREGATE_FETCH_LIMIT: usize = 1500;

async fn fetch_ohlc_aggregated(
    client: &dyn MarketDataClient,
    symbol: &str,
    limit: u16,
    base_interval: &str,
    group_size: usize,
) -> Result<Vec<Candle>, MarketError> {
    let fetch_limit = (limit as usize)
        .saturating_mul(group_size)
        .min(OHLC_AGGREGATE_FETCH_LIMIT);
    let fetch_limit_u16 = u16::try_from(fetch_limit.min(usize::from(u16::MAX))).unwrap_or(u16::MAX);
    let mut raw = client
        .fetch_klines(symbol, base_interval, fetch_limit_u16)
        .await
        .map_err(MarketError::Exchange)?;
    raw.sort_by_key(|c| c.open_time);
    Ok(aggregate_ohlc(raw, group_size))
}

async fn fetch_ohlc_for_interval(
    client: &dyn MarketDataClient,
    symbol: &str,
    interval: &str,
    limit: u16,
    exchange_id: u64,
) -> Result<Vec<Candle>, MarketError> {
    let desc = descriptor_for_id(exchange_id)
        .ok_or_else(|| MarketError::BadRequest(format!("unknown exchange_id: {exchange_id}")))?;
    match desc.ohlc_policy.fetch_strategy(interval) {
        OhlcFetchStrategy::Direct => client
            .fetch_klines(symbol, interval, limit)
            .await
            .map_err(MarketError::Exchange),
        OhlcFetchStrategy::Aggregate {
            base_interval,
            group_size,
        } => fetch_ohlc_aggregated(client, symbol, limit, base_interval, group_size).await,
    }
}

/// Gets OHLC candles for a symbol/interval/exchange, including 3M aggregation and trimming to the last `limit` bars.
///
/// # Errors
///
/// Returns `MarketError` when the input is invalid or the exchange call fails.
pub async fn get_ohlc(
    client: &dyn MarketDataClient,
    symbol: &str,
    interval: &str,
    limit: u16,
    exchange_id: u64,
) -> Result<Vec<Candle>, MarketError> {
    let symbol = symbol.trim();
    let interval = interval.trim();
    if symbol.is_empty() || interval.is_empty() {
        return Err(MarketError::BadRequest(
            "get_ohlc: symbol and interval must be non-empty".to_string(),
        ));
    }
    if !is_supported_ohlc_interval(interval) {
        return Err(MarketError::BadRequest(format!(
            "unsupported interval: {interval}"
        )));
    }
    let desc = descriptor_for_id(exchange_id)
        .ok_or_else(|| MarketError::BadRequest(format!("unknown exchange_id: {exchange_id}")))?;
    if desc.ohlc_policy.unsupported_intervals().contains(&interval) {
        return Err(MarketError::BadRequest(format!(
            "interval {interval} is not supported on {}",
            desc.label
        )));
    }
    let mut candles = fetch_ohlc_for_interval(client, symbol, interval, limit, exchange_id).await?;
    candles.sort_by_key(|c| c.open_time);
    if candles.len() > usize::from(limit) {
        let start = candles.len() - usize::from(limit);
        candles = candles.split_off(start);
    }
    Ok(candles)
}

/// OHLC as JSON array for API/MCP (`get_ohlc` + `candles_to_json_array`). Same behaviour for both.
///
/// # Errors
///
/// Returns `MarketError` when the input is invalid or the exchange call fails.
pub async fn market_ohlc_json(
    client: &dyn MarketDataClient,
    symbol: &str,
    interval: &str,
    limit: u16,
    exchange_id: u64,
) -> Result<Vec<serde_json::Value>, MarketError> {
    let candles = get_ohlc(client, symbol, interval, limit, exchange_id).await?;
    Ok(candles_to_json_array(candles))
}

/// Full OHLC flow: params + client + fetch. Single place for API and MCP; no duplicated logic.
///
/// # Errors
///
/// Returns `MarketError` when `exchange_id` is unknown or the exchange call fails.
pub async fn market_ohlc_response(
    exchange_id: u64,
    symbol: &str,
    interval: Option<&str>,
    limit: Option<u16>,
    market_type: Option<&str>,
) -> Result<Vec<serde_json::Value>, MarketError> {
    let _market_type = super::resolve_market_type(exchange_id, market_type)?;
    let (interval_str, limit_val) = super::ohlc_params(interval, limit);
    let client = super::exchange_client(exchange_id)?;
    market_ohlc_json(
        client.as_ref(),
        symbol.trim(),
        &interval_str,
        limit_val,
        exchange_id,
    )
    .await
}

/// Converts candles to a JSON array of objects (`open_time`, `open`, `high`, `low`, `close`, `volume`) for API/MCP responses.
#[must_use]
pub fn candles_to_json_array(candles: Vec<Candle>) -> Vec<serde_json::Value> {
    candles
        .into_iter()
        .map(|c| {
            serde_json::json!({
                "open_time": c.open_time,
                "open": c.open,
                "high": c.high,
                "low": c.low,
                "close": c.close,
                "volume": c.volume
            })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::{ALL_OHLC_INTERVALS, aggregate_ohlc, supported_ohlc_intervals};
    use open_trading_exchange::Candle;

    fn candle(open_time: i64, open: f64, high: f64, low: f64, close: f64, volume: f64) -> Candle {
        Candle {
            open_time,
            open,
            high,
            low,
            close,
            volume,
        }
    }

    #[test]
    fn aggregate_ohlc_weekly_from_daily() {
        let daily: Vec<Candle> = (0..14)
            .map(|i| {
                let f = f64::from(i32::try_from(i).unwrap_or(i32::MAX));
                candle(i, f, f + 1.0, f - 1.0, f, 1.0)
            })
            .collect();
        let weekly = aggregate_ohlc(daily, 7);
        assert_eq!(weekly.len(), 2);
        assert_eq!(weekly[0].open_time, 0);
        assert!((weekly[0].open - 0.0).abs() < f64::EPSILON);
        assert!((weekly[0].close - 6.0).abs() < f64::EPSILON);
        assert!((weekly[0].high - 7.0).abs() < f64::EPSILON);
        assert!((weekly[0].low - (-1.0)).abs() < f64::EPSILON);
        assert!((weekly[0].volume - 7.0).abs() < f64::EPSILON);
    }

    #[test]
    fn aggregate_ohlc_monthly_from_daily() {
        let daily: Vec<Candle> = (0..60)
            .map(|i| candle(i, 1.0, 2.0, 0.5, 1.5, 10.0))
            .collect();
        let monthly = aggregate_ohlc(daily, 30);
        assert_eq!(monthly.len(), 2);
        assert!((monthly[0].volume - 300.0).abs() < f64::EPSILON);
    }

    #[test]
    fn supported_ohlc_intervals_per_exchange() {
        assert_eq!(supported_ohlc_intervals(1).len(), ALL_OHLC_INTERVALS.len());
        assert_eq!(supported_ohlc_intervals(2).len(), ALL_OHLC_INTERVALS.len());
        let coinbase = supported_ohlc_intervals(3);
        assert!(!coinbase.contains(&"8h"));
        assert!(!coinbase.contains(&"12h"));
        assert!(coinbase.contains(&"1M"));
        assert!(coinbase.contains(&"1w"));
    }

    /// Documents expected toolbar/precompute intervals per exchange.
    ///
    /// `excluded` = not offered (toolbar disabled). Aggregated intervals remain supported.
    #[test]
    fn supported_ohlc_intervals_match_exchange_capabilities() {
        use std::collections::HashMap;
        let excluded: HashMap<u64, &[&str]> = HashMap::from([
            (3, &["8h", "12h"][..]),                   // Coinbase
            (5, &["8h"][..]),                          // Bybit
            (6, &["3m", "2h", "6h", "8h", "12h"][..]), // Kraken
            (8, &["8h"][..]),                          // Bitstamp
            (9, &["3m", "2h", "6h", "8h", "12h"][..]), // HTX
            (10, &["6h"][..]),                         // Hyperliquid
            (11, &["8h"][..]),                         // Deribit (4h via 1h aggregation)
        ]);
        for exchange_id in 1..=11 {
            let supported = supported_ohlc_intervals(exchange_id);
            let skip = excluded.get(&exchange_id).copied().unwrap_or(&[]);
            for interval in ALL_OHLC_INTERVALS {
                let should_support = !skip.contains(interval);
                assert_eq!(
                    supported.contains(interval),
                    should_support,
                    "exchange_id {exchange_id} interval {interval}"
                );
            }
        }
    }
}
