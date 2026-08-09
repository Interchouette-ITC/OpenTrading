// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Bitstamp Spot API v2 client (public endpoints only).

use crate::{
    Cache, Candle, ExchangeError, MarketDataClient, MarketType, PerpetualMarketInfo, RateLimiter,
    Ticker24h, TickerBySymbol, Trade,
    constants::{
        CACHE_TTL_SYMBOLS, CACHE_TTL_TICKER, CACHE_TTL_UTC_MIDNIGHT_PRICE,
        DEFAULT_RATE_LIMIT_CAPACITY, MS_PER_SEC,
    },
    interval::parse_canonical_interval,
    retry::{RetryConfig, retry_with_backoff},
    util::parse_json_api_body,
};
use reqwest::Client;
use serde::Deserialize;
use std::sync::Arc;

const BITSTAMP_BASE: &str = "https://www.bitstamp.net/api/v2";
const BITSTAMP_RATE_LIMIT: f64 = 3.0;
const BITSTAMP_OHLC_MAX: u16 = 1000;

pub struct BitstampClient {
    client: Client,
    base_url: String,
    rate_limiter: Arc<RateLimiter>,
    ticker_cache: Arc<Cache<String, Vec<Ticker24h>>>,
    symbols_cache: Arc<Cache<(), Vec<String>>>,
    price_at_utc_midnight_cache: Arc<Cache<String, f64>>,
    retry_config: RetryConfig,
}

#[derive(Deserialize)]
struct BitstampTicker {
    last: String,
    high: Option<String>,
    low: Option<String>,
    volume: Option<String>,
    vwap: Option<String>,
    bid: Option<String>,
    ask: Option<String>,
    open: Option<String>,
}

#[derive(Deserialize)]
struct BitstampTickersEntry {
    pair: String,
    last: String,
    high: Option<String>,
    low: Option<String>,
    volume: Option<String>,
    vwap: Option<String>,
    bid: Option<String>,
    ask: Option<String>,
    open: Option<String>,
}

#[derive(Deserialize)]
struct BitstampOhlcRow {
    timestamp: String,
    open: String,
    high: String,
    low: String,
    close: String,
    volume: String,
}

#[derive(Deserialize)]
struct BitstampOhlcData {
    ohlc: Vec<BitstampOhlcRow>,
}

#[derive(Deserialize)]
struct BitstampOhlcResponse {
    data: BitstampOhlcData,
}

#[derive(Deserialize)]
struct BitstampMarket {
    market_symbol: String,
    #[serde(default)]
    trading: Option<String>,
}

/// Canonical `BTCUSDT` to Bitstamp wire `btcusdt`.
#[must_use]
pub fn canonical_to_wire(symbol: &str) -> String {
    symbol.trim().to_lowercase()
}

/// Bitstamp pair label `BTC/USD` to canonical `BTCUSD`.
#[must_use]
pub fn pair_to_canonical(pair: &str) -> String {
    pair.chars()
        .filter(|ch| *ch != '/')
        .collect::<String>()
        .to_uppercase()
}

/// Bitstamp wire `btcusdt` to canonical `BTCUSDT`.
#[must_use]
pub fn wire_to_canonical(wire: &str) -> String {
    if wire.contains('/') {
        return pair_to_canonical(wire);
    }
    wire.trim().to_uppercase()
}

impl BitstampClient {
    #[must_use]
    pub fn new() -> Self {
        Self::with_base(BITSTAMP_BASE.to_string())
    }

    #[must_use]
    pub fn with_base(base_url: String) -> Self {
        Self {
            client: Client::new(),
            base_url,
            rate_limiter: Arc::new(RateLimiter::new(
                DEFAULT_RATE_LIMIT_CAPACITY,
                BITSTAMP_RATE_LIMIT,
            )),
            ticker_cache: Arc::new(Cache::new(CACHE_TTL_TICKER)),
            symbols_cache: Arc::new(Cache::new(CACHE_TTL_SYMBOLS)),
            price_at_utc_midnight_cache: Arc::new(Cache::new(CACHE_TTL_UTC_MIDNIGHT_PRICE)),
            retry_config: RetryConfig::default(),
        }
    }

    fn canonical_to_step(interval: &str) -> Result<u32, ExchangeError> {
        match parse_canonical_interval(interval) {
            "1s" | "1m" => Ok(60),
            "3m" => Ok(180),
            "5m" => Ok(300),
            "15m" => Ok(900),
            "30m" => Ok(1_800),
            "1h" => Ok(3_600),
            "2h" => Ok(7_200),
            "4h" => Ok(14_400),
            "6h" => Ok(21_600),
            "12h" => Ok(43_200),
            "1d" => Ok(86_400),
            "8h" | "1w" | "1M" | "3M" => Err(ExchangeError::Api(format!(
                "Bitstamp interval {interval} requires aggregation or is unsupported"
            ))),
            other => Err(ExchangeError::Api(format!(
                "unsupported Bitstamp interval: {other}"
            ))),
        }
    }

    fn ticker_to_normalized(symbol: &str, t: &BitstampTicker) -> Ticker24h {
        let last_price = t.last.parse::<f64>().unwrap_or(0.0);
        let vol = t
            .volume
            .as_deref()
            .and_then(|v| v.parse().ok())
            .unwrap_or(0.0);
        let rolling_24h_open = t
            .open
            .as_deref()
            .and_then(|v| v.parse::<f64>().ok())
            .filter(|v| *v > 0.0);
        Ticker24h {
            symbol: wire_to_canonical(symbol),
            last_price,
            last_price_display: Some(t.last.clone()),
            volume: vol,
            price_at_utc_midnight: None,
            bid_price: t.bid.as_deref().and_then(|v| v.parse().ok()),
            ask_price: t.ask.as_deref().and_then(|v| v.parse().ok()),
            extended: Some(crate::TickerExtended {
                high_24h: t.high.as_deref().and_then(|v| v.parse().ok()),
                low_24h: t.low.as_deref().and_then(|v| v.parse().ok()),
                weighted_avg_price: t.vwap.as_deref().and_then(|v| v.parse().ok()),
                prev_day_close: None,
                quote_volume: None,
                num_trades: None,
                stats_open_time: None,
                stats_close_time: None,
                first_trade_id: None,
                last_trade_id: None,
                last_trade_qty: None,
                rolling_24h_open,
            }),
        }
    }

    /// # Errors
    /// Returns `ExchangeError` on HTTP failure or invalid JSON.
    pub async fn ticker_24h_all(&self) -> Result<Vec<Ticker24h>, ExchangeError> {
        if let Some(cached) = self.ticker_cache.get(&"all".to_string()).await {
            return Ok(cached);
        }
        self.rate_limiter.acquire().await;
        let url = format!("{}/ticker/", self.base_url);
        let client = self.client.clone();
        let out: Vec<Ticker24h> = retry_with_backoff(&self.retry_config, || {
            let url = url.clone();
            let client = client.clone();
            async move {
                let res = client.get(&url).send().await?;
                if !res.status().is_success() {
                    let status = res.status();
                    let body = res.text().await.unwrap_or_default();
                    return Err(ExchangeError::Api(format!(
                        "Bitstamp tickers {status}: {}",
                        body.lines().next().unwrap_or("")
                    )));
                }
                let body_text = res.text().await?;
                let rows: Vec<BitstampTickersEntry> =
                    parse_json_api_body(&body_text, "Bitstamp tickers")?;
                Ok(rows
                    .into_iter()
                    .map(|t| {
                        let fields = BitstampTicker {
                            last: t.last,
                            high: t.high,
                            low: t.low,
                            volume: t.volume,
                            vwap: t.vwap,
                            bid: t.bid,
                            ask: t.ask,
                            open: t.open,
                        };
                        Self::ticker_to_normalized(&t.pair, &fields)
                    })
                    .collect())
            }
        })
        .await?;
        self.ticker_cache.set("all".to_string(), out.clone()).await;
        Ok(out)
    }

    async fn fetch_single_ticker(&self, symbol: &str) -> Result<Ticker24h, ExchangeError> {
        let wire = canonical_to_wire(symbol);
        self.rate_limiter.acquire().await;
        let url = format!("{}/ticker/{wire}/", self.base_url);
        let client = self.client.clone();
        let t = retry_with_backoff(&self.retry_config, || {
            let url = url.clone();
            let client = client.clone();
            async move {
                let res = client.get(&url).send().await?;
                if !res.status().is_success() {
                    let status = res.status();
                    let body = res.text().await.unwrap_or_default();
                    return Err(ExchangeError::Api(format!(
                        "Bitstamp ticker {status}: {}",
                        body.lines().next().unwrap_or("")
                    )));
                }
                let body_text = res.text().await?;
                let t: BitstampTicker = parse_json_api_body(&body_text, "Bitstamp ticker")?;
                Ok(t)
            }
        })
        .await?;
        let mut normalized = Self::ticker_to_normalized(&wire, &t);
        normalized.price_at_utc_midnight = self.get_price_at_utc_midnight(symbol).await.ok();
        Ok(normalized)
    }

    /// # Errors
    /// Returns `ExchangeError` on HTTP failure or invalid JSON.
    pub async fn usdt_symbols(&self) -> Result<Vec<String>, ExchangeError> {
        if let Some(cached) = self.symbols_cache.get(&()).await {
            return Ok(cached);
        }
        self.rate_limiter.acquire().await;
        let url = format!("{}/markets/", self.base_url);
        let client = self.client.clone();
        let out: Vec<String> = retry_with_backoff(&self.retry_config, || {
            let url = url.clone();
            let client = client.clone();
            async move {
                let res = client.get(&url).send().await?;
                if !res.status().is_success() {
                    let status = res.status();
                    let body = res.text().await.unwrap_or_default();
                    return Err(ExchangeError::Api(format!(
                        "Bitstamp markets {status}: {}",
                        body.lines().next().unwrap_or("")
                    )));
                }
                let body_text = res.text().await?;
                let rows: Vec<BitstampMarket> =
                    parse_json_api_body(&body_text, "Bitstamp markets")?;
                Ok(rows
                    .into_iter()
                    .filter(|row| {
                        row.trading.as_deref().is_none_or(|s| s == "Enabled")
                            && row.market_symbol.ends_with("usdt")
                    })
                    .map(|row| wire_to_canonical(&row.market_symbol))
                    .collect())
            }
        })
        .await?;
        self.symbols_cache.set((), out.clone()).await;
        Ok(out)
    }

    /// # Errors
    /// Returns `ExchangeError` on HTTP failure or invalid JSON.
    pub async fn klines(
        &self,
        symbol: &str,
        interval: &str,
        limit: u16,
    ) -> Result<Vec<Candle>, ExchangeError> {
        self.rate_limiter.acquire().await;
        let wire = canonical_to_wire(symbol);
        let step = Self::canonical_to_step(interval)?;
        let limit = limit.min(BITSTAMP_OHLC_MAX);
        let url = format!("{}/ohlc/{wire}/", self.base_url);
        let client = self.client.clone();
        retry_with_backoff(&self.retry_config, || {
            let url = url.clone();
            let client = client.clone();
            async move {
                let step_s = step.to_string();
                let limit_s = limit.to_string();
                let res = client
                    .get(&url)
                    .query(&[("step", step_s.as_str()), ("limit", limit_s.as_str())])
                    .send()
                    .await?;
                if !res.status().is_success() {
                    let status = res.status();
                    let body = res.text().await.unwrap_or_default();
                    return Err(ExchangeError::Api(format!(
                        "Bitstamp OHLC {status}: {}",
                        body.lines().next().unwrap_or("")
                    )));
                }
                let body_text = res.text().await?;
                let out: BitstampOhlcResponse = parse_json_api_body(&body_text, "Bitstamp OHLC")?;
                let mut candles: Vec<Candle> = out
                    .data
                    .ohlc
                    .into_iter()
                    .filter_map(|row| {
                        let open_time = row.timestamp.parse::<i64>().ok()? * 1_000;
                        Some(Candle {
                            open_time,
                            open: row.open.parse().ok()?,
                            high: row.high.parse().ok()?,
                            low: row.low.parse().ok()?,
                            close: row.close.parse().ok()?,
                            volume: row.volume.parse().ok()?,
                        })
                    })
                    .collect();
                candles.sort_by_key(|c| c.open_time);
                Ok(candles)
            }
        })
        .await
    }

    /// Price at UTC session open from hourly candles.
    ///
    /// # Errors
    /// Returns `ExchangeError` when klines fail or no session open price is found.
    pub async fn get_price_at_utc_midnight(&self, symbol: &str) -> Result<f64, ExchangeError> {
        let session_open_secs = crate::session_open_timestamp_utc_secs();
        let session_open_ms = session_open_secs * (MS_PER_SEC as u64);
        let session_open_ms_i64 = session_open_ms.try_into().unwrap_or(i64::MAX);
        crate::common::utc_midnight::price_at_utc_midnight(
            &self.price_at_utc_midnight_cache,
            symbol,
            session_open_ms_i64,
            || self.klines(symbol, "1h", 48),
            &format!("No candles found for {symbol}"),
            &format!("Could not find session open price for {symbol}"),
        )
        .await
    }
}

impl Default for BitstampClient {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait::async_trait]
impl TickerBySymbol for BitstampClient {
    async fn ticker_for_symbol(&self, symbol: &str) -> Result<Ticker24h, ExchangeError> {
        self.fetch_single_ticker(symbol).await
    }

    async fn fetch_usdt_symbols(&self) -> Result<Vec<String>, ExchangeError> {
        self.usdt_symbols().await
    }

    async fn fetch_ticker_24h_all(&self) -> Result<Vec<Ticker24h>, ExchangeError> {
        self.ticker_24h_all().await
    }

    async fn fetch_klines(
        &self,
        symbol: &str,
        interval: &str,
        limit: u16,
    ) -> Result<Vec<Candle>, ExchangeError> {
        self.klines(symbol, interval, limit).await
    }
}

#[async_trait::async_trait]
impl MarketDataClient for BitstampClient {
    fn default_market_type(&self) -> MarketType {
        MarketType::Spot
    }

    async fn fetch_recent_trades(
        &self,
        _symbol: &str,
        _limit: u16,
    ) -> Result<Vec<Trade>, ExchangeError> {
        Err(ExchangeError::Unsupported(
            "recent trades not supported for this exchange".to_string(),
        ))
    }

    async fn fetch_perpetual_info(
        &self,
        _symbol: &str,
    ) -> Result<Option<PerpetualMarketInfo>, ExchangeError> {
        Ok(None)
    }
}

#[cfg(test)]
mod tests {
    use super::{canonical_to_wire, pair_to_canonical, wire_to_canonical};

    #[test]
    fn btcusdt_wire_round_trip() {
        let wire = canonical_to_wire("BTCUSDT");
        assert_eq!(wire, "btcusdt");
        assert_eq!(wire_to_canonical(&wire), "BTCUSDT");
    }

    #[test]
    fn slash_pair_to_canonical() {
        assert_eq!(pair_to_canonical("BTC/USD"), "BTCUSD");
    }
}
