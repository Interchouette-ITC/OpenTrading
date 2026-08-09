// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Bitunix perpetual futures public API client (REST only).

use crate::{
    Cache, Candle, ExchangeError, MarketDataClient, MarketType, PerpetualMarketInfo, RateLimiter,
    Ticker24h, TickerBySymbol, TickerExtended, Trade,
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

const BITUNIX_FUTURES_BASE: &str = "https://fapi.bitunix.com";
const PATH_TICKERS: &str = "/api/v1/futures/market/tickers";
const PATH_KLINE: &str = "/api/v1/futures/market/kline";
const PATH_TRADING_PAIRS: &str = "/api/v1/futures/market/trading_pairs";
const PATH_FUNDING_RATE: &str = "/api/v1/futures/market/funding_rate";
const BITUNIX_RATE_LIMIT: f64 = 8.0;
const BITUNIX_KLINES_MAX: u16 = 200;

pub struct BitunixPerpetualClient {
    client: Client,
    base_url: String,
    rate_limiter: Arc<RateLimiter>,
    ticker_cache: Arc<Cache<String, Vec<Ticker24h>>>,
    symbols_cache: Arc<Cache<(), Vec<String>>>,
    price_at_utc_midnight_cache: Arc<Cache<String, f64>>,
    retry_config: RetryConfig,
}

#[derive(Deserialize)]
struct BitunixFuturesResponse<T> {
    code: i32,
    msg: String,
    data: Option<T>,
}

#[derive(Deserialize)]
struct BitunixFuturesTicker {
    symbol: String,
    #[serde(rename = "markPrice")]
    mark_price: Option<String>,
    #[serde(rename = "lastPrice")]
    last_price: Option<String>,
    open: Option<String>,
    last: Option<String>,
    #[serde(rename = "quoteVol")]
    quote_vol: Option<String>,
    #[serde(rename = "baseVol")]
    base_vol: Option<String>,
    high: Option<String>,
    low: Option<String>,
}

#[derive(Deserialize)]
struct BitunixFuturesKline {
    open: serde_json::Value,
    high: serde_json::Value,
    low: serde_json::Value,
    close: serde_json::Value,
    #[serde(rename = "baseVol")]
    base_vol: Option<String>,
    time: serde_json::Value,
}

#[derive(Deserialize)]
struct BitunixTradingPair {
    symbol: String,
    quote: String,
    #[serde(rename = "symbolStatus")]
    symbol_status: Option<String>,
}

#[derive(Deserialize)]
struct BitunixFundingRate {
    #[serde(rename = "markPrice")]
    mark_price: Option<String>,
    #[serde(rename = "indexPrice")]
    index_price: Option<String>,
    #[serde(rename = "fundingRate")]
    funding_rate: Option<String>,
    #[serde(rename = "nextFundingTime")]
    next_funding_time: Option<String>,
    #[serde(rename = "fundingInterval")]
    funding_interval: Option<i32>,
}

impl BitunixPerpetualClient {
    #[must_use]
    pub fn new() -> Self {
        Self::with_base(BITUNIX_FUTURES_BASE.to_string())
    }

    #[must_use]
    pub fn with_base(base_url: String) -> Self {
        Self::with_base_and_retry(base_url, RetryConfig::default())
    }

    /// Feed task client: no REST retries on subscribe-time UTC midnight fetches.
    #[must_use]
    pub fn for_feed() -> Self {
        Self::with_base_and_retry(
            BITUNIX_FUTURES_BASE.to_string(),
            RetryConfig::single_attempt(),
        )
    }

    #[must_use]
    fn with_base_and_retry(base_url: String, retry_config: RetryConfig) -> Self {
        Self {
            client: Client::new(),
            base_url,
            rate_limiter: Arc::new(RateLimiter::new(
                DEFAULT_RATE_LIMIT_CAPACITY,
                BITUNIX_RATE_LIMIT,
            )),
            ticker_cache: Arc::new(Cache::new(CACHE_TTL_TICKER)),
            symbols_cache: Arc::new(Cache::new(CACHE_TTL_SYMBOLS)),
            price_at_utc_midnight_cache: Arc::new(Cache::new(CACHE_TTL_UTC_MIDNIGHT_PRICE)),
            retry_config,
        }
    }

    fn check_code(code: i32, msg: &str) -> Result<(), ExchangeError> {
        if code == 0 {
            Ok(())
        } else {
            Err(ExchangeError::Api(format!("Bitunix futures {code}: {msg}")))
        }
    }

    fn wire_symbol(symbol: &str) -> String {
        symbol.trim().to_uppercase()
    }

    fn parse_f64_value(value: &serde_json::Value) -> Option<f64> {
        match value {
            serde_json::Value::Number(number) => number.as_f64().filter(|v| v.is_finite()),
            serde_json::Value::String(text) => {
                let trimmed = text.trim();
                if trimmed.is_empty() {
                    None
                } else {
                    trimmed.parse().ok().filter(|v: &f64| v.is_finite())
                }
            }
            _ => None,
        }
    }

    fn parse_opt_str(value: &str) -> Option<f64> {
        let trimmed = value.trim();
        if trimmed.is_empty() {
            None
        } else {
            trimmed.parse().ok().filter(|v: &f64| v.is_finite())
        }
    }

    fn canonical_to_bitunix_interval(interval: &str) -> Result<&'static str, ExchangeError> {
        match parse_canonical_interval(interval) {
            "1m" => Ok("1m"),
            "5m" => Ok("5m"),
            "15m" => Ok("15m"),
            "30m" => Ok("30m"),
            "1h" => Ok("1h"),
            "2h" => Ok("2h"),
            "4h" => Ok("4h"),
            "6h" => Ok("6h"),
            "8h" => Ok("8h"),
            "12h" => Ok("12h"),
            "1d" => Ok("1d"),
            "1w" => Ok("1w"),
            "1M" => Ok("1M"),
            "3m" | "3M" => Err(ExchangeError::Api(format!(
                "Bitunix perpetual interval {interval} requires aggregation"
            ))),
            other => Err(ExchangeError::Api(format!(
                "unsupported Bitunix perpetual interval: {other}"
            ))),
        }
    }

    fn wire_ms_to_i64(value: &serde_json::Value) -> Option<i64> {
        match value {
            serde_json::Value::Number(number) => number
                .as_i64()
                .or_else(|| number.as_u64().and_then(|v| i64::try_from(v).ok())),
            serde_json::Value::String(text) => text.trim().parse().ok(),
            _ => None,
        }
    }

    fn ticker_to_normalized(t: &BitunixFuturesTicker) -> Ticker24h {
        let last_price = t
            .last_price
            .as_deref()
            .or(t.last.as_deref())
            .or(t.mark_price.as_deref())
            .and_then(Self::parse_opt_str)
            .unwrap_or(0.0);
        let volume = t
            .base_vol
            .as_deref()
            .and_then(Self::parse_opt_str)
            .unwrap_or(0.0);
        let rolling_24h_open = t.open.as_deref().and_then(Self::parse_opt_str);
        Ticker24h {
            symbol: t.symbol.to_uppercase(),
            last_price,
            last_price_display: t
                .last_price
                .clone()
                .or_else(|| t.last.clone())
                .or_else(|| t.mark_price.clone()),
            volume,
            price_at_utc_midnight: None,
            bid_price: None,
            ask_price: None,
            extended: Some(TickerExtended {
                high_24h: t.high.as_deref().and_then(Self::parse_opt_str),
                low_24h: t.low.as_deref().and_then(Self::parse_opt_str),
                weighted_avg_price: None,
                prev_day_close: None,
                quote_volume: t.quote_vol.as_deref().and_then(Self::parse_opt_str),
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

    async fn get_json<T: serde::de::DeserializeOwned>(
        &self,
        path: &str,
        query: &[(&str, String)],
    ) -> Result<T, ExchangeError> {
        self.rate_limiter.acquire().await;
        let url = format!("{}{path}", self.base_url);
        let client = self.client.clone();
        let path_owned = path.to_string();
        retry_with_backoff(&self.retry_config, || {
            let url = url.clone();
            let client = client.clone();
            let query = query.to_vec();
            let path_owned = path_owned.clone();
            async move {
                let res = client.get(&url).query(&query).send().await?;
                if !res.status().is_success() {
                    let status = res.status();
                    let body = res.text().await.unwrap_or_default();
                    return Err(ExchangeError::Api(format!(
                        "Bitunix GET {path_owned} {status}: {}",
                        body.lines().next().unwrap_or("")
                    )));
                }
                let body_text = res.text().await?;
                let out: BitunixFuturesResponse<T> =
                    parse_json_api_body(&body_text, "Bitunix futures")?;
                Self::check_code(out.code, &out.msg)?;
                out.data.ok_or_else(|| {
                    ExchangeError::Api(format!(
                        "Bitunix futures: response missing data (code={}, msg={})",
                        out.code, out.msg
                    ))
                })
            }
        })
        .await
    }

    async fn fetch_klines_direct(
        &self,
        symbol: &str,
        interval: &str,
        limit: u16,
    ) -> Result<Vec<Candle>, ExchangeError> {
        let wire = Self::wire_symbol(symbol);
        let wire_interval = Self::canonical_to_bitunix_interval(interval)?;
        let limit = limit.clamp(1, BITUNIX_KLINES_MAX);
        let rows: Vec<BitunixFuturesKline> = self
            .get_json(
                PATH_KLINE,
                &[
                    ("symbol", wire),
                    ("interval", wire_interval.to_string()),
                    ("limit", limit.to_string()),
                ],
            )
            .await?;
        let mut candles: Vec<Candle> = rows
            .into_iter()
            .filter_map(|row| {
                let open_time_ms = Self::wire_ms_to_i64(&row.time)?;
                Some(Candle {
                    open_time: open_time_ms,
                    open: Self::parse_f64_value(&row.open)?,
                    high: Self::parse_f64_value(&row.high)?,
                    low: Self::parse_f64_value(&row.low)?,
                    close: Self::parse_f64_value(&row.close)?,
                    volume: row
                        .base_vol
                        .as_deref()
                        .and_then(Self::parse_opt_str)
                        .unwrap_or(0.0),
                })
            })
            .collect();
        candles.sort_by_key(|c| c.open_time);
        Ok(candles)
    }

    async fn fetch_klines_aggregated(
        &self,
        symbol: &str,
        base_interval: &str,
        limit: u16,
        group_size: usize,
    ) -> Result<Vec<Candle>, ExchangeError> {
        const OHLC_AGGREGATE_FETCH_LIMIT: usize = 500;
        let fetch_limit = usize::from(limit)
            .saturating_mul(group_size)
            .min(OHLC_AGGREGATE_FETCH_LIMIT);
        let fetch_limit_u16 =
            u16::try_from(fetch_limit.min(usize::from(u16::MAX))).unwrap_or(u16::MAX);
        let mut raw = self
            .fetch_klines_direct(symbol, base_interval, fetch_limit_u16)
            .await?;
        raw.sort_by_key(|c| c.open_time);
        let mut aggregated = aggregate_ohlc(raw, group_size);
        if aggregated.len() > usize::from(limit) {
            let start = aggregated.len() - usize::from(limit);
            aggregated = aggregated.split_off(start);
        }
        Ok(aggregated)
    }

    /// UTC midnight reference from the daily candle open.
    ///
    /// # Errors
    ///
    /// Returns `ExchangeError` when the daily candle is missing.
    pub async fn get_price_at_utc_midnight(&self, symbol: &str) -> Result<f64, ExchangeError> {
        if let Some(cached) = self
            .price_at_utc_midnight_cache
            .get(&symbol.trim().to_uppercase())
            .await
        {
            return Ok(cached);
        }
        let mut candles = self.fetch_klines_direct(symbol, "1d", 2).await?;
        candles.sort_by_key(|c| c.open_time);
        let session_open_ms = i64::try_from(crate::session_open_timestamp_utc_secs())
            .unwrap_or(i64::MAX)
            .saturating_mul(MS_PER_SEC);
        let candle = candles
            .iter()
            .filter(|c| c.open_time <= session_open_ms)
            .max_by_key(|c| c.open_time)
            .or_else(|| candles.first());
        let price = candle
            .map(|c| c.open)
            .filter(|v| v.is_finite() && *v > 0.0)
            .ok_or_else(|| {
                ExchangeError::Api(format!(
                    "Bitunix perpetual: no daily open for {}",
                    symbol.trim().to_uppercase()
                ))
            })?;
        self.price_at_utc_midnight_cache
            .set(symbol.trim().to_uppercase(), price)
            .await;
        Ok(price)
    }
}

impl Default for BitunixPerpetualClient {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait::async_trait]
impl TickerBySymbol for BitunixPerpetualClient {
    async fn ticker_for_symbol(&self, symbol: &str) -> Result<Ticker24h, ExchangeError> {
        let wire = Self::wire_symbol(symbol);
        let rows: Vec<BitunixFuturesTicker> =
            self.get_json(PATH_TICKERS, &[("symbols", wire)]).await?;
        let ticker = rows.into_iter().next().ok_or_else(|| {
            ExchangeError::Api(format!("Bitunix perpetual: no ticker for {symbol}"))
        })?;
        let mut out = Self::ticker_to_normalized(&ticker);
        out.price_at_utc_midnight = self.get_price_at_utc_midnight(symbol).await.ok();
        Ok(out)
    }

    async fn fetch_usdt_symbols(&self) -> Result<Vec<String>, ExchangeError> {
        if let Some(cached) = self.symbols_cache.get(&()).await {
            return Ok(cached);
        }
        let rows: Vec<BitunixTradingPair> = self.get_json(PATH_TRADING_PAIRS, &[]).await?;
        let symbols: Vec<String> = rows
            .into_iter()
            .filter(|row| {
                row.quote.eq_ignore_ascii_case("USDT")
                    && row
                        .symbol_status
                        .as_deref()
                        .is_none_or(|s| s.eq_ignore_ascii_case("OPEN"))
            })
            .map(|row| row.symbol.to_uppercase())
            .collect();
        self.symbols_cache.set((), symbols.clone()).await;
        Ok(symbols)
    }

    async fn fetch_ticker_24h_all(&self) -> Result<Vec<Ticker24h>, ExchangeError> {
        if let Some(cached) = self.ticker_cache.get(&"all".to_string()).await {
            return Ok(cached);
        }
        let rows: Vec<BitunixFuturesTicker> = self.get_json(PATH_TICKERS, &[]).await?;
        let out: Vec<Ticker24h> = rows.iter().map(Self::ticker_to_normalized).collect();
        self.ticker_cache.set("all".to_string(), out.clone()).await;
        Ok(out)
    }

    async fn fetch_klines(
        &self,
        symbol: &str,
        interval: &str,
        limit: u16,
    ) -> Result<Vec<Candle>, ExchangeError> {
        let parsed = parse_canonical_interval(interval);
        match parsed {
            "3m" => self.fetch_klines_aggregated(symbol, "1m", limit, 3).await,
            "3M" => self.fetch_klines_aggregated(symbol, "1d", limit, 90).await,
            _ => self.fetch_klines_direct(symbol, interval, limit).await,
        }
    }
}

#[async_trait::async_trait]
impl MarketDataClient for BitunixPerpetualClient {
    fn default_market_type(&self) -> MarketType {
        MarketType::Perpetual
    }

    async fn fetch_recent_trades(
        &self,
        _symbol: &str,
        _limit: u16,
    ) -> Result<Vec<Trade>, ExchangeError> {
        Err(ExchangeError::Unsupported(
            "Bitunix perpetual public REST trades not available".to_string(),
        ))
    }

    async fn fetch_perpetual_info(
        &self,
        symbol: &str,
    ) -> Result<Option<PerpetualMarketInfo>, ExchangeError> {
        let wire = Self::wire_symbol(symbol);
        let funding: BitunixFundingRate = self
            .get_json(PATH_FUNDING_RATE, &[("symbol", wire)])
            .await?;
        let mut info = PerpetualMarketInfo {
            funding_rate: funding
                .funding_rate
                .as_deref()
                .and_then(Self::parse_opt_str),
            predicted_funding: None,
            open_interest: None,
            open_interest_delta: None,
            mark_price: funding.mark_price.as_deref().and_then(Self::parse_opt_str),
            index_price: funding.index_price.as_deref().and_then(Self::parse_opt_str),
            basis: None,
            long_short_ratio: None,
            liquidation_statistics: None,
            exchange_specific: exchange_specific_from_funding(&funding),
        };
        info.compute_basis();
        Ok(Some(info))
    }
}

fn exchange_specific_from_funding(funding: &BitunixFundingRate) -> Option<serde_json::Value> {
    let mut map = serde_json::Map::new();
    if let Some(value) = funding
        .next_funding_time
        .as_deref()
        .and_then(|s| s.parse::<i64>().ok())
    {
        map.insert(
            "next_funding_time".to_string(),
            serde_json::Value::from(value),
        );
    }
    if let Some(value) = funding.funding_interval {
        map.insert(
            "funding_interval".to_string(),
            serde_json::Value::from(value),
        );
    }
    if map.is_empty() {
        None
    } else {
        Some(serde_json::Value::Object(map))
    }
}

fn aggregate_ohlc(candles: Vec<Candle>, group_size: usize) -> Vec<Candle> {
    if group_size <= 1 {
        return candles;
    }
    candles
        .chunks(group_size)
        .filter_map(|chunk| {
            let first = chunk.first()?;
            let last = chunk.last()?;
            let high = chunk
                .iter()
                .map(|c| c.high)
                .filter(|v| v.is_finite())
                .fold(f64::NEG_INFINITY, f64::max);
            let low = chunk
                .iter()
                .map(|c| c.low)
                .filter(|v| v.is_finite())
                .fold(f64::INFINITY, f64::min);
            let volume: f64 = chunk.iter().map(|c| c.volume).sum();
            Some(Candle {
                open_time: first.open_time,
                open: first.open,
                high: if high.is_finite() { high } else { first.high },
                low: if low.is_finite() { low } else { first.low },
                close: last.close,
                volume,
            })
        })
        .collect()
}
