// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Hyperliquid perpetual futures public API client (info REST + symbol mapping).

use crate::{
    Cache, Candle, ExchangeError, MarketDataClient, MarketType, PerpetualMarketInfo, RateLimiter,
    Ticker24h, TickerBySymbol, TickerExtended, Trade, TradeSide,
    interval::canonical_to_hyperliquid_interval,
    retry::{RetryConfig, retry_with_backoff},
};
use reqwest::Client;
use serde::Deserialize;
use std::collections::HashMap;
use std::sync::Arc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use crate::constants::{DEFAULT_RATE_LIMIT_CAPACITY, MS_PER_SEC};

const HYPERLIQUID_INFO_URL: &str = "https://api.hyperliquid.xyz/info";
const HYPERLIQUID_RATE_LIMIT: f64 = 8.0;
const META_CACHE_TTL_SECS: u64 = 30;
const PREDICTED_FUNDING_CACHE_TTL_SECS: u64 = 30;
const HL_TRADES_MAX: u16 = 500;

/// Hyperliquid `candleSnapshot` wire intervals (API rejects others e.g. `6h`, `3M`).
const HYPERLIQUID_CANDLE_INTERVALS: &[&str] = &[
    "1m", "3m", "5m", "15m", "30m", "1h", "2h", "4h", "8h", "12h", "1d", "3d", "1w", "1M",
];

fn hyperliquid_candle_interval_supported(interval: &str) -> bool {
    HYPERLIQUID_CANDLE_INTERVALS.contains(&interval)
}

/// Wire coin name (e.g. `BTC`) to canonical symbol (`BTCUSD`).
#[must_use]
pub fn coin_to_canonical(coin: &str) -> String {
    format!("{}USD", coin.trim().to_uppercase())
}

/// Canonical symbol (`BTCUSD`) or bare coin (`BTC`) to Hyperliquid wire coin.
///
/// # Errors
///
/// Returns `ExchangeError::Api` when the symbol cannot be mapped to a perp coin.
pub fn canonical_to_coin(symbol: &str) -> Result<String, ExchangeError> {
    let upper = symbol.trim().to_uppercase();
    if upper.is_empty() {
        return Err(ExchangeError::Api("empty symbol".to_string()));
    }
    if upper.ends_with("USD") && upper.len() > 3 {
        return Ok(upper[..upper.len() - 3].to_string());
    }
    if !upper.contains('/') && !upper.starts_with('@') {
        return Ok(upper);
    }
    Err(ExchangeError::Api(format!(
        "unsupported Hyperliquid symbol: {symbol}"
    )))
}

pub struct HyperliquidClient {
    client: Client,
    info_url: String,
    rate_limiter: Arc<RateLimiter>,
    meta_cache: Arc<Cache<(), MetaSnapshot>>,
    predicted_funding_cache: Arc<Cache<(), PredictedFundingSnapshot>>,
    retry_config: RetryConfig,
}

#[derive(Clone, Default)]
struct PredictedFundingSnapshot {
    by_coin: HashMap<String, f64>,
}

#[derive(Clone)]
struct MetaSnapshot {
    coins: Vec<String>,
    contexts: HashMap<String, AssetCtxRest>,
}

#[derive(Debug, Clone, Deserialize)]
struct UniverseItem {
    name: String,
    #[serde(default)]
    is_delisted: bool,
}

#[derive(Debug, Clone, Deserialize)]
struct MetaResponse {
    universe: Vec<UniverseItem>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct AssetCtxRest {
    #[serde(default)]
    funding: Option<String>,
    #[serde(default)]
    open_interest: Option<String>,
    #[serde(default)]
    prev_day_px: Option<String>,
    #[serde(default)]
    day_ntl_vlm: Option<String>,
    #[serde(default)]
    day_base_vlm: Option<String>,
    #[serde(default)]
    premium: Option<String>,
    #[serde(default)]
    oracle_px: Option<String>,
    #[serde(default)]
    mark_px: Option<String>,
    #[serde(default)]
    mid_px: Option<String>,
    #[serde(default)]
    impact_pxs: Option<Vec<String>>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PredictedFundingVenue {
    #[serde(default)]
    funding_rate: Option<serde_json::Value>,
}

#[derive(Debug, Deserialize)]
struct TradeRow {
    side: String,
    px: String,
    sz: String,
    time: i64,
}

#[derive(Debug, Deserialize)]
struct CandleRow {
    t: i64,
    o: String,
    h: String,
    l: String,
    c: String,
    v: String,
}

impl HyperliquidClient {
    #[must_use]
    pub fn new() -> Self {
        Self::with_info_url(HYPERLIQUID_INFO_URL.to_string())
    }

    #[must_use]
    pub fn with_info_url(info_url: String) -> Self {
        Self {
            client: Client::new(),
            info_url,
            rate_limiter: Arc::new(RateLimiter::new(
                DEFAULT_RATE_LIMIT_CAPACITY,
                HYPERLIQUID_RATE_LIMIT,
            )),
            meta_cache: Arc::new(Cache::new(Duration::from_secs(META_CACHE_TTL_SECS))),
            predicted_funding_cache: Arc::new(Cache::new(Duration::from_secs(
                PREDICTED_FUNDING_CACHE_TTL_SECS,
            ))),
            retry_config: RetryConfig::default(),
        }
    }

    async fn post_info<T: serde::de::DeserializeOwned>(
        &self,
        body: serde_json::Value,
    ) -> Result<T, ExchangeError> {
        self.rate_limiter.acquire().await;
        let res = retry_with_backoff(&self.retry_config, || async {
            self.client
                .post(&self.info_url)
                .header("Content-Type", "application/json")
                .json(&body)
                .send()
                .await
                .map_err(ExchangeError::from)
        })
        .await?;
        if !res.status().is_success() {
            let status = res.status();
            let text = res.text().await.unwrap_or_default();
            return Err(ExchangeError::Api(format!(
                "Hyperliquid info {status}: {text}"
            )));
        }
        res.json().await.map_err(ExchangeError::from)
    }

    async fn load_meta(&self) -> Result<MetaSnapshot, ExchangeError> {
        if let Some(cached) = self.meta_cache.get(&()).await {
            return Ok(cached);
        }
        let response: (MetaResponse, Vec<AssetCtxRest>) = self
            .post_info(serde_json::json!({ "type": "metaAndAssetCtxs" }))
            .await?;
        let (meta, contexts) = response;
        let mut coins = Vec::new();
        let mut ctx_map = HashMap::new();
        for (idx, item) in meta.universe.iter().enumerate() {
            if item.is_delisted {
                continue;
            }
            let coin = item.name.clone();
            let canonical = coin_to_canonical(&coin);
            coins.push(canonical);
            if let Some(ctx) = contexts.get(idx) {
                ctx_map.insert(coin, ctx.clone());
            }
        }
        let snapshot = MetaSnapshot {
            coins,
            contexts: ctx_map,
        };
        self.meta_cache.set((), snapshot.clone()).await;
        Ok(snapshot)
    }

    fn ctx_for_symbol<'a>(
        snapshot: &'a MetaSnapshot,
        symbol: &str,
    ) -> Result<(String, &'a AssetCtxRest), ExchangeError> {
        let coin = canonical_to_coin(symbol)?;
        let ctx = snapshot
            .contexts
            .get(&coin)
            .ok_or_else(|| ExchangeError::Api(format!("Hyperliquid: unknown coin {coin}")))?;
        Ok((coin, ctx))
    }

    fn ticker_from_ctx(symbol: &str, ctx: &AssetCtxRest) -> Ticker24h {
        let last_price =
            parse_first_finite(&[ctx.mark_px.as_deref(), ctx.mid_px.as_deref()]).unwrap_or(0.0);
        let quote_volume = parse_opt_f64(ctx.day_ntl_vlm.as_deref()).unwrap_or(0.0);
        let base_volume = parse_opt_f64(ctx.day_base_vlm.as_deref()).unwrap_or(0.0);
        let price_at_utc_midnight = parse_opt_f64(ctx.prev_day_px.as_deref());
        let rolling_24h_open = price_at_utc_midnight;
        Ticker24h {
            symbol: symbol.trim().to_uppercase(),
            last_price,
            last_price_display: ctx.mark_px.clone().or_else(|| ctx.mid_px.clone()),
            volume: base_volume,
            price_at_utc_midnight,
            bid_price: None,
            ask_price: None,
            extended: Some(TickerExtended {
                high_24h: None,
                low_24h: None,
                weighted_avg_price: None,
                prev_day_close: price_at_utc_midnight,
                quote_volume: Some(quote_volume),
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

    fn high_low_from_candles(candles: &[Candle]) -> (Option<f64>, Option<f64>) {
        let mut high = f64::NEG_INFINITY;
        let mut low = f64::INFINITY;
        for candle in candles {
            if candle.high.is_finite() {
                high = high.max(candle.high);
            }
            if candle.low.is_finite() {
                low = low.min(candle.low);
            }
        }
        let high_24h = high.is_finite().then_some(high);
        let low_24h = low.is_finite().then_some(low);
        (high_24h, low_24h)
    }

    const fn apply_high_low(ticker: &mut Ticker24h, high_24h: Option<f64>, low_24h: Option<f64>) {
        let Some(extended) = ticker.extended.as_mut() else {
            return;
        };
        if high_24h.is_some() {
            extended.high_24h = high_24h;
        }
        if low_24h.is_some() {
            extended.low_24h = low_24h;
        }
    }

    fn perpetual_from_ctx(
        ctx: &AssetCtxRest,
        predicted_funding: Option<f64>,
    ) -> PerpetualMarketInfo {
        let mark_price = parse_opt_f64(ctx.mark_px.as_deref());
        let index_price = parse_opt_f64(ctx.oracle_px.as_deref());
        let mut info = PerpetualMarketInfo {
            funding_rate: parse_opt_f64(ctx.funding.as_deref()),
            predicted_funding,
            open_interest: parse_opt_f64(ctx.open_interest.as_deref()),
            open_interest_delta: None,
            mark_price,
            index_price,
            basis: None,
            long_short_ratio: None,
            liquidation_statistics: None,
            exchange_specific: exchange_specific_from_ctx(ctx),
        };
        info.compute_basis();
        info
    }

    async fn load_predicted_funding(&self) -> Result<PredictedFundingSnapshot, ExchangeError> {
        if let Some(cached) = self.predicted_funding_cache.get(&()).await {
            return Ok(cached);
        }
        let rows: Vec<(String, Vec<(String, PredictedFundingVenue)>)> = self
            .post_info(serde_json::json!({ "type": "predictedFundings" }))
            .await?;
        let mut by_coin = HashMap::new();
        for (coin, venues) in rows {
            if let Some(rate) = predicted_funding_from_venues(&venues) {
                by_coin.insert(coin, rate);
            }
        }
        let snapshot = PredictedFundingSnapshot { by_coin };
        self.predicted_funding_cache.set((), snapshot.clone()).await;
        Ok(snapshot)
    }

    /// UTC midnight reference from `prevDayPx` in meta snapshot.
    ///
    /// # Errors
    ///
    /// Returns `ExchangeError` when the symbol is unknown or `prevDayPx` is missing.
    pub async fn get_price_at_utc_midnight(&self, symbol: &str) -> Result<f64, ExchangeError> {
        let snapshot = self.load_meta().await?;
        let (_, ctx) = Self::ctx_for_symbol(&snapshot, symbol)?;
        parse_opt_f64(ctx.prev_day_px.as_deref())
            .ok_or_else(|| ExchangeError::Api(format!("Hyperliquid: no prevDayPx for {symbol}")))
    }
}

impl Default for HyperliquidClient {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait::async_trait]
impl TickerBySymbol for HyperliquidClient {
    async fn ticker_for_symbol(&self, symbol: &str) -> Result<Ticker24h, ExchangeError> {
        let snapshot = self.load_meta().await?;
        let canonical = if symbol.trim().to_uppercase().ends_with("USD") {
            symbol.trim().to_uppercase()
        } else {
            coin_to_canonical(symbol)
        };
        let (_, ctx) = Self::ctx_for_symbol(&snapshot, &canonical)?;
        let mut ticker = Self::ticker_from_ctx(&canonical, ctx);
        if let Ok(candles) = self.fetch_klines(&canonical, "1h", 24).await {
            let (high_24h, low_24h) = Self::high_low_from_candles(&candles);
            Self::apply_high_low(&mut ticker, high_24h, low_24h);
        }
        Ok(ticker)
    }

    async fn fetch_usdt_symbols(&self) -> Result<Vec<String>, ExchangeError> {
        let snapshot = self.load_meta().await?;
        Ok(snapshot.coins)
    }

    async fn fetch_ticker_24h_all(&self) -> Result<Vec<Ticker24h>, ExchangeError> {
        let snapshot = self.load_meta().await?;
        Ok(snapshot
            .coins
            .iter()
            .filter_map(|canonical| {
                let coin = canonical_to_coin(canonical).ok()?;
                let ctx = snapshot.contexts.get(&coin)?;
                Some(Self::ticker_from_ctx(canonical, ctx))
            })
            .collect())
    }

    async fn fetch_klines(
        &self,
        symbol: &str,
        interval: &str,
        limit: u16,
    ) -> Result<Vec<Candle>, ExchangeError> {
        let coin = canonical_to_coin(symbol)?;
        let hl_interval = canonical_to_hyperliquid_interval(interval)?;
        if !hyperliquid_candle_interval_supported(hl_interval) {
            return Err(ExchangeError::Api(format!(
                "unsupported Hyperliquid candle interval: {hl_interval}"
            )));
        }
        let limit = limit.clamp(1, 5000);
        let interval_ms = hyperliquid_interval_ms(hl_interval);
        let end_ms = now_millis();
        let start_ms = end_ms.saturating_sub(i64::from(limit) * interval_ms);
        let start_time = u64::try_from(start_ms.max(0)).unwrap_or(0);
        let end_time = u64::try_from(end_ms.max(0)).unwrap_or(0);
        let rows: Vec<CandleRow> = self
            .post_info(serde_json::json!({
                "type": "candleSnapshot",
                "req": {
                    "coin": coin,
                    "interval": hl_interval,
                    "startTime": start_time,
                    "endTime": end_time,
                }
            }))
            .await?;
        Ok(rows
            .into_iter()
            .filter_map(|row| {
                Some(Candle {
                    open_time: row.t,
                    open: parse_opt_f64(Some(row.o.as_str()))?,
                    high: parse_opt_f64(Some(row.h.as_str()))?,
                    low: parse_opt_f64(Some(row.l.as_str()))?,
                    close: parse_opt_f64(Some(row.c.as_str()))?,
                    volume: parse_opt_f64(Some(row.v.as_str()))?,
                })
            })
            .collect())
    }
}

#[async_trait::async_trait]
impl MarketDataClient for HyperliquidClient {
    fn default_market_type(&self) -> MarketType {
        MarketType::Perpetual
    }

    async fn fetch_recent_trades(
        &self,
        symbol: &str,
        limit: u16,
    ) -> Result<Vec<Trade>, ExchangeError> {
        let coin = canonical_to_coin(symbol)?;
        let rows: Vec<TradeRow> = self
            .post_info(serde_json::json!({ "type": "recentTrades", "coin": coin }))
            .await?;
        let limit = usize::from(limit.clamp(1, HL_TRADES_MAX));
        Ok(rows
            .into_iter()
            .take(limit)
            .filter_map(|row| {
                Some(Trade {
                    price: parse_opt_f64(Some(row.px.as_str()))?,
                    quantity: parse_opt_f64(Some(row.sz.as_str()))?,
                    side: if row.side.eq_ignore_ascii_case("B") {
                        TradeSide::Buy
                    } else {
                        TradeSide::Sell
                    },
                    timestamp_ms: row.time,
                })
            })
            .collect())
    }

    async fn fetch_perpetual_info(
        &self,
        symbol: &str,
    ) -> Result<Option<PerpetualMarketInfo>, ExchangeError> {
        let snapshot = self.load_meta().await?;
        let canonical = symbol.trim().to_uppercase();
        let (coin, ctx) = Self::ctx_for_symbol(&snapshot, &canonical)?;
        let predicted = self
            .load_predicted_funding()
            .await
            .ok()
            .and_then(|fundings| fundings.by_coin.get(&coin).copied());
        Ok(Some(Self::perpetual_from_ctx(ctx, predicted)))
    }
}

fn parse_opt_f64(value: Option<&str>) -> Option<f64> {
    let raw = value?.trim();
    if raw.is_empty() {
        return None;
    }
    let parsed = raw.parse::<f64>().ok()?;
    parsed.is_finite().then_some(parsed)
}

fn parse_first_finite(values: &[Option<&str>]) -> Option<f64> {
    values.iter().find_map(|v| parse_opt_f64(*v))
}

fn parse_json_f64(value: &serde_json::Value) -> Option<f64> {
    match value {
        serde_json::Value::Number(number) => number.as_f64().filter(|v| v.is_finite()),
        serde_json::Value::String(text) => parse_opt_f64(Some(text.as_str())),
        _ => None,
    }
}

fn predicted_funding_from_venues(venues: &[(String, PredictedFundingVenue)]) -> Option<f64> {
    for (venue, data) in venues {
        if venue.eq_ignore_ascii_case("HlPerp") {
            return data
                .funding_rate
                .as_ref()
                .and_then(parse_json_f64)
                .filter(|value| value.is_finite());
        }
    }
    venues.first().and_then(|(_, data)| {
        data.funding_rate
            .as_ref()
            .and_then(parse_json_f64)
            .filter(|value| value.is_finite())
    })
}

fn insert_json_str(
    map: &mut serde_json::Map<String, serde_json::Value>,
    key: &str,
    value: Option<&str>,
) {
    if let Some(parsed) = parse_opt_f64(value) {
        map.insert(key.to_string(), serde_json::Value::from(parsed));
    }
}

fn exchange_specific_from_ctx(ctx: &AssetCtxRest) -> Option<serde_json::Value> {
    let mut map = serde_json::Map::new();
    insert_json_str(&mut map, "premium", ctx.premium.as_deref());
    insert_json_str(&mut map, "midPx", ctx.mid_px.as_deref());
    insert_json_str(&mut map, "dayNtlVlm", ctx.day_ntl_vlm.as_deref());
    insert_json_str(&mut map, "dayBaseVlm", ctx.day_base_vlm.as_deref());
    insert_json_str(&mut map, "prevDayPx", ctx.prev_day_px.as_deref());
    if let Some(pxs) = ctx.impact_pxs.as_ref() {
        let values: Vec<serde_json::Value> = pxs
            .iter()
            .filter_map(|px| parse_opt_f64(Some(px.as_str())).map(serde_json::Value::from))
            .collect();
        if !values.is_empty() {
            map.insert("impactPxs".to_string(), serde_json::Value::Array(values));
        }
    }
    if map.is_empty() {
        None
    } else {
        Some(serde_json::Value::Object(map))
    }
}

fn now_millis() -> i64 {
    i64::try_from(
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or(Duration::ZERO)
            .as_millis(),
    )
    .unwrap_or(i64::MAX)
}

fn hyperliquid_interval_ms(interval: &str) -> i64 {
    match interval {
        "1m" => 60 * MS_PER_SEC,
        "3m" => 3 * 60 * MS_PER_SEC,
        "5m" => 5 * 60 * MS_PER_SEC,
        "15m" => 15 * 60 * MS_PER_SEC,
        "30m" => 30 * 60 * MS_PER_SEC,
        "1h" => 60 * 60 * MS_PER_SEC,
        "2h" => 2 * 60 * 60 * MS_PER_SEC,
        "4h" => 4 * 60 * 60 * MS_PER_SEC,
        "8h" => 8 * 60 * 60 * MS_PER_SEC,
        "12h" => 12 * 60 * 60 * MS_PER_SEC,
        "1d" => 24 * 60 * 60 * MS_PER_SEC,
        "3d" => 3 * 24 * 60 * 60 * MS_PER_SEC,
        "1w" => 7 * 24 * 60 * 60 * MS_PER_SEC,
        "1M" => 30 * 24 * 60 * 60 * MS_PER_SEC,
        other => {
            tracing::warn!(
                interval = other,
                "unknown Hyperliquid interval; defaulting to 1h"
            );
            60 * 60 * MS_PER_SEC
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{
        AssetCtxRest, HyperliquidClient, PredictedFundingVenue, canonical_to_coin,
        coin_to_canonical, exchange_specific_from_ctx, parse_json_f64,
        predicted_funding_from_venues,
    };
    use crate::Candle;

    #[test]
    fn predicted_funding_prefers_hl_perp_venue() {
        let venues = vec![
            (
                "BinPerp".to_string(),
                PredictedFundingVenue {
                    funding_rate: Some(serde_json::json!("0.0001")),
                },
            ),
            (
                "HlPerp".to_string(),
                PredictedFundingVenue {
                    funding_rate: Some(serde_json::json!(0.0002)),
                },
            ),
        ];
        assert_eq!(predicted_funding_from_venues(&venues), Some(0.0002));
    }

    #[test]
    fn parse_json_f64_accepts_string_and_number() {
        assert_eq!(parse_json_f64(&serde_json::json!("0.0003")), Some(0.0003));
        assert_eq!(parse_json_f64(&serde_json::json!(0.0004)), Some(0.0004));
    }

    #[test]
    fn exchange_specific_includes_premium_and_impact_prices() {
        let ctx = AssetCtxRest {
            funding: None,
            open_interest: None,
            prev_day_px: None,
            day_ntl_vlm: None,
            day_base_vlm: None,
            premium: Some("0.00001".to_string()),
            oracle_px: None,
            mark_px: None,
            mid_px: Some("100.5".to_string()),
            impact_pxs: Some(vec!["100.0".to_string(), "101.0".to_string()]),
        };
        let value = exchange_specific_from_ctx(&ctx).expect("exchange specific");
        assert_eq!(value["premium"], serde_json::json!(0.00001));
        assert_eq!(value["midPx"], serde_json::json!(100.5));
        assert_eq!(value["impactPxs"], serde_json::json!([100.0, 101.0]));
    }

    #[test]
    fn perpetual_basis_computed_from_mark_and_index() {
        let ctx = AssetCtxRest {
            funding: Some("0.0001".to_string()),
            open_interest: Some("100".to_string()),
            prev_day_px: None,
            day_ntl_vlm: None,
            day_base_vlm: None,
            premium: Some("0.01".to_string()),
            oracle_px: Some("100".to_string()),
            mark_px: Some("101".to_string()),
            mid_px: None,
            impact_pxs: None,
        };
        let info = HyperliquidClient::perpetual_from_ctx(&ctx, Some(0.0002));
        assert_eq!(info.predicted_funding, Some(0.0002));
        assert!((info.basis.unwrap() - 0.01).abs() < f64::EPSILON);
    }

    #[test]
    fn coin_canonical_round_trip() {
        assert_eq!(coin_to_canonical("btc"), "BTCUSD");
        assert_eq!(canonical_to_coin("BTCUSD").expect("btc"), "BTC");
        assert_eq!(canonical_to_coin("BTC").expect("btc"), "BTC");
    }

    #[test]
    fn high_low_from_hourly_candles() {
        let candles = vec![
            Candle {
                open_time: 1,
                open: 60_000.0,
                high: 61_000.0,
                low: 59_500.0,
                close: 60_500.0,
                volume: 1.0,
            },
            Candle {
                open_time: 2,
                open: 60_500.0,
                high: 62_000.0,
                low: 60_000.0,
                close: 61_500.0,
                volume: 1.0,
            },
        ];
        let (high, low) = HyperliquidClient::high_low_from_candles(&candles);
        assert_eq!(high, Some(62_000.0));
        assert_eq!(low, Some(59_500.0));
    }
}
