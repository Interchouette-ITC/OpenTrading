// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! HTX (Huobi) Spot API client (public endpoints only).

use crate::{
    Cache, Candle, ExchangeError, RateLimiter, Ticker24h, TickerBySymbol,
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

const HTX_BASE: &str = "https://api.huobi.pro";
const PATH_TICKERS: &str = "/market/tickers";
const PATH_KLINE: &str = "/market/history/kline";
const PATH_SYMBOLS: &str = "/v1/common/symbols";
const HTX_RATE_LIMIT: f64 = 3.0;
const HTX_KLINES_MAX: u16 = 2000;

pub struct HtxClient {
    client: Client,
    base_url: String,
    rate_limiter: Arc<RateLimiter>,
    ticker_cache: Arc<Cache<String, Vec<Ticker24h>>>,
    symbols_cache: Arc<Cache<(), Vec<String>>>,
    price_at_utc_midnight_cache: Arc<Cache<String, f64>>,
    retry_config: RetryConfig,
}

#[derive(Deserialize)]
struct HtxResponse<T> {
    status: String,
    #[serde(default)]
    err_msg: Option<String>,
    data: T,
}

#[derive(Deserialize)]
struct HtxTicker {
    symbol: String,
    open: f64,
    high: f64,
    low: f64,
    close: f64,
    amount: f64,
    vol: f64,
    count: i64,
    bid: f64,
    ask: f64,
}

#[derive(Deserialize)]
struct HtxSymbol {
    symbol: String,
    state: String,
    #[serde(rename = "quote-currency", alias = "qc")]
    quote_coin: String,
}

#[derive(Deserialize)]
struct HtxKline {
    id: i64,
    open: f64,
    high: f64,
    low: f64,
    close: f64,
    amount: f64,
}

impl HtxClient {
    #[must_use]
    pub fn new() -> Self {
        Self::with_base(HTX_BASE.to_string())
    }

    #[must_use]
    pub fn with_base(base_url: String) -> Self {
        Self {
            client: Client::new(),
            base_url,
            rate_limiter: Arc::new(RateLimiter::new(
                DEFAULT_RATE_LIMIT_CAPACITY,
                HTX_RATE_LIMIT,
            )),
            ticker_cache: Arc::new(Cache::new(CACHE_TTL_TICKER)),
            symbols_cache: Arc::new(Cache::new(CACHE_TTL_SYMBOLS)),
            price_at_utc_midnight_cache: Arc::new(Cache::new(CACHE_TTL_UTC_MIDNIGHT_PRICE)),
            retry_config: RetryConfig::default(),
        }
    }

    fn check_status(status: &str, err_msg: Option<&String>) -> Result<(), ExchangeError> {
        if status == "ok" {
            Ok(())
        } else {
            Err(ExchangeError::Api(
                err_msg
                    .cloned()
                    .unwrap_or_else(|| format!("HTX status: {status}")),
            ))
        }
    }

    fn canonical_to_period(interval: &str) -> Result<&'static str, ExchangeError> {
        match parse_canonical_interval(interval) {
            "1s" | "1m" => Ok("1min"),
            "5m" => Ok("5min"),
            "15m" => Ok("15min"),
            "30m" => Ok("30min"),
            "1h" => Ok("60min"),
            "4h" => Ok("4hour"),
            "1d" => Ok("1day"),
            "1w" => Ok("1week"),
            "1M" => Ok("1mon"),
            "3m" | "2h" | "6h" | "8h" | "12h" | "3M" => Err(ExchangeError::Api(format!(
                "HTX interval {interval} requires aggregation or is unsupported"
            ))),
            other => Err(ExchangeError::Api(format!(
                "unsupported HTX interval: {other}"
            ))),
        }
    }

    fn ticker_to_normalized(t: &HtxTicker) -> Ticker24h {
        let rolling_24h_open = (t.open > 0.0 && t.open.is_finite()).then_some(t.open);
        Ticker24h {
            symbol: t.symbol.to_uppercase(),
            last_price: t.close,
            last_price_display: Some(t.close.to_string()),
            volume: t.amount,
            price_at_utc_midnight: None,
            bid_price: Some(t.bid).filter(|v| v.is_finite() && *v > 0.0),
            ask_price: Some(t.ask).filter(|v| v.is_finite() && *v > 0.0),
            extended: Some(crate::TickerExtended {
                high_24h: Some(t.high),
                low_24h: Some(t.low),
                weighted_avg_price: None,
                prev_day_close: None,
                quote_volume: Some(t.vol),
                num_trades: Some(t.count.cast_unsigned()),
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
        let url = format!("{}{PATH_TICKERS}", self.base_url);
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
                        "HTX tickers {status}: {}",
                        body.lines().next().unwrap_or("")
                    )));
                }
                let body_text = res.text().await?;
                let out: HtxResponse<Vec<HtxTicker>> =
                    parse_json_api_body(&body_text, "HTX tickers")?;
                Self::check_status(&out.status, out.err_msg.as_ref())?;
                Ok(out
                    .data
                    .into_iter()
                    .map(|t| Self::ticker_to_normalized(&t))
                    .collect())
            }
        })
        .await?;
        self.ticker_cache.set("all".to_string(), out.clone()).await;
        Ok(out)
    }

    async fn fetch_single_ticker(&self, symbol: &str) -> Result<Ticker24h, ExchangeError> {
        let sym = symbol.to_lowercase();
        let all = self.ticker_24h_all().await?;
        let mut normalized = all
            .into_iter()
            .find(|t| t.symbol.eq_ignore_ascii_case(&sym))
            .ok_or_else(|| ExchangeError::Api(format!("HTX ticker not found: {symbol}")))?;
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
        let url = format!("{}{PATH_SYMBOLS}", self.base_url);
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
                        "HTX symbols {status}: {}",
                        body.lines().next().unwrap_or("")
                    )));
                }
                let body_text = res.text().await?;
                let out: HtxResponse<Vec<HtxSymbol>> =
                    parse_json_api_body(&body_text, "HTX symbols")?;
                Self::check_status(&out.status, out.err_msg.as_ref())?;
                Ok(out
                    .data
                    .into_iter()
                    .filter(|row| {
                        row.state == "online" && row.quote_coin.eq_ignore_ascii_case("usdt")
                    })
                    .map(|row| row.symbol.to_uppercase())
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
        let sym = symbol.to_lowercase();
        let period = Self::canonical_to_period(interval)?;
        let limit = limit.min(HTX_KLINES_MAX);
        let url = format!("{}{PATH_KLINE}", self.base_url);
        let client = self.client.clone();
        retry_with_backoff(&self.retry_config, || {
            let url = url.clone();
            let client = client.clone();
            let sym = sym.clone();
            async move {
                let size_s = limit.to_string();
                let res = client
                    .get(&url)
                    .query(&[
                        ("symbol", sym.as_str()),
                        ("period", period),
                        ("size", size_s.as_str()),
                    ])
                    .send()
                    .await?;
                if !res.status().is_success() {
                    let status = res.status();
                    let body = res.text().await.unwrap_or_default();
                    return Err(ExchangeError::Api(format!(
                        "HTX kline {status}: {}",
                        body.lines().next().unwrap_or("")
                    )));
                }
                let body_text = res.text().await?;
                let out: HtxResponse<Vec<HtxKline>> = parse_json_api_body(&body_text, "HTX kline")?;
                Self::check_status(&out.status, out.err_msg.as_ref())?;
                let mut candles: Vec<Candle> = out
                    .data
                    .into_iter()
                    .map(|row| Candle {
                        open_time: row.id * 1_000,
                        open: row.open,
                        high: row.high,
                        low: row.low,
                        close: row.close,
                        volume: row.amount,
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

impl Default for HtxClient {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait::async_trait]
impl TickerBySymbol for HtxClient {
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
