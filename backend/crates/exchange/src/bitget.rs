// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Bitget Spot API v2 client (public endpoints only).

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

const BITGET_BASE: &str = "https://api.bitget.com";
const PATH_TICKERS: &str = "/api/v2/spot/market/tickers";
const PATH_CANDLES: &str = "/api/v2/spot/market/candles";
const PATH_SYMBOLS: &str = "/api/v2/spot/public/symbols";
const BITGET_RATE_LIMIT: f64 = 5.0;
const BITGET_KLINES_MAX: u16 = 1000;

pub struct BitgetClient {
    client: Client,
    base_url: String,
    rate_limiter: Arc<RateLimiter>,
    ticker_cache: Arc<Cache<String, Vec<Ticker24h>>>,
    symbols_cache: Arc<Cache<(), Vec<String>>>,
    price_at_utc_midnight_cache: Arc<Cache<String, f64>>,
    retry_config: RetryConfig,
}

#[derive(Deserialize)]
struct BitgetResponse<T> {
    code: String,
    msg: String,
    data: T,
}

#[derive(Deserialize)]
struct BitgetTicker {
    symbol: String,
    #[serde(rename = "lastPr")]
    last_pr: String,
    #[serde(rename = "baseVolume")]
    base_volume: String,
    #[serde(rename = "quoteVolume")]
    quote_volume: Option<String>,
    #[serde(rename = "high24h")]
    high_24h: Option<String>,
    #[serde(rename = "low24h")]
    low_24h: Option<String>,
    #[serde(rename = "open24h")]
    open_24h: Option<String>,
    #[serde(rename = "bidPr")]
    bid_pr: Option<String>,
    #[serde(rename = "askPr")]
    ask_pr: Option<String>,
}

#[derive(Deserialize)]
struct BitgetSymbol {
    symbol: String,
    status: Option<String>,
    #[serde(rename = "quoteCoin")]
    quote_coin: String,
}

impl BitgetClient {
    #[must_use]
    pub fn new() -> Self {
        Self::with_base(BITGET_BASE.to_string())
    }

    #[must_use]
    pub fn with_base(base_url: String) -> Self {
        Self {
            client: Client::new(),
            base_url,
            rate_limiter: Arc::new(RateLimiter::new(
                DEFAULT_RATE_LIMIT_CAPACITY,
                BITGET_RATE_LIMIT,
            )),
            ticker_cache: Arc::new(Cache::new(CACHE_TTL_TICKER)),
            symbols_cache: Arc::new(Cache::new(CACHE_TTL_SYMBOLS)),
            price_at_utc_midnight_cache: Arc::new(Cache::new(CACHE_TTL_UTC_MIDNIGHT_PRICE)),
            retry_config: RetryConfig::default(),
        }
    }

    fn check_code(code: &str, msg: &str) -> Result<(), ExchangeError> {
        if code == "00000" {
            Ok(())
        } else {
            Err(ExchangeError::Api(format!("Bitget {code}: {msg}")))
        }
    }

    fn canonical_to_bitget_granularity(interval: &str) -> Result<&'static str, ExchangeError> {
        match parse_canonical_interval(interval) {
            "1s" | "1m" => Ok("1min"),
            "3m" => Ok("3min"),
            "5m" => Ok("5min"),
            "15m" => Ok("15min"),
            "30m" => Ok("30min"),
            "1h" => Ok("1h"),
            "2h" => Ok("2h"),
            "4h" => Ok("4h"),
            "6h" => Ok("6h"),
            "8h" => Ok("8h"),
            "12h" => Ok("12h"),
            "1d" => Ok("1day"),
            "1w" => Ok("1week"),
            "1M" => Ok("1M"),
            "3M" => Err(ExchangeError::Api(format!(
                "unsupported Bitget interval: {interval}"
            ))),
            other => Err(ExchangeError::Api(format!(
                "unsupported Bitget interval: {other}"
            ))),
        }
    }

    fn ticker_to_normalized(t: BitgetTicker) -> Ticker24h {
        let last_price = t.last_pr.parse::<f64>().unwrap_or(0.0);
        let volume = t.base_volume.parse::<f64>().unwrap_or(0.0);
        let quote_volume = t
            .quote_volume
            .as_deref()
            .and_then(|value| value.parse::<f64>().ok())
            .filter(|value| value.is_finite() && *value > 0.0);
        let rolling_24h_open = t
            .open_24h
            .as_deref()
            .and_then(|v| v.parse::<f64>().ok())
            .filter(|v| v.is_finite() && *v > 0.0);
        Ticker24h {
            symbol: t.symbol.to_uppercase(),
            last_price,
            last_price_display: Some(t.last_pr),
            volume,
            price_at_utc_midnight: None,
            bid_price: t.bid_pr.as_deref().and_then(|v| v.parse().ok()),
            ask_price: t.ask_pr.as_deref().and_then(|v| v.parse().ok()),
            extended: Some(crate::TickerExtended {
                high_24h: t.high_24h.as_deref().and_then(|v| v.parse().ok()),
                low_24h: t.low_24h.as_deref().and_then(|v| v.parse().ok()),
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
                let res = client.get(&url).send().await?;
                if !res.status().is_success() {
                    let status = res.status();
                    let body = res.text().await.unwrap_or_default();
                    return Err(ExchangeError::Api(format!(
                        "Bitget tickers {status}: {}",
                        body.lines().next().unwrap_or("")
                    )));
                }
                let body_text = res.text().await?;
                let out: BitgetResponse<Vec<BitgetTicker>> =
                    parse_json_api_body(&body_text, "Bitget tickers")?;
                Self::check_code(&out.code, &out.msg)?;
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
                    .query(&[("symbol", sym.as_str())])
                    .send()
                    .await?;
                if !res.status().is_success() {
                    let status = res.status();
                    let body = res.text().await.unwrap_or_default();
                    return Err(ExchangeError::Api(format!(
                        "Bitget ticker {status}: {}",
                        body.lines().next().unwrap_or("")
                    )));
                }
                let body_text = res.text().await?;
                let out: BitgetResponse<Vec<BitgetTicker>> =
                    parse_json_api_body(&body_text, "Bitget ticker")?;
                Self::check_code(&out.code, &out.msg)?;
                out.data
                    .into_iter()
                    .next()
                    .ok_or_else(|| ExchangeError::Api("Bitget ticker empty".to_string()))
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
                        "Bitget symbols {status}: {}",
                        body.lines().next().unwrap_or("")
                    )));
                }
                let body_text = res.text().await?;
                let out: BitgetResponse<Vec<BitgetSymbol>> =
                    parse_json_api_body(&body_text, "Bitget symbols")?;
                Self::check_code(&out.code, &out.msg)?;
                Ok(out
                    .data
                    .into_iter()
                    .filter(|row| {
                        row.status.as_deref().is_none_or(|s| s == "online")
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
        let granularity = Self::canonical_to_bitget_granularity(interval)?;
        let limit = limit.min(BITGET_KLINES_MAX);
        let url = format!("{}{PATH_CANDLES}", self.base_url);
        let client = self.client.clone();
        retry_with_backoff(&self.retry_config, || {
            let url = url.clone();
            let client = client.clone();
            let sym = sym.clone();
            let granularity = granularity.to_string();
            async move {
                let limit_s = limit.to_string();
                let res = client
                    .get(&url)
                    .query(&[
                        ("symbol", sym.as_str()),
                        ("granularity", granularity.as_str()),
                        ("limit", limit_s.as_str()),
                    ])
                    .send()
                    .await?;
                if !res.status().is_success() {
                    let status = res.status();
                    let body = res.text().await.unwrap_or_default();
                    return Err(ExchangeError::Api(format!(
                        "Bitget candles {status}: {}",
                        body.lines().next().unwrap_or("")
                    )));
                }
                let body_text = res.text().await?;
                let out: BitgetResponse<Vec<Vec<String>>> =
                    parse_json_api_body(&body_text, "Bitget candles")?;
                Self::check_code(&out.code, &out.msg)?;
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

impl Default for BitgetClient {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait::async_trait]
impl TickerBySymbol for BitgetClient {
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
