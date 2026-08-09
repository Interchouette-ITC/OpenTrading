// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Bitunix spot public API client (REST only).

use crate::{
    Cache, Candle, ExchangeError, MarketDataClient, MarketType, PerpetualMarketInfo, RateLimiter,
    Ticker24h, TickerBySymbol, TickerExtended, Trade,
    constants::{
        CACHE_TTL_SYMBOLS, CACHE_TTL_UTC_MIDNIGHT_PRICE, DEFAULT_RATE_LIMIT_CAPACITY, MS_PER_SEC,
    },
    interval::parse_canonical_interval,
    retry::{RetryConfig, retry_with_backoff},
    util::parse_json_api_body,
};
use reqwest::Client;
use serde::Deserialize;
use std::collections::HashMap;
use std::sync::Arc;

const BITUNIX_SPOT_BASE: &str = "https://openapi.bitunix.com";
const PATH_COIN_PAIRS: &str = "/api/spot/v1/common/coin_pair/list";
const PATH_KLINE_HISTORY: &str = "/api/spot/v1/market/kline/history";
const PATH_LAST_PRICE: &str = "/api/spot/v1/market/last_price";
const BITUNIX_RATE_LIMIT: f64 = 8.0;
const BITUNIX_KLINES_MAX: u16 = 500;

#[derive(Clone)]
struct PairMeta {
    canonical: String,
    wire_symbol: String,
}

#[derive(Clone)]
struct PairsSnapshot {
    symbols: Vec<String>,
    by_canonical: HashMap<String, PairMeta>,
}

pub struct BitunixSpotClient {
    client: Client,
    base_url: String,
    rate_limiter: Arc<RateLimiter>,
    pairs_cache: Arc<Cache<(), PairsSnapshot>>,
    price_at_utc_midnight_cache: Arc<Cache<String, f64>>,
    retry_config: RetryConfig,
}

#[derive(Deserialize)]
struct BitunixSpotResponse<T> {
    code: String,
    msg: String,
    data: Option<T>,
}

#[derive(Deserialize)]
struct BitunixSpotPair {
    symbol: String,
    base: String,
    quote: String,
    #[serde(rename = "isOpen")]
    is_open: Option<serde_json::Value>,
}

#[derive(Deserialize)]
struct BitunixSpotKline {
    open: String,
    high: String,
    low: String,
    close: String,
    volume: Option<String>,
    ts: String,
}

impl BitunixSpotClient {
    #[must_use]
    pub fn new() -> Self {
        Self::with_base(BITUNIX_SPOT_BASE.to_string())
    }

    #[must_use]
    pub fn with_base(base_url: String) -> Self {
        Self {
            client: Client::new(),
            base_url,
            rate_limiter: Arc::new(RateLimiter::new(
                DEFAULT_RATE_LIMIT_CAPACITY,
                BITUNIX_RATE_LIMIT,
            )),
            pairs_cache: Arc::new(Cache::new(CACHE_TTL_SYMBOLS)),
            price_at_utc_midnight_cache: Arc::new(Cache::new(CACHE_TTL_UTC_MIDNIGHT_PRICE)),
            retry_config: RetryConfig::default(),
        }
    }

    fn check_code(code: &str, msg: &str) -> Result<(), ExchangeError> {
        if code == "0" {
            Ok(())
        } else {
            Err(ExchangeError::Api(format!("Bitunix spot {code}: {msg}")))
        }
    }

    fn parse_f64(text: &str) -> Option<f64> {
        let trimmed = text.trim();
        if trimmed.is_empty() {
            None
        } else {
            trimmed.parse().ok().filter(|v: &f64| v.is_finite())
        }
    }

    fn canonical_symbol(symbol: &str) -> String {
        symbol.trim().to_uppercase()
    }

    fn canonical_to_bitunix_interval(interval: &str) -> Result<&'static str, ExchangeError> {
        match parse_canonical_interval(interval) {
            "1m" => Ok("1"),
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
                "unsupported Bitunix spot interval: {interval}"
            ))),
            other => Err(ExchangeError::Api(format!(
                "unsupported Bitunix spot interval: {other}"
            ))),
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
                let out: BitunixSpotResponse<T> = parse_json_api_body(&body_text, "Bitunix spot")?;
                Self::check_code(&out.code, &out.msg)?;
                out.data.ok_or_else(|| {
                    ExchangeError::Api(format!(
                        "Bitunix spot: response missing data (code={}, msg={})",
                        out.code, out.msg
                    ))
                })
            }
        })
        .await
    }

    async fn load_pairs(&self) -> Result<PairsSnapshot, ExchangeError> {
        if let Some(cached) = self.pairs_cache.get(&()).await {
            return Ok(cached);
        }
        let rows: Vec<BitunixSpotPair> = self.get_json(PATH_COIN_PAIRS, &[]).await?;
        let mut symbols = Vec::new();
        let mut by_canonical = HashMap::new();
        for row in rows {
            if !row.quote.eq_ignore_ascii_case("USDT") {
                continue;
            }
            let open = row.is_open.as_ref().and_then(|v| match v {
                serde_json::Value::Number(number) => number.as_i64(),
                serde_json::Value::String(text) => text.parse().ok(),
                _ => None,
            });
            if open == Some(0) {
                continue;
            }
            let canonical = if row.symbol.trim().is_empty() {
                format!("{}{}", row.base.to_uppercase(), row.quote.to_uppercase())
            } else {
                row.symbol.trim().to_uppercase()
            };
            let wire_symbol = row.symbol.trim().to_lowercase();
            if by_canonical.contains_key(&canonical) {
                continue;
            }
            symbols.push(canonical.clone());
            by_canonical.insert(
                canonical.clone(),
                PairMeta {
                    canonical,
                    wire_symbol,
                },
            );
        }
        symbols.sort();
        let snapshot = PairsSnapshot {
            symbols,
            by_canonical,
        };
        self.pairs_cache.set((), snapshot.clone()).await;
        Ok(snapshot)
    }

    async fn pair_for_symbol(&self, symbol: &str) -> Result<PairMeta, ExchangeError> {
        let canonical = Self::canonical_symbol(symbol);
        let snapshot = self.load_pairs().await?;
        snapshot
            .by_canonical
            .get(&canonical)
            .cloned()
            .ok_or_else(|| ExchangeError::Api(format!("Bitunix spot: unknown symbol {symbol}")))
    }

    async fn fetch_klines_direct(
        &self,
        symbol: &str,
        interval: &str,
        limit: u16,
    ) -> Result<Vec<Candle>, ExchangeError> {
        let pair = self.pair_for_symbol(symbol).await?;
        let wire_interval = Self::canonical_to_bitunix_interval(interval)?;
        let limit = limit.clamp(1, BITUNIX_KLINES_MAX);
        let rows: Vec<BitunixSpotKline> = self
            .get_json(
                PATH_KLINE_HISTORY,
                &[
                    ("symbol", pair.wire_symbol),
                    ("interval", wire_interval.to_string()),
                    ("limit", limit.to_string()),
                ],
            )
            .await?;
        let mut candles: Vec<Candle> = rows
            .into_iter()
            .filter_map(|row| {
                let open_time_ms = parse_iso8601_unix_ms(&row.ts)?;
                Some(Candle {
                    open_time: open_time_ms,
                    open: Self::parse_f64(&row.open)?,
                    high: Self::parse_f64(&row.high)?,
                    low: Self::parse_f64(&row.low)?,
                    close: Self::parse_f64(&row.close)?,
                    volume: row
                        .volume
                        .as_deref()
                        .and_then(Self::parse_f64)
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

    async fn rolling_24h_stats(&self, symbol: &str) -> Result<Ticker24h, ExchangeError> {
        let pair = self.pair_for_symbol(symbol).await?;
        let candles = self.fetch_klines_direct(symbol, "1h", 24).await?;
        let last_price_text: String = self
            .get_json(PATH_LAST_PRICE, &[("symbol", pair.wire_symbol.clone())])
            .await?;
        let last_price = Self::parse_f64(&last_price_text).unwrap_or(0.0);
        let mut high = f64::NEG_INFINITY;
        let mut low = f64::INFINITY;
        let mut volume = 0.0;
        let mut rolling_open = None;
        for candle in &candles {
            if candle.high.is_finite() {
                high = high.max(candle.high);
            }
            if candle.low.is_finite() {
                low = low.min(candle.low);
            }
            volume += candle.volume;
        }
        if let Some(first) = candles.first() {
            rolling_open = Some(first.open);
        }
        let high_24h = high.is_finite().then_some(high);
        let low_24h = low.is_finite().then_some(low);
        Ok(Ticker24h {
            symbol: pair.canonical,
            last_price,
            last_price_display: Some(last_price_text),
            volume,
            price_at_utc_midnight: None,
            bid_price: None,
            ask_price: None,
            extended: Some(TickerExtended {
                high_24h,
                low_24h,
                weighted_avg_price: None,
                prev_day_close: None,
                quote_volume: None,
                num_trades: None,
                stats_open_time: None,
                stats_close_time: None,
                first_trade_id: None,
                last_trade_id: None,
                last_trade_qty: None,
                rolling_24h_open: rolling_open,
            }),
        })
    }

    /// UTC midnight reference from the daily candle open.
    ///
    /// # Errors
    ///
    /// Returns `ExchangeError` when the daily candle is missing.
    pub async fn get_price_at_utc_midnight(&self, symbol: &str) -> Result<f64, ExchangeError> {
        let canonical = Self::canonical_symbol(symbol);
        if let Some(cached) = self.price_at_utc_midnight_cache.get(&canonical).await {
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
                ExchangeError::Api(format!("Bitunix spot: no daily open for {canonical}"))
            })?;
        self.price_at_utc_midnight_cache.set(canonical, price).await;
        Ok(price)
    }
}

impl Default for BitunixSpotClient {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait::async_trait]
impl TickerBySymbol for BitunixSpotClient {
    async fn ticker_for_symbol(&self, symbol: &str) -> Result<Ticker24h, ExchangeError> {
        let mut out = self.rolling_24h_stats(symbol).await?;
        out.price_at_utc_midnight = self.get_price_at_utc_midnight(symbol).await.ok();
        Ok(out)
    }

    async fn fetch_usdt_symbols(&self) -> Result<Vec<String>, ExchangeError> {
        Ok(self.load_pairs().await?.symbols)
    }

    async fn fetch_ticker_24h_all(&self) -> Result<Vec<Ticker24h>, ExchangeError> {
        let snapshot = self.load_pairs().await?;
        let mut out = Vec::with_capacity(snapshot.symbols.len());
        for symbol in &snapshot.symbols {
            match self.ticker_for_symbol(symbol).await {
                Ok(ticker) => out.push(ticker),
                Err(error) => {
                    tracing::warn!(symbol = %symbol, error = %error, "Bitunix spot: ticker fetch failed");
                }
            }
        }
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
            "8h" => Err(ExchangeError::Api(format!(
                "unsupported Bitunix spot interval: {parsed}"
            ))),
            "3M" => self.fetch_klines_aggregated(symbol, "1M", limit, 3).await,
            _ => self.fetch_klines_direct(symbol, interval, limit).await,
        }
    }
}

#[async_trait::async_trait]
impl MarketDataClient for BitunixSpotClient {
    fn default_market_type(&self) -> MarketType {
        MarketType::Spot
    }

    async fn fetch_recent_trades(
        &self,
        _symbol: &str,
        _limit: u16,
    ) -> Result<Vec<Trade>, ExchangeError> {
        Err(ExchangeError::Unsupported(
            "Bitunix spot public REST trades not available".to_string(),
        ))
    }

    async fn fetch_perpetual_info(
        &self,
        _symbol: &str,
    ) -> Result<Option<PerpetualMarketInfo>, ExchangeError> {
        Ok(None)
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

/// Parses `YYYY-MM-DDTHH:MM:SSZ` to Unix milliseconds (UTC).
fn parse_iso8601_unix_ms(value: &str) -> Option<i64> {
    let trimmed = value.trim();
    let (date_part, time_part) = trimmed.split_once('T')?;
    let time_part = time_part.strip_suffix('Z')?;
    let mut date_fields = date_part.split('-');
    let year: i32 = date_fields.next()?.parse().ok()?;
    let month: u32 = date_fields.next()?.parse().ok()?;
    let day: u32 = date_fields.next()?.parse().ok()?;
    let mut time_fields = time_part.split(':');
    let hour: u32 = time_fields.next()?.parse().ok()?;
    let minute: u32 = time_fields.next()?.parse().ok()?;
    let second: u32 = time_fields.next()?.parse().ok()?;
    let secs = civil_to_unix_secs(year, month, day, hour, minute, second)?;
    Some(secs.saturating_mul(MS_PER_SEC))
}

fn civil_to_unix_secs(
    year: i32,
    month: u32,
    day: u32,
    hour: u32,
    minute: u32,
    second: u32,
) -> Option<i64> {
    if !(1..=12).contains(&month) || day == 0 {
        return None;
    }
    let month = i32::try_from(month).ok()?;
    let day = i32::try_from(day).ok()?;
    let year_adj = if month <= 2 { year - 1 } else { year };
    let month_adj = if month <= 2 { month + 12 } else { month };
    let era = year_adj / 400;
    let yoe = year_adj - era * 400;
    let doy = (153 * (month_adj - 3) + 2) / 5 + day - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    let days = era * 146_097 + doe - 719_468;
    let secs = i64::from(days) * 86_400
        + i64::from(hour) * 3_600
        + i64::from(minute) * 60
        + i64::from(second);
    Some(secs)
}

#[cfg(test)]
mod tests {
    use super::{BitunixSpotPair, BitunixSpotResponse};

    #[test]
    fn error_response_with_null_data_deserializes() {
        let body = r#"{"code":"1","msg":"System Error","data":null,"success":false}"#;
        let out: BitunixSpotResponse<Vec<BitunixSpotPair>> =
            serde_json::from_str(body).expect("error envelope should parse");
        assert_eq!(out.code, "1");
        assert_eq!(out.msg, "System Error");
        assert!(out.data.is_none());
    }
}
