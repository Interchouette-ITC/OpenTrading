// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Coinbase Exchange API client. Symbol is BASE+QUOTE from frontend (e.g. ETHUSDT, ETHUSDC).

use crate::{
    Candle, ExchangeError, MarketDataClient, MarketType, PerpetualMarketInfo, RateLimiter,
    Ticker24h, TickerBySymbol, Trade,
    cache::Cache,
    constants::{CACHE_TTL_UTC_MIDNIGHT_PRICE, DEFAULT_RATE_LIMIT_CAPACITY, MS_PER_SEC},
    http::get_with_retry,
    interval::{canonical_to_coinbase_seconds, parse_canonical_interval},
    retry::{RetryConfig, retry_with_backoff},
    util::parse_json_api_body,
};
use reqwest::Client;
use serde::Deserialize;
use std::sync::Arc;

const COINBASE_BASE: &str = "https://api.exchange.coinbase.com";
const COINBASE_CANDLES_BASE: &str = "https://api.coinbase.com";
const PATH_PRODUCT_CANDLES: &str = "/api/v3/brokerage/market/products";
const COINBASE_RATE_LIMIT: f64 = 5.0;
const COINBASE_KLINES_MAX: u16 = 350;

pub struct CoinbaseClient {
    client: Client,
    base_url: String,
    rate_limiter: Arc<RateLimiter>,
    price_at_utc_midnight_cache: Arc<Cache<String, f64>>,
    retry_config: RetryConfig,
}

#[derive(Deserialize)]
struct ProductStats {
    open: String,
    high: String,
    low: String,
    last: String,
    volume: String,
}

#[derive(Deserialize)]
struct Product {
    /// Omitted from deserialize; symbol is built from base + quote.
    #[serde(skip, default)]
    _product_id: Option<String>,
    #[serde(rename = "base_currency")]
    base: String,
    #[serde(rename = "quote_currency")]
    quote: String,
    status: Option<String>,
}

impl CoinbaseClient {
    #[must_use]
    pub fn new() -> Self {
        Self::with_base(COINBASE_BASE.to_string())
    }

    #[must_use]
    pub fn with_base(base_url: String) -> Self {
        let client = Client::builder()
            .user_agent("OpenTrading/1.0")
            .build()
            .unwrap_or_else(|_| Client::new());
        Self {
            client,
            base_url,
            rate_limiter: Arc::new(RateLimiter::new(
                DEFAULT_RATE_LIMIT_CAPACITY,
                COINBASE_RATE_LIMIT,
            )),
            price_at_utc_midnight_cache: Arc::new(Cache::new(CACHE_TTL_UTC_MIDNIGHT_PRICE)),
            retry_config: RetryConfig::default(),
        }
    }

    /// Fetch 24h ticker stats for one symbol (BASE+QUOTE).
    ///
    /// # Errors
    /// Returns `ExchangeError` on invalid symbol, HTTP failure, or invalid JSON.
    pub async fn ticker_24h(&self, symbol: &str) -> Result<Ticker24h, ExchangeError> {
        let product_id = crate::symbol_to_product_id(symbol).ok_or_else(|| {
            ExchangeError::Api(format!("Invalid symbol (need BASE+QUOTE): {symbol}"))
        })?;
        let url = format!("{}/products/{}/stats", self.base_url, product_id);
        let res = get_with_retry(
            &self.client,
            &url,
            &self.rate_limiter,
            &self.retry_config,
            "Coinbase stats",
        )
        .await?;
        let body_text = res.text().await?;
        let stats: ProductStats = parse_json_api_body(&body_text, "Coinbase stats")?;

        let last_price: f64 = stats.last.parse().unwrap_or(0.0);
        let volume: f64 = stats.volume.parse().unwrap_or(0.0);
        let symbol_normalized = symbol.trim().to_uppercase();

        // Quote volume: API only gives base volume; approximate as base_volume * last_price.
        let quote_volume = (volume * last_price)
            .is_finite()
            .then_some(volume * last_price);

        // Parse high/low from stats (best effort)
        let high_24h = stats.high.parse().ok();
        let low_24h = stats.low.parse().ok();
        let rolling_24h_open = stats.open.parse().ok();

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

        // Return ticker with temporary values - will be recalculated in ticker_for_symbol
        Ok(Ticker24h {
            symbol: symbol_normalized,
            last_price,
            last_price_display: Some(stats.last),
            volume,
            price_at_utc_midnight: None,
            bid_price: None,
            ask_price: None,
            extended: Some(extended),
        })
    }

    /// Get price at session open (00:00 UTC). Not rolling 24h ago.
    /// Uses cache; key includes session timestamp so it resets at each session.
    ///
    /// # Errors
    /// Returns `ExchangeError` if klines fail or no session open price is found.
    pub async fn get_price_at_utc_midnight(&self, symbol: &str) -> Result<f64, ExchangeError> {
        let session_open_secs = crate::session_open_timestamp_utc_secs();
        let session_open_ms = session_open_secs * (MS_PER_SEC as u64);
        let session_open_ms_i64 = session_open_ms.try_into().unwrap_or(i64::MAX);
        crate::common::utc_midnight::price_at_utc_midnight(
            &self.price_at_utc_midnight_cache,
            symbol,
            session_open_ms_i64,
            || self.klines(symbol, "3600", 48),
            &format!("No hourly candles found for {symbol}"),
            &format!("Could not find session open price for {symbol}"),
        )
        .await
    }

    /// Map toolbar interval to (`seconds_str`, seconds) for Coinbase API.
    fn normalize_interval(interval: &str) -> Result<(&'static str, u64), ExchangeError> {
        canonical_to_coinbase_seconds(parse_canonical_interval(interval))
    }

    fn candles_granularity(interval_secs: &str) -> Option<&'static str> {
        match interval_secs {
            "60" => Some("ONE_MINUTE"),
            "300" => Some("FIVE_MINUTE"),
            "900" => Some("FIFTEEN_MINUTE"),
            "1800" => Some("THIRTY_MINUTE"),
            "3600" => Some("ONE_HOUR"),
            "7200" => Some("TWO_HOUR"),
            "14400" => Some("FOUR_HOUR"),
            "21600" => Some("SIX_HOUR"),
            "86400" => Some("ONE_DAY"),
            _ => None, // API has no 12h (43200) granularity
        }
    }

    /// Fetches OHLC candles. Interval accepts common names (1d, 1h, 1m, etc.) or seconds string.
    /// Coinbase API allows at most `COINBASE_KLINES_MAX` candles per request; larger limits are capped.
    ///
    /// # Panics
    /// Panics if system time is before `UNIX_EPOCH`.
    ///
    /// # Errors
    /// Returns `ExchangeError` on invalid symbol, HTTP failure, or invalid JSON.
    pub async fn klines(
        &self,
        symbol: &str,
        interval: &str,
        limit: u16,
    ) -> Result<Vec<Candle>, ExchangeError> {
        #[derive(Deserialize)]
        struct W {
            start: String,
            low: String,
            high: String,
            open: String,
            close: String,
            volume: String,
        }
        #[derive(Deserialize)]
        struct R {
            candles: Vec<W>,
        }

        self.rate_limiter.acquire().await;
        let limit = limit.min(COINBASE_KLINES_MAX);
        let (interval_secs_str, interval_secs) = Self::normalize_interval(interval)?;

        let product_id = crate::symbol_to_product_id(symbol).ok_or_else(|| {
            ExchangeError::Api(format!("Invalid symbol (need BASE+QUOTE): {symbol}"))
        })?;

        let end_time = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .expect("time before UNIX_EPOCH")
            .as_secs();
        let start_time = end_time - (u64::from(limit) * interval_secs);

        let granularity = Self::candles_granularity(interval_secs_str).ok_or_else(|| {
            ExchangeError::Api(format!(
                "unsupported Coinbase candle granularity for interval {interval}"
            ))
        })?;

        let url = format!("{COINBASE_CANDLES_BASE}{PATH_PRODUCT_CANDLES}/{product_id}/candles");
        let client = self.client.clone();

        retry_with_backoff(&self.retry_config, || {
            let url = url.clone();
            let client = client.clone();
            let start_time_clone = start_time;
            let end_time_clone = end_time;
            async move {
                let start_s = start_time_clone.to_string();
                let end_s = end_time_clone.to_string();
                let granularity_s = granularity.to_string();
                let res = client
                    .get(&url)
                    .query(&[
                        ("start", &start_s),
                        ("end", &end_s),
                        ("granularity", &granularity_s),
                    ])
                    .send()
                    .await?;

                if !res.status().is_success() {
                    let status = res.status();
                    let body = res.text().await.unwrap_or_default();
                    let first_line = body.lines().next().unwrap_or("");
                    return Err(ExchangeError::Api(format!(
                        "Coinbase candles {status}: {first_line}"
                    )));
                }

                let body_text = res.text().await?;
                let r: R = parse_json_api_body(&body_text, "Coinbase candles")?;
                let candles = r
                    .candles
                    .into_iter()
                    .filter_map(|c| {
                        let open_time = c.start.parse::<i64>().ok()? * MS_PER_SEC;
                        let (low, high, open, close, volume) = (
                            c.low.parse::<f64>().ok()?,
                            c.high.parse::<f64>().ok()?,
                            c.open.parse::<f64>().ok()?,
                            c.close.parse::<f64>().ok()?,
                            c.volume.parse::<f64>().ok()?,
                        );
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
                Ok(candles)
            }
        })
        .await
    }
}

impl Default for CoinbaseClient {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait::async_trait]
impl TickerBySymbol for CoinbaseClient {
    async fn ticker_for_symbol(&self, symbol: &str) -> Result<Ticker24h, ExchangeError> {
        // Get current ticker data
        let mut ticker = self.ticker_24h(symbol).await?;

        // Fill price_at_utc_midnight (fixed UTC midnight, not rolling 24h)
        ticker.price_at_utc_midnight = self.get_price_at_utc_midnight(symbol).await.ok();

        Ok(ticker)
    }
    async fn fetch_usdt_symbols(&self) -> Result<Vec<String>, ExchangeError> {
        self.rate_limiter.acquire().await;
        let url = format!("{}/products", self.base_url);
        let res = self.client.get(&url).send().await?;
        if !res.status().is_success() {
            let status = res.status();
            let body = res.text().await.unwrap_or_default();
            return Err(ExchangeError::Api(format!(
                "Coinbase products {}: {}",
                status,
                body.lines().next().unwrap_or("")
            )));
        }
        let products: Vec<Product> = res.json().await?;
        let symbols: Vec<String> = products
            .into_iter()
            .filter(|p| matches!(p.status.as_deref(), None | Some("online")))
            .map(|p| format!("{}{}", p.base, p.quote))
            .collect();
        Ok(symbols)
    }
    async fn fetch_ticker_24h_all(&self) -> Result<Vec<Ticker24h>, ExchangeError> {
        Err(ExchangeError::Api("bulk ticker not supported".into()))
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
impl MarketDataClient for CoinbaseClient {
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
