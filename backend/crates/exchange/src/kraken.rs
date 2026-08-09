// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Kraken Spot API client (public endpoints only).

use crate::{
    Cache, Candle, ExchangeError, RateLimiter, Ticker24h, TickerBySymbol,
    constants::{
        CACHE_TTL_SYMBOLS, CACHE_TTL_TICKER, CACHE_TTL_UTC_MIDNIGHT_PRICE,
        DEFAULT_RATE_LIMIT_CAPACITY, MS_PER_SEC,
    },
    interval::parse_canonical_interval,
    kraken_symbol::{canonical_to_rest_pair, rest_pair_to_canonical},
    retry::{RetryConfig, retry_with_backoff},
    util::parse_json_api_body,
};
use reqwest::Client;
use serde::Deserialize;
use std::collections::HashMap;
use std::sync::Arc;

const KRAKEN_BASE: &str = "https://api.kraken.com";
const PATH_ASSET_PAIRS: &str = "/0/public/AssetPairs";
const PATH_TICKER: &str = "/0/public/Ticker";
const PATH_OHLC: &str = "/0/public/OHLC";
const KRAKEN_RATE_LIMIT: f64 = 2.0;

pub struct KrakenClient {
    client: Client,
    base_url: String,
    rate_limiter: Arc<RateLimiter>,
    ticker_cache: Arc<Cache<String, Vec<Ticker24h>>>,
    symbols_cache: Arc<Cache<(), Vec<String>>>,
    price_at_utc_midnight_cache: Arc<Cache<String, f64>>,
    retry_config: RetryConfig,
}

#[derive(Deserialize)]
struct KrakenResponse<T> {
    error: Vec<String>,
    result: T,
}

#[derive(Deserialize)]
struct KrakenAssetPair {
    altname: String,
    quote: String,
    status: Option<String>,
}

#[derive(Deserialize)]
struct KrakenTickerEntry {
    a: Vec<String>,
    b: Vec<String>,
    c: Vec<String>,
    v: Vec<String>,
    p: Vec<String>,
    t: Vec<i64>,
    l: Vec<String>,
    h: Vec<String>,
    o: String,
}

impl KrakenClient {
    #[must_use]
    pub fn new() -> Self {
        Self::with_base(KRAKEN_BASE.to_string())
    }

    #[must_use]
    pub fn with_base(base_url: String) -> Self {
        Self {
            client: Client::new(),
            base_url,
            rate_limiter: Arc::new(RateLimiter::new(
                DEFAULT_RATE_LIMIT_CAPACITY,
                KRAKEN_RATE_LIMIT,
            )),
            ticker_cache: Arc::new(Cache::new(CACHE_TTL_TICKER)),
            symbols_cache: Arc::new(Cache::new(CACHE_TTL_SYMBOLS)),
            price_at_utc_midnight_cache: Arc::new(Cache::new(CACHE_TTL_UTC_MIDNIGHT_PRICE)),
            retry_config: RetryConfig::default(),
        }
    }

    fn check_errors(errors: &[String]) -> Result<(), ExchangeError> {
        if errors.is_empty() {
            Ok(())
        } else {
            Err(ExchangeError::Api(errors.join("; ")))
        }
    }

    fn canonical_to_kraken_interval(interval: &str) -> Result<u32, ExchangeError> {
        match parse_canonical_interval(interval) {
            "1s" | "1m" => Ok(1),
            "5m" => Ok(5),
            "15m" => Ok(15),
            "30m" => Ok(30),
            "1h" => Ok(60),
            "4h" => Ok(240),
            "1d" => Ok(1_440),
            "1w" | "1M" | "3M" | "3m" | "2h" | "6h" | "8h" | "12h" => Err(ExchangeError::Api(
                format!("Kraken interval {interval} requires aggregation or is unsupported"),
            )),
            other => Err(ExchangeError::Api(format!(
                "unsupported Kraken interval: {other}"
            ))),
        }
    }

    fn ticker_entry_to_normalized(pair_key: &str, t: &KrakenTickerEntry) -> Ticker24h {
        let last_price = t.c.first().and_then(|s| s.parse().ok()).unwrap_or(0.0);
        let volume = t.v.get(1).and_then(|s| s.parse().ok()).unwrap_or(0.0);
        let rolling_24h_open = t.o.parse::<f64>().ok().filter(|v| *v > 0.0);
        let high_24h = t.h.get(1).and_then(|s| s.parse().ok());
        let low_24h = t.l.get(1).and_then(|s| s.parse().ok());
        let bid_price = t.b.first().and_then(|s| s.parse().ok());
        let ask_price = t.a.first().and_then(|s| s.parse().ok());
        Ticker24h {
            symbol: rest_pair_to_canonical(pair_key),
            last_price,
            last_price_display: t.c.first().cloned(),
            volume,
            price_at_utc_midnight: None,
            bid_price,
            ask_price,
            extended: Some(crate::TickerExtended {
                high_24h,
                low_24h,
                weighted_avg_price: t.p.get(1).and_then(|s| s.parse().ok()),
                prev_day_close: None,
                quote_volume: None,
                num_trades: t.t.get(1).map(|v| v.cast_unsigned()),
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
        let symbols = self.usdt_symbols().await?;
        let mut out = Vec::new();
        for symbol in symbols {
            if let Ok(ticker) = self.fetch_single_ticker(&symbol).await {
                out.push(ticker);
            }
        }
        self.ticker_cache.set("all".to_string(), out.clone()).await;
        Ok(out)
    }

    async fn fetch_single_ticker(&self, symbol: &str) -> Result<Ticker24h, ExchangeError> {
        let pair = canonical_to_rest_pair(symbol)
            .ok_or_else(|| ExchangeError::Api(format!("Invalid symbol: {symbol}")))?;
        self.rate_limiter.acquire().await;
        let url = format!("{}{PATH_TICKER}", self.base_url);
        let client = self.client.clone();
        let mut normalized = retry_with_backoff(&self.retry_config, || {
            let url = url.clone();
            let client = client.clone();
            let pair = pair.clone();
            async move {
                let res = client
                    .get(&url)
                    .query(&[("pair", pair.as_str())])
                    .send()
                    .await?;
                if !res.status().is_success() {
                    let status = res.status();
                    let body = res.text().await.unwrap_or_default();
                    return Err(ExchangeError::Api(format!(
                        "Kraken ticker {status}: {}",
                        body.lines().next().unwrap_or("")
                    )));
                }
                let body_text = res.text().await?;
                let payload: serde_json::Value = serde_json::from_str(&body_text)
                    .map_err(|e| ExchangeError::Api(format!("Kraken ticker JSON: {e}")))?;
                let errors: Vec<String> = payload
                    .get("error")
                    .and_then(serde_json::Value::as_array)
                    .map_or_default(|items| {
                        items
                            .iter()
                            .filter_map(serde_json::Value::as_str)
                            .map(str::to_string)
                            .collect()
                    });
                Self::check_errors(&errors)?;
                let result = payload.get("result").ok_or_else(|| {
                    ExchangeError::Api("Kraken ticker missing result".to_string())
                })?;
                let entries: HashMap<String, KrakenTickerEntry> =
                    serde_json::from_value(result.clone()).map_err(|e| {
                        ExchangeError::Api(format!("Kraken ticker result JSON: {e}"))
                    })?;
                let (pair_key, entry) = entries
                    .into_iter()
                    .next()
                    .ok_or_else(|| ExchangeError::Api("Kraken ticker empty".to_string()))?;
                Ok(Self::ticker_entry_to_normalized(&pair_key, &entry))
            }
        })
        .await?;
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
        let url = format!("{}{PATH_ASSET_PAIRS}", self.base_url);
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
                        "Kraken AssetPairs {status}: {}",
                        body.lines().next().unwrap_or("")
                    )));
                }
                let body_text = res.text().await?;
                let out: KrakenResponse<HashMap<String, KrakenAssetPair>> =
                    parse_json_api_body(&body_text, "Kraken AssetPairs")?;
                Self::check_errors(&out.error)?;
                Ok(out
                    .result
                    .into_iter()
                    .filter(|(_, row)| {
                        row.status.as_deref().is_none_or(|s| s == "online")
                            && (row.quote == "USDT" || row.quote == "ZUSDT")
                    })
                    .map(|(_, row)| rest_pair_to_canonical(&row.altname))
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
        let pair = canonical_to_rest_pair(symbol)
            .ok_or_else(|| ExchangeError::Api(format!("Invalid symbol: {symbol}")))?;
        let kraken_interval = Self::canonical_to_kraken_interval(interval)?;
        let url = format!("{}{PATH_OHLC}", self.base_url);
        let client = self.client.clone();
        retry_with_backoff(&self.retry_config, || {
            let url = url.clone();
            let client = client.clone();
            let pair = pair.clone();
            async move {
                let interval_s = kraken_interval.to_string();
                let res = client
                    .get(&url)
                    .query(&[("pair", pair.as_str()), ("interval", interval_s.as_str())])
                    .send()
                    .await?;
                if !res.status().is_success() {
                    let status = res.status();
                    let body = res.text().await.unwrap_or_default();
                    return Err(ExchangeError::Api(format!(
                        "Kraken OHLC {status}: {}",
                        body.lines().next().unwrap_or("")
                    )));
                }
                let body_text = res.text().await?;
                let out: KrakenResponse<HashMap<String, serde_json::Value>> =
                    parse_json_api_body(&body_text, "Kraken OHLC")?;
                Self::check_errors(&out.error)?;
                let mut candles = Vec::new();
                for (key, value) in out.result {
                    if key == "last" {
                        continue;
                    }
                    let Some(rows) = value.as_array() else {
                        continue;
                    };
                    for row in rows {
                        let Some(arr) = row.as_array() else {
                            continue;
                        };
                        if arr.len() < 6 {
                            continue;
                        }
                        let open_time = arr[0].as_i64().unwrap_or(0) * 1_000;
                        let open = arr[1].as_str().and_then(|s| s.parse().ok()).unwrap_or(0.0);
                        let high = arr[2].as_str().and_then(|s| s.parse().ok()).unwrap_or(0.0);
                        let low = arr[3].as_str().and_then(|s| s.parse().ok()).unwrap_or(0.0);
                        let close = arr[4].as_str().and_then(|s| s.parse().ok()).unwrap_or(0.0);
                        let volume = arr[6].as_str().and_then(|s| s.parse().ok()).unwrap_or(0.0);
                        candles.push(Candle {
                            open_time,
                            open,
                            high,
                            low,
                            close,
                            volume,
                        });
                    }
                }
                candles.sort_by_key(|c| c.open_time);
                if candles.len() > usize::from(limit) {
                    candles = candles[candles.len() - usize::from(limit)..].to_vec();
                }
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

impl Default for KrakenClient {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait::async_trait]
impl TickerBySymbol for KrakenClient {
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
