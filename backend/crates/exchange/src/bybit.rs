// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Bybit Spot API v5 client (public endpoints only).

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

const BYBIT_BASE: &str = "https://api.bybit.com";
const PATH_TICKERS: &str = "/v5/market/tickers";
const PATH_KLINE: &str = "/v5/market/kline";
const PATH_INSTRUMENTS: &str = "/v5/market/instruments-info";
const CATEGORY_SPOT: &str = "spot";
const BYBIT_RATE_LIMIT: f64 = 5.0;
const BYBIT_KLINES_MAX: u16 = 1000;

pub struct BybitClient {
    client: Client,
    base_url: String,
    rate_limiter: Arc<RateLimiter>,
    ticker_cache: Arc<Cache<String, Vec<Ticker24h>>>,
    symbols_cache: Arc<Cache<(), Vec<String>>>,
    price_at_utc_midnight_cache: Arc<Cache<String, f64>>,
    retry_config: RetryConfig,
}

#[derive(Deserialize)]
struct BybitResponse<T> {
    #[serde(rename = "retCode")]
    ret_code: i32,
    #[serde(rename = "retMsg")]
    ret_msg: String,
    result: T,
}

#[derive(Deserialize)]
struct BybitListResult<T> {
    list: Vec<T>,
}

#[derive(Deserialize)]
struct BybitTicker {
    symbol: String,
    #[serde(rename = "lastPrice")]
    last_price: String,
    #[serde(rename = "volume24h")]
    volume_24h: String,
    #[serde(rename = "turnover24h")]
    turnover_24h: Option<String>,
    #[serde(rename = "highPrice24h")]
    high_price_24h: Option<String>,
    #[serde(rename = "lowPrice24h")]
    low_price_24h: Option<String>,
    #[serde(rename = "prevPrice24h")]
    prev_price_24h: Option<String>,
    #[serde(rename = "bid1Price")]
    bid1_price: Option<String>,
    #[serde(rename = "ask1Price")]
    ask1_price: Option<String>,
}

#[derive(Deserialize)]
struct BybitInstrument {
    symbol: String,
    status: Option<String>,
    #[serde(rename = "quoteCoin")]
    quote_coin: String,
}

impl BybitClient {
    #[must_use]
    pub fn new() -> Self {
        Self::with_base(BYBIT_BASE.to_string())
    }

    #[must_use]
    pub fn with_base(base_url: String) -> Self {
        Self {
            client: Client::new(),
            base_url,
            rate_limiter: Arc::new(RateLimiter::new(
                DEFAULT_RATE_LIMIT_CAPACITY,
                BYBIT_RATE_LIMIT,
            )),
            ticker_cache: Arc::new(Cache::new(CACHE_TTL_TICKER)),
            symbols_cache: Arc::new(Cache::new(CACHE_TTL_SYMBOLS)),
            price_at_utc_midnight_cache: Arc::new(Cache::new(CACHE_TTL_UTC_MIDNIGHT_PRICE)),
            retry_config: RetryConfig::default(),
        }
    }

    fn check_ret_code(ret_code: i32, ret_msg: &str) -> Result<(), ExchangeError> {
        if ret_code == 0 {
            Ok(())
        } else {
            Err(ExchangeError::Api(format!("Bybit {ret_code}: {ret_msg}")))
        }
    }

    fn canonical_to_bybit_interval(interval: &str) -> Result<&'static str, ExchangeError> {
        match parse_canonical_interval(interval) {
            "1s" | "1m" => Ok("1"),
            "3m" => Ok("3"),
            "5m" => Ok("5"),
            "15m" => Ok("15"),
            "30m" => Ok("30"),
            "1h" => Ok("60"),
            "2h" => Ok("120"),
            "4h" => Ok("240"),
            "6h" => Ok("360"),
            "12h" => Ok("720"),
            "1d" => Ok("D"),
            "1w" => Ok("W"),
            "1M" => Ok("M"),
            "8h" | "3M" => Err(ExchangeError::Api(format!(
                "unsupported Bybit interval: {interval}"
            ))),
            other => Err(ExchangeError::Api(format!(
                "unsupported Bybit interval: {other}"
            ))),
        }
    }

    fn ticker_to_normalized(t: BybitTicker) -> Ticker24h {
        let last_price = t.last_price.parse::<f64>().unwrap_or(0.0);
        let volume = t.volume_24h.parse::<f64>().unwrap_or(0.0);
        let quote_volume = t
            .turnover_24h
            .as_deref()
            .and_then(|value| value.parse::<f64>().ok())
            .filter(|value| value.is_finite() && *value > 0.0);
        let rolling_24h_open = t
            .prev_price_24h
            .as_deref()
            .and_then(|v| v.parse::<f64>().ok())
            .filter(|v| v.is_finite() && *v > 0.0);
        Ticker24h {
            symbol: t.symbol.to_uppercase(),
            last_price,
            last_price_display: Some(t.last_price),
            volume,
            price_at_utc_midnight: None,
            bid_price: t.bid1_price.as_deref().and_then(|v| v.parse().ok()),
            ask_price: t.ask1_price.as_deref().and_then(|v| v.parse().ok()),
            extended: Some(crate::TickerExtended {
                high_24h: t.high_price_24h.as_deref().and_then(|v| v.parse().ok()),
                low_24h: t.low_price_24h.as_deref().and_then(|v| v.parse().ok()),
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
                    .query(&[("category", CATEGORY_SPOT)])
                    .send()
                    .await?;
                if !res.status().is_success() {
                    let status = res.status();
                    let body = res.text().await.unwrap_or_default();
                    return Err(ExchangeError::Api(format!(
                        "Bybit tickers {status}: {}",
                        body.lines().next().unwrap_or("")
                    )));
                }
                let body_text = res.text().await?;
                let out: BybitResponse<BybitListResult<BybitTicker>> =
                    parse_json_api_body(&body_text, "Bybit tickers")?;
                Self::check_ret_code(out.ret_code, &out.ret_msg)?;
                Ok(out
                    .result
                    .list
                    .into_iter()
                    .map(Self::ticker_to_normalized)
                    .collect())
            }
        })
        .await?;
        self.ticker_cache.set("all".to_string(), out.clone()).await;
        Ok(out)
    }

    async fn fetch_single_ticker(&self, symbol: &str) -> Result<Ticker24h, ExchangeError> {
        let sym = symbol.to_uppercase();
        self.rate_limiter.acquire().await;
        let url = format!("{}{PATH_TICKERS}", self.base_url);
        let client = self.client.clone();
        let ticker = retry_with_backoff(&self.retry_config, || {
            let url = url.clone();
            let client = client.clone();
            let sym = sym.clone();
            async move {
                let res = client
                    .get(&url)
                    .query(&[("category", CATEGORY_SPOT), ("symbol", sym.as_str())])
                    .send()
                    .await?;
                if !res.status().is_success() {
                    let status = res.status();
                    let body = res.text().await.unwrap_or_default();
                    return Err(ExchangeError::Api(format!(
                        "Bybit ticker {status}: {}",
                        body.lines().next().unwrap_or("")
                    )));
                }
                let body_text = res.text().await?;
                let out: BybitResponse<BybitListResult<BybitTicker>> =
                    parse_json_api_body(&body_text, "Bybit ticker")?;
                Self::check_ret_code(out.ret_code, &out.ret_msg)?;
                out.result
                    .list
                    .into_iter()
                    .next()
                    .ok_or_else(|| ExchangeError::Api("Bybit ticker empty".to_string()))
            }
        })
        .await?;
        let mut normalized = Self::ticker_to_normalized(ticker);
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
        let url = format!("{}{PATH_INSTRUMENTS}", self.base_url);
        let client = self.client.clone();
        let out: Vec<String> = retry_with_backoff(&self.retry_config, || {
            let url = url.clone();
            let client = client.clone();
            async move {
                let res = client
                    .get(&url)
                    .query(&[("category", CATEGORY_SPOT)])
                    .send()
                    .await?;
                if !res.status().is_success() {
                    let status = res.status();
                    let body = res.text().await.unwrap_or_default();
                    return Err(ExchangeError::Api(format!(
                        "Bybit instruments {status}: {}",
                        body.lines().next().unwrap_or("")
                    )));
                }
                let body_text = res.text().await?;
                let out: BybitResponse<BybitListResult<BybitInstrument>> =
                    parse_json_api_body(&body_text, "Bybit instruments")?;
                Self::check_ret_code(out.ret_code, &out.ret_msg)?;
                Ok(out
                    .result
                    .list
                    .into_iter()
                    .filter(|row| {
                        row.status.as_deref().is_none_or(|s| s == "Trading")
                            && row.quote_coin.eq_ignore_ascii_case("USDT")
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
        let sym = symbol.to_uppercase();
        let bybit_interval = Self::canonical_to_bybit_interval(interval)?;
        let limit = limit.min(BYBIT_KLINES_MAX);
        let url = format!("{}{PATH_KLINE}", self.base_url);
        let client = self.client.clone();
        retry_with_backoff(&self.retry_config, || {
            let url = url.clone();
            let client = client.clone();
            let sym = sym.clone();
            let bybit_interval = bybit_interval.to_string();
            async move {
                let limit_s = limit.to_string();
                let res = client
                    .get(&url)
                    .query(&[
                        ("category", CATEGORY_SPOT),
                        ("symbol", sym.as_str()),
                        ("interval", bybit_interval.as_str()),
                        ("limit", limit_s.as_str()),
                    ])
                    .send()
                    .await?;
                if !res.status().is_success() {
                    let status = res.status();
                    let body = res.text().await.unwrap_or_default();
                    return Err(ExchangeError::Api(format!(
                        "Bybit kline {status}: {}",
                        body.lines().next().unwrap_or("")
                    )));
                }
                let body_text = res.text().await?;
                let out: BybitResponse<BybitListResult<Vec<String>>> =
                    parse_json_api_body(&body_text, "Bybit kline")?;
                Self::check_ret_code(out.ret_code, &out.ret_msg)?;
                let mut candles: Vec<Candle> = out
                    .result
                    .list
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

impl Default for BybitClient {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait::async_trait]
impl TickerBySymbol for BybitClient {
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
