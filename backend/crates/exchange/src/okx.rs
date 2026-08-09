// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! OKX Spot API client (public endpoints only).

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

const OKX_BASE: &str = "https://www.okx.com";
const PATH_TICKER: &str = "/api/v5/market/ticker";
const PATH_TICKERS: &str = "/api/v5/market/tickers";
const PATH_CANDLES: &str = "/api/v5/market/candles";
const PATH_INSTRUMENTS: &str = "/api/v5/public/instruments";
const INST_TYPE_SPOT: &str = "SPOT";
const STATE_LIVE: &str = "live";
const OKX_RATE_LIMIT: f64 = 5.0;
const OKX_KLINES_MAX: u16 = 300;

pub struct OkxClient {
    client: Client,
    base_url: String,
    rate_limiter: Arc<RateLimiter>,
    ticker_cache: Arc<Cache<String, Vec<Ticker24h>>>,
    symbols_cache: Arc<Cache<(), Vec<String>>>,
    price_at_utc_midnight_cache: Arc<Cache<String, f64>>,
    retry_config: RetryConfig,
}

#[derive(Deserialize)]
struct OkxResponse<T> {
    #[serde(rename = "code")]
    _code: String,
    #[serde(rename = "msg")]
    _msg: String,
    data: Vec<T>,
}

#[derive(Deserialize)]
struct OkxTicker {
    #[serde(rename = "instId")]
    inst_id: String,
    last: String,
    #[serde(rename = "vol24h")]
    vol_24h: String,
    #[serde(rename = "volCcy24h")]
    vol_ccy_24h: Option<String>,
    #[serde(rename = "open24h")]
    open_24h: Option<String>,
    #[serde(rename = "high24h")]
    high_24h: Option<String>,
    #[serde(rename = "low24h")]
    low_24h: Option<String>,
}

#[derive(Deserialize)]
struct OkxInstrument {
    #[serde(rename = "instId")]
    inst_id: String,
    state: Option<String>,
}

impl OkxClient {
    #[must_use]
    pub fn new() -> Self {
        Self::with_base(OKX_BASE.to_string())
    }

    #[must_use]
    pub fn with_base(base_url: String) -> Self {
        Self {
            client: Client::new(),
            base_url,
            rate_limiter: Arc::new(RateLimiter::new(
                DEFAULT_RATE_LIMIT_CAPACITY,
                OKX_RATE_LIMIT,
            )),
            ticker_cache: Arc::new(Cache::new(CACHE_TTL_TICKER)),
            symbols_cache: Arc::new(Cache::new(CACHE_TTL_SYMBOLS)),
            price_at_utc_midnight_cache: Arc::new(Cache::new(CACHE_TTL_UTC_MIDNIGHT_PRICE)),
            retry_config: RetryConfig::default(),
        }
    }

    fn canonical_to_okx_bar(interval: &str) -> Result<&'static str, ExchangeError> {
        match parse_canonical_interval(interval) {
            "1s" | "1m" => Ok("1m"),
            "3m" => Ok("3m"),
            "5m" => Ok("5m"),
            "15m" => Ok("15m"),
            "30m" => Ok("30m"),
            "1h" => Ok("1H"),
            "2h" => Ok("2H"),
            "4h" => Ok("4H"),
            "6h" => Ok("6H"),
            "8h" => Ok("8H"),
            "12h" => Ok("12H"),
            "1d" => Ok("1D"),
            "1w" => Ok("1W"),
            "1M" => Ok("1M"),
            "3M" => Ok("3M"),
            other => Err(ExchangeError::Api(format!(
                "unsupported OKX interval: {other}"
            ))),
        }
    }

    fn ticker_to_normalized(t: OkxTicker) -> Ticker24h {
        let last_price = t.last.parse::<f64>().unwrap_or(0.0);
        let volume = t.vol_24h.parse::<f64>().unwrap_or(0.0);
        let quote_volume = t
            .vol_ccy_24h
            .as_deref()
            .and_then(|value| value.parse::<f64>().ok())
            .filter(|value| value.is_finite() && *value > 0.0);
        let rolling_24h_open = t
            .open_24h
            .as_deref()
            .and_then(|v| v.parse::<f64>().ok())
            .filter(|v| v.is_finite() && *v > 0.0);
        let high_24h = t.high_24h.as_deref().and_then(|v| v.parse::<f64>().ok());
        let low_24h = t.low_24h.as_deref().and_then(|v| v.parse::<f64>().ok());
        Ticker24h {
            symbol: crate::symbol_from_product_id(&t.inst_id),
            last_price,
            last_price_display: Some(t.last),
            volume,
            price_at_utc_midnight: None,
            bid_price: None,
            ask_price: None,
            extended: Some(crate::TickerExtended {
                high_24h,
                low_24h,
                weighted_avg_price: None,
                prev_day_close: None,
                quote_volume,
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

    async fn ticker_for_inst_id(&self, inst_id: &str) -> Result<OkxTicker, ExchangeError> {
        self.rate_limiter.acquire().await;
        let url = format!("{}{PATH_TICKER}", self.base_url);
        let client = self.client.clone();
        let inst_id = inst_id.to_string();
        retry_with_backoff(&self.retry_config, || {
            let url = url.clone();
            let client = client.clone();
            let inst_id = inst_id.clone();
            async move {
                let res = client
                    .get(&url)
                    .query(&[("instId", inst_id.as_str())])
                    .send()
                    .await?;
                if !res.status().is_success() {
                    let status = res.status();
                    let body = res.text().await.unwrap_or_default();
                    return Err(ExchangeError::Api(format!(
                        "OKX ticker {status}: {}",
                        body.lines().next().unwrap_or("")
                    )));
                }
                let body_text = res.text().await?;
                let out: OkxResponse<OkxTicker> = parse_json_api_body(&body_text, "OKX ticker")?;
                out.data
                    .into_iter()
                    .next()
                    .ok_or_else(|| ExchangeError::Api("OKX ticker empty data".to_string()))
            }
        })
        .await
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
                let res = client
                    .get(&url)
                    .query(&[("instType", INST_TYPE_SPOT)])
                    .send()
                    .await?;
                if !res.status().is_success() {
                    let status = res.status();
                    let body = res.text().await.unwrap_or_default();
                    return Err(ExchangeError::Api(format!(
                        "OKX tickers {status}: {}",
                        body.lines().next().unwrap_or("")
                    )));
                }
                let body_text = res.text().await?;
                let out: OkxResponse<OkxTicker> = parse_json_api_body(&body_text, "OKX tickers")?;
                Ok(out
                    .data
                    .into_iter()
                    .map(Self::ticker_to_normalized)
                    .collect())
            }
        })
        .await?;
        self.ticker_cache.set("all".to_string(), out.clone()).await;
        Ok(out)
    }

    /// # Errors
    /// Returns `ExchangeError` on HTTP failure or invalid JSON.
    pub async fn usdt_symbols(&self) -> Result<Vec<String>, ExchangeError> {
        if let Some(cached) = self.symbols_cache.get(&()).await {
            return Ok(cached);
        }
        self.rate_limiter.acquire().await;
        let url = format!("{}{PATH_INSTRUMENTS}", self.base_url);
        let client = self.client.clone();
        let out: Vec<String> = retry_with_backoff(&self.retry_config, || {
            let url = url.clone();
            let client = client.clone();
            async move {
                let res = client
                    .get(&url)
                    .query(&[("instType", INST_TYPE_SPOT)])
                    .send()
                    .await?;
                if !res.status().is_success() {
                    let status = res.status();
                    let body = res.text().await.unwrap_or_default();
                    return Err(ExchangeError::Api(format!(
                        "OKX instruments {status}: {}",
                        body.lines().next().unwrap_or("")
                    )));
                }
                let body_text = res.text().await?;
                let out: OkxResponse<OkxInstrument> =
                    parse_json_api_body(&body_text, "OKX instruments")?;
                Ok(out
                    .data
                    .into_iter()
                    .filter(|row| row.state.as_deref().is_none_or(|s| s == STATE_LIVE))
                    .map(|row| crate::symbol_from_product_id(&row.inst_id))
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
        let inst_id = crate::symbol_to_product_id(symbol).ok_or_else(|| {
            ExchangeError::Api(format!("Invalid symbol (need BASE+QUOTE): {symbol}"))
        })?;
        let bar = Self::canonical_to_okx_bar(interval)?;
        let limit = limit.min(OKX_KLINES_MAX);
        let url = format!("{}{PATH_CANDLES}", self.base_url);
        let client = self.client.clone();
        retry_with_backoff(&self.retry_config, || {
            let url = url.clone();
            let client = client.clone();
            let inst_id = inst_id.clone();
            let bar = bar.to_string();
            async move {
                let limit_s = limit.to_string();
                let res = client
                    .get(&url)
                    .query(&[
                        ("instId", inst_id.as_str()),
                        ("bar", bar.as_str()),
                        ("limit", limit_s.as_str()),
                    ])
                    .send()
                    .await?;
                if !res.status().is_success() {
                    let status = res.status();
                    let body = res.text().await.unwrap_or_default();
                    return Err(ExchangeError::Api(format!(
                        "OKX candles {status}: {}",
                        body.lines().next().unwrap_or("")
                    )));
                }
                let body_text = res.text().await?;
                let out: OkxResponse<Vec<String>> = parse_json_api_body(&body_text, "OKX candles")?;
                let mut candles: Vec<Candle> = out
                    .data
                    .into_iter()
                    .filter_map(|row| {
                        if row.len() < 6 {
                            return None;
                        }
                        let open_time = row[0].parse::<i64>().ok()?;
                        let open = row[1].parse::<f64>().ok()?;
                        let high = row[2].parse::<f64>().ok()?;
                        let low = row[3].parse::<f64>().ok()?;
                        let close = row[4].parse::<f64>().ok()?;
                        let volume = row[5].parse::<f64>().ok()?;
                        Some(Candle {
                            open_time,
                            open,
                            high,
                            low,
                            close,
                            volume,
                        })
                    })
                    .collect();
                candles.sort_by_key(|c| c.open_time);
                Ok(candles)
            }
        })
        .await
    }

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

impl Default for OkxClient {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait::async_trait]
impl TickerBySymbol for OkxClient {
    async fn ticker_for_symbol(&self, symbol: &str) -> Result<Ticker24h, ExchangeError> {
        let inst_id = crate::symbol_to_product_id(symbol).ok_or_else(|| {
            ExchangeError::Api(format!("Invalid symbol (need BASE+QUOTE): {symbol}"))
        })?;
        let ticker = self.ticker_for_inst_id(&inst_id).await?;
        let mut normalized = Self::ticker_to_normalized(ticker);
        normalized.price_at_utc_midnight = self.get_price_at_utc_midnight(symbol).await.ok();
        Ok(normalized)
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
