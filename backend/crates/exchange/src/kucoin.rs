// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! `KuCoin` Spot API client (public endpoints only).

use crate::{
    Cache, Candle, ExchangeError, RateLimiter, Ticker24h, TickerBySymbol,
    constants::{
        CACHE_TTL_TICKER, CACHE_TTL_UTC_MIDNIGHT_PRICE, DEFAULT_RATE_LIMIT_CAPACITY,
        KUCOIN_KLINES_MAX, MS_PER_SEC,
    },
    http::get_with_retry,
    interval::{
        canonical_interval_secs, canonical_to_kucoin_type, kucoin_candle_time_range,
        parse_canonical_interval,
    },
    retry::{RetryConfig, retry_with_backoff},
    util::parse_json_api_body,
};
use reqwest::Client;
use serde::Deserialize;
use std::sync::Arc;

use crate::de::string_or_number;

const KUCOIN_BASE: &str = "https://api.kucoin.com";
const PATH_ALL_TICKERS: &str = "/api/v1/market/allTickers";
const PATH_STATS: &str = "/api/v1/market/stats";
const PATH_SYMBOLS: &str = "/api/v2/symbols";
const PATH_CANDLES: &str = "/api/v1/market/candles";
/// Harmonized with other exchanges; stays under `KuCoin` public limits.
const KUCOIN_RATE_LIMIT: f64 = 5.0;

/// `KuCoin` Spot API client with rate limiting, retry, and caching.
pub struct KucoinClient {
    client: Client,
    base_url: String,
    rate_limiter: Arc<RateLimiter>,
    ticker_cache: Arc<Cache<(), Vec<Ticker24h>>>,
    price_at_utc_midnight_cache: Arc<Cache<String, f64>>,
    retry_config: RetryConfig,
}

impl KucoinClient {
    #[must_use]
    pub fn new() -> Self {
        Self::with_base(KUCOIN_BASE.to_string())
    }

    #[must_use]
    pub fn with_base(base_url: String) -> Self {
        Self {
            client: Client::new(),
            base_url,
            rate_limiter: Arc::new(RateLimiter::new(
                DEFAULT_RATE_LIMIT_CAPACITY,
                KUCOIN_RATE_LIMIT,
            )),
            ticker_cache: Arc::new(Cache::new(CACHE_TTL_TICKER)),
            price_at_utc_midnight_cache: Arc::new(Cache::new(CACHE_TTL_UTC_MIDNIGHT_PRICE)),
            retry_config: RetryConfig::default(),
        }
    }

    /// GET /api/v1/market/allTickers - 24h stats. Returns all trading pairs (USDT, USDC, etc.).
    ///
    /// # Errors
    /// Returns `ExchangeError` on HTTP failure or invalid JSON.
    pub async fn ticker_24h(&self) -> Result<Vec<Ticker24h>, ExchangeError> {
        #[derive(Deserialize)]
        struct AllTickers {
            data: AllTickersData,
        }
        #[derive(Deserialize)]
        struct AllTickersData {
            #[serde(default)]
            time: Option<u64>,
            ticker: Vec<KucoinTicker>,
        }
        #[derive(Deserialize)]
        struct KucoinTicker {
            symbol: String,
            #[serde(deserialize_with = "string_or_number")]
            last: String,
            #[serde(rename = "changePrice", deserialize_with = "string_or_number", default)]
            change_price: String,
            #[serde(deserialize_with = "string_or_number")]
            vol: String,
            #[serde(rename = "volValue", deserialize_with = "string_or_number", default)]
            vol_value: String,
        }

        if let Some(cached) = self.ticker_cache.get(&()).await {
            return Ok(cached);
        }

        let url = format!("{}{PATH_ALL_TICKERS}", self.base_url);
        let res = get_with_retry(
            &self.client,
            &url,
            &self.rate_limiter,
            &self.retry_config,
            "KuCoin allTickers",
        )
        .await?;
        let body_text = res.text().await?;
        let info: AllTickers = parse_json_api_body(&body_text, "KuCoin allTickers")?;
        let _ = info.data.time;
        let mut result = Vec::new();
        for t in info.data.ticker {
            let symbol = crate::symbol_from_product_id(&t.symbol);
            let last_price: f64 = t.last.parse().unwrap_or(0.0);
            let volume: f64 = t.vol.parse().unwrap_or(0.0);
            let quote_volume = t
                .vol_value
                .parse::<f64>()
                .ok()
                .filter(|value| value.is_finite() && *value > 0.0)
                .or_else(|| (last_price > 0.0 && volume > 0.0).then_some(last_price * volume));

            // Rolling 24h open from API: open = last - changePrice (allTickers includes changePrice).
            let rolling_24h_open = t
                .change_price
                .parse::<f64>()
                .ok()
                .filter(|c| c.is_finite())
                .map(|change_price| last_price - change_price)
                .filter(|o| o.is_finite() && *o > 0.0);

            let extended = crate::TickerExtended {
                high_24h: None,
                low_24h: None,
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
            };

            result.push(Ticker24h {
                symbol,
                last_price,
                last_price_display: Some(t.last),
                volume,
                price_at_utc_midnight: None,
                bid_price: None,
                ask_price: None,
                extended: Some(extended),
            });
        }

        self.ticker_cache.set((), result.clone()).await;
        Ok(result)
    }
}

#[async_trait::async_trait]
impl TickerBySymbol for KucoinClient {
    async fn ticker_for_symbol(&self, symbol: &str) -> Result<Ticker24h, ExchangeError> {
        #[derive(Deserialize)]
        struct StatsResponse {
            data: StatsData,
        }
        #[derive(Deserialize)]
        struct StatsData {
            symbol: String,
            #[serde(deserialize_with = "string_or_number")]
            last: String,
            #[serde(rename = "changePrice", deserialize_with = "string_or_number")]
            change_price: String,
            #[serde(deserialize_with = "string_or_number")]
            vol: String,
            /// 24h total in quote currency (e.g. USDT). Optional; API may omit.
            #[serde(rename = "volValue", default)]
            vol_value: Option<String>,
        }

        self.rate_limiter.acquire().await;
        let kucoin_symbol = crate::symbol_to_product_id(symbol).ok_or_else(|| {
            ExchangeError::Api(format!("Invalid symbol (need BASE+QUOTE): {symbol}"))
        })?;
        let url = format!("{}{PATH_STATS}?symbol={kucoin_symbol}", self.base_url);
        let response =
            self.client.get(&url).send().await.map_err(|e| {
                ExchangeError::Api(format!("HTTP request failed: {e} (URL: {url})"))
            })?;

        let status = response.status();
        let response_text = response.text().await.map_err(|e| {
            ExchangeError::Api(format!(
                "Failed to read response body: {e} (URL: {url}, Status: {})",
                status.as_u16()
            ))
        })?;

        if !status.is_success() {
            let status_code = status.as_u16();
            return Err(ExchangeError::Api(format!(
                "HTTP {status_code}: {response_text} (URL: {url})"
            )));
        }

        let r: StatsResponse = serde_json::from_str(&response_text).map_err(ExchangeError::Json)?;
        let d = r.data;

        let last_price: f64 = d.last.parse().unwrap_or(0.0);

        // Rolling 24h open from API: open = last - changePrice.
        let rolling_24h_open = d
            .change_price
            .parse::<f64>()
            .ok()
            .filter(|c| c.is_finite())
            .map(|change_price| last_price - change_price)
            .filter(|o| o.is_finite() && *o > 0.0);

        // Best effort: 24h candle for high/low only (candle open = UTC midnight, do not use for rolling).
        let (high_24h, low_24h) = if let Ok(candles) = self.klines(symbol, "1day", 1).await
            && let Some(candle) = candles.first()
        {
            (Some(candle.high), Some(candle.low))
        } else {
            (None, None)
        };

        let quote_volume = d
            .vol_value
            .as_ref()
            .and_then(|s| s.parse().ok())
            .filter(|v: &f64| v.is_finite());
        let extended = crate::TickerExtended {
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
        };

        let price_at_utc_midnight = self.get_price_at_utc_midnight(symbol).await.ok();
        Ok(Ticker24h {
            symbol: crate::symbol_from_product_id(&d.symbol),
            last_price,
            last_price_display: Some(d.last.clone()),
            volume: d.vol.parse().unwrap_or(0.0),
            price_at_utc_midnight,
            bid_price: None,
            ask_price: None,
            extended: Some(extended),
        })
    }
    async fn fetch_usdt_symbols(&self) -> Result<Vec<String>, ExchangeError> {
        #[derive(Deserialize)]
        struct SymbolsResponse {
            data: Vec<SymbolRow>,
        }
        #[derive(Deserialize)]
        struct SymbolRow {
            symbol: String,
            #[serde(rename = "quoteCurrency")]
            _quote_currency: String,
        }

        self.rate_limiter.acquire().await;
        let url = format!("{}{PATH_SYMBOLS}", self.base_url);
        let r: SymbolsResponse = self.client.get(&url).send().await?.json().await?;
        Ok(r.data
            .into_iter()
            .map(|row| crate::symbol_from_product_id(&row.symbol))
            .collect())
    }
    async fn fetch_ticker_24h_all(&self) -> Result<Vec<Ticker24h>, ExchangeError> {
        self.ticker_24h().await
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

impl KucoinClient {
    /// GET /api/v1/market/candles - OHLCV candles. Symbol must be normalized (e.g. LTCUSDC → LTC-USDC).
    ///
    /// Interval accepts common names (1d, 1h, etc.) and maps to `KuCoin` type (1day, 1hour).
    ///
    /// # Errors
    /// Returns `ExchangeError` on invalid symbol or API failure.
    pub async fn klines(
        &self,
        symbol: &str,
        interval: &str,
        limit: u16,
    ) -> Result<Vec<Candle>, ExchangeError> {
        let api_symbol = crate::symbol_to_product_id(symbol).ok_or_else(|| {
            ExchangeError::Api(format!("Invalid symbol (need BASE+QUOTE): {symbol}"))
        })?;
        let canonical = parse_canonical_interval(interval);
        let kucoin_type = canonical_to_kucoin_type(canonical)?;
        let (start_at, end_at) = kucoin_klines_time_range(limit, canonical)?;
        self.fetch_candles(&api_symbol, kucoin_type, start_at, end_at)
            .await
    }

    /// GET /api/v1/market/candles - OHLCV candles. Symbol already in `KuCoin` format (e.g. "QNT-USDT", "LTC-USDC").
    ///
    /// # Errors
    /// Returns `ExchangeError` on empty symbol or API failure.
    pub async fn klines_with_kucoin_symbol(
        &self,
        symbol_kucoin: &str,
        interval: &str,
        limit: u16,
    ) -> Result<Vec<Candle>, ExchangeError> {
        let api_symbol = symbol_kucoin.trim().to_uppercase();
        if api_symbol.is_empty() {
            return Err(ExchangeError::Api("KuCoin symbol is empty".into()));
        }
        let canonical = parse_canonical_interval(interval);
        let kucoin_type = canonical_to_kucoin_type(canonical)?;
        let (start_at, end_at) = kucoin_klines_time_range(limit, canonical)?;
        self.fetch_candles(&api_symbol, kucoin_type, start_at, end_at)
            .await
    }

    /// `KuCoin` allows at most 1500 candles per request; larger limits are capped.
    async fn fetch_candles(
        &self,
        api_symbol: &str,
        interval: &str,
        start_at: u64,
        end_at: u64,
    ) -> Result<Vec<Candle>, ExchangeError> {
        self.rate_limiter.acquire().await;
        let url = format!("{}{PATH_CANDLES}", self.base_url);
        let client = self.client.clone();
        let api_symbol = api_symbol.to_string();
        let start_at_s = start_at.to_string();
        let end_at_s = end_at.to_string();

        retry_with_backoff(&self.retry_config, || {
            let url = url.clone();
            let client = client.clone();
            let api_symbol = api_symbol.clone();
            let interval = interval.to_string();
            let start_at_s = start_at_s.clone();
            let end_at_s = end_at_s.clone();
            async move {
                #[derive(Deserialize)]
                struct KucoinCandlesResponse {
                    data: Vec<Vec<String>>,
                }
                let response = client
                    .get(&url)
                    .query(&[
                        ("symbol", api_symbol.as_str()),
                        ("type", interval.as_str()),
                        ("startAt", start_at_s.as_str()),
                        ("endAt", end_at_s.as_str()),
                    ])
                    .send()
                    .await?;

                if !response.status().is_success() {
                    let status = response.status();
                    let body = response.text().await.unwrap_or_default();
                    return Err(ExchangeError::Api(format!(
                        "KuCoin candles {status}: {}",
                        body.lines().next().unwrap_or("")
                    )));
                }

                let body_text = response.text().await?;
                // KuCoin can return 200 with error body for unsupported pair (e.g. LTC-USDC not on KuCoin)
                if let Ok(v) = serde_json::from_str::<serde_json::Value>(&body_text)
                    && let (Some(code), Some(msg)) = (v.get("code"), v.get("msg"))
                {
                    let c = code.as_str().unwrap_or("");
                    if c != "200000" {
                        return Err(ExchangeError::Api(format!(
                            "KuCoin {c}: {}",
                            msg.as_str().unwrap_or("")
                        )));
                    }
                }
                let res: KucoinCandlesResponse = parse_json_api_body(&body_text, "KuCoin candles")?;
                // KuCoin: [time, open, close, high, low, volume, turnover]; time is Unix seconds (convert to ms like Binance/Coinbase).
                let candles = res
                    .data
                    .into_iter()
                    .filter_map(|arr| {
                        if arr.len() >= 6 {
                            let time_secs: i64 = arr[0].parse().ok()?;
                            let open_time = time_secs * MS_PER_SEC;
                            let open = arr[1].parse().ok()?;
                            let close = arr[2].parse().ok()?;
                            let high = arr[3].parse().ok()?;
                            let low = arr[4].parse().ok()?;
                            let volume = arr[5].parse().ok()?;
                            Some(Candle {
                                open_time,
                                open,
                                high,
                                low,
                                close,
                                volume,
                            })
                        } else {
                            None
                        }
                    })
                    .collect();
                Ok(candles)
            }
        })
        .await
    }

    /// Get price at session open (00:00 UTC). Not rolling 24h ago.
    /// Uses cache; key includes session timestamp so it resets at each session.
    ///
    /// # Errors
    /// Returns `ExchangeError` when no hourly candles or session open price is available.
    pub async fn get_price_at_utc_midnight(&self, symbol: &str) -> Result<f64, ExchangeError> {
        let session_open_secs = crate::session_open_timestamp_utc_secs();
        let cache_key = format!("{symbol}:{session_open_secs}");

        if let Some(cached) = self.price_at_utc_midnight_cache.get(&cache_key).await {
            return Ok(cached);
        }

        let hourly_candles = self.klines(symbol, "1hour", 48).await?;
        if hourly_candles.is_empty() {
            return Err(ExchangeError::Api(format!(
                "No hourly candles found for {symbol}"
            )));
        }

        let session_open_secs_i64 = session_open_secs.try_into().unwrap_or(i64::MAX);
        let price_at_utc_midnight =
            crate::find_utc_midnight_price(&hourly_candles, session_open_secs_i64).ok_or_else(
                || ExchangeError::Api(format!("Could not find session open price for {symbol}")),
            )?;

        self.price_at_utc_midnight_cache
            .set(cache_key, price_at_utc_midnight)
            .await;
        Ok(price_at_utc_midnight)
    }
}

/// Caps limit and returns `KuCoin` candles `startAt` / `endAt` for one request.
fn kucoin_klines_time_range(limit: u16, canonical: &str) -> Result<(u64, u64), ExchangeError> {
    let limit = limit.min(KUCOIN_KLINES_MAX);
    let interval_secs = canonical_interval_secs(canonical)?;
    let end_at = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .expect("time before UNIX_EPOCH")
        .as_secs();
    Ok(kucoin_candle_time_range(limit, interval_secs, end_at))
}

impl Default for KucoinClient {
    fn default() -> Self {
        Self::new()
    }
}
