// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Deribit perpetual futures public API client (REST + symbol mapping).

use crate::{
    Cache, Candle, ExchangeError, MarketDataClient, MarketType, PerpetualMarketInfo, RateLimiter,
    Ticker24h, TickerBySymbol, TickerExtended, Trade, TradeSide,
    constants::{CACHE_TTL_UTC_MIDNIGHT_PRICE, DEFAULT_RATE_LIMIT_CAPACITY, MS_PER_SEC},
    http::get_with_retry,
    interval::{canonical_to_deribit_resolution, parse_canonical_interval},
    retry::RetryConfig,
};
use reqwest::Client;
use serde::Deserialize;
use std::collections::HashMap;
use std::sync::Arc;
use std::time::Duration;

const DERIBIT_API_BASE: &str = "https://www.deribit.com/api/v2";
const DERIBIT_RATE_LIMIT: f64 = 10.0;
const INSTRUMENTS_CACHE_TTL_SECS: u64 = 60;
const DERIBIT_TRADES_MAX: u16 = 500;
const DERIBIT_LIQUIDATION_TRADES_SCAN: u16 = 100;
const DERIBIT_KLINES_MAX: u16 = 5000;

/// Wire instrument (`BTC-PERPETUAL`, `BTC_USDC-PERPETUAL`) to canonical symbol (`BTCUSD`, `BTCUSDC`).
///
/// # Errors
///
/// Returns `ExchangeError::Api` when the instrument name is not a perpetual.
pub fn instrument_to_canonical(instrument_name: &str) -> Result<String, ExchangeError> {
    let upper = instrument_name.trim().to_uppercase();
    let stem = upper.strip_suffix("-PERPETUAL").ok_or_else(|| {
        ExchangeError::Api(format!("unsupported Deribit instrument: {instrument_name}"))
    })?;
    if stem.contains('_') {
        Ok(stem.replace('_', ""))
    } else {
        Ok(format!("{stem}USD"))
    }
}

/// Canonical symbol to Deribit wire instrument using the instruments cache.
///
/// # Errors
///
/// Returns `ExchangeError::Api` when the symbol is unknown or not listed.
pub fn canonical_to_instrument_from_map(
    symbol: &str,
    by_canonical: &HashMap<String, String>,
) -> Result<String, ExchangeError> {
    let canonical = symbol.trim().to_uppercase();
    by_canonical
        .get(&canonical)
        .cloned()
        .ok_or_else(|| ExchangeError::Api(format!("Deribit: unknown perpetual symbol {symbol}")))
}

pub struct DeribitClient {
    client: Client,
    api_base: String,
    rate_limiter: Arc<RateLimiter>,
    instruments_cache: Arc<Cache<(), InstrumentsSnapshot>>,
    price_at_utc_midnight_cache: Arc<Cache<String, f64>>,
    retry_config: RetryConfig,
}

#[derive(Clone)]
struct InstrumentsSnapshot {
    canonicals: Vec<String>,
    by_canonical: HashMap<String, String>,
}

#[derive(Debug, Deserialize)]
struct JsonRpcResponse<T> {
    result: T,
}

#[derive(Debug, Deserialize)]
struct DeribitInstrument {
    instrument_name: String,
    settlement_period: Option<String>,
    is_active: Option<bool>,
}

#[derive(Debug, Deserialize)]
struct DeribitCurrency {
    currency: String,
}

#[derive(Debug, Deserialize)]
struct DeribitTicker {
    last_price: Option<f64>,
    mark_price: Option<f64>,
    index_price: Option<f64>,
    open_interest: Option<f64>,
    best_bid_price: Option<f64>,
    best_ask_price: Option<f64>,
    current_funding: Option<f64>,
    funding_8h: Option<f64>,
    interest_value: Option<f64>,
    estimated_delivery_price: Option<f64>,
    max_price: Option<f64>,
    min_price: Option<f64>,
    stats: Option<DeribitTickerStats>,
}

#[derive(Debug, Deserialize)]
struct DeribitTickerStats {
    high: Option<f64>,
    low: Option<f64>,
    volume: Option<f64>,
    volume_usd: Option<f64>,
}

#[derive(Debug, Deserialize)]
struct DeribitTradesResult {
    trades: Vec<DeribitTradeRow>,
}

#[derive(Debug, Deserialize)]
struct DeribitTradeRow {
    timestamp: i64,
    price: f64,
    amount: f64,
    direction: String,
    #[serde(default)]
    liquidation: Option<String>,
}

#[derive(Debug, Deserialize)]
struct DeribitChartData {
    ticks: Vec<i64>,
    open: Vec<f64>,
    high: Vec<f64>,
    low: Vec<f64>,
    close: Vec<f64>,
    volume: Vec<f64>,
}

impl DeribitClient {
    #[must_use]
    pub fn new() -> Self {
        Self::with_api_base(DERIBIT_API_BASE.to_string())
    }

    #[must_use]
    pub fn with_api_base(api_base: String) -> Self {
        Self {
            client: Client::new(),
            api_base,
            rate_limiter: Arc::new(RateLimiter::new(
                DEFAULT_RATE_LIMIT_CAPACITY,
                DERIBIT_RATE_LIMIT,
            )),
            instruments_cache: Arc::new(Cache::new(Duration::from_secs(
                INSTRUMENTS_CACHE_TTL_SECS,
            ))),
            price_at_utc_midnight_cache: Arc::new(Cache::new(CACHE_TTL_UTC_MIDNIGHT_PRICE)),
            retry_config: RetryConfig::default(),
        }
    }

    async fn get_public<T: serde::de::DeserializeOwned>(
        &self,
        path: &str,
    ) -> Result<T, ExchangeError> {
        let url = format!("{}/{}", self.api_base.trim_end_matches('/'), path);
        let res = get_with_retry(
            &self.client,
            &url,
            &self.rate_limiter,
            &self.retry_config,
            "Deribit",
        )
        .await?;
        let wrapper: JsonRpcResponse<T> = res.json().await.map_err(ExchangeError::from)?;
        Ok(wrapper.result)
    }

    async fn load_instruments(&self) -> Result<InstrumentsSnapshot, ExchangeError> {
        if let Some(cached) = self.instruments_cache.get(&()).await {
            return Ok(cached);
        }
        let currencies: Vec<DeribitCurrency> = self.get_public("public/get_currencies").await?;
        let mut by_canonical = HashMap::new();
        let mut canonicals = Vec::new();
        for currency in currencies {
            let path = format!(
                "public/get_instruments?currency={}&kind=future&expired=false",
                currency.currency
            );
            let instruments: Vec<DeribitInstrument> = self.get_public(&path).await?;
            for instrument in instruments {
                if instrument.settlement_period.as_deref() != Some("perpetual") {
                    continue;
                }
                if instrument.is_active == Some(false) {
                    continue;
                }
                let canonical = instrument_to_canonical(&instrument.instrument_name)?;
                if by_canonical.contains_key(&canonical) {
                    continue;
                }
                by_canonical.insert(canonical.clone(), instrument.instrument_name);
                canonicals.push(canonical);
            }
        }
        canonicals.sort();
        let snapshot = InstrumentsSnapshot {
            canonicals,
            by_canonical,
        };
        self.instruments_cache.set((), snapshot.clone()).await;
        Ok(snapshot)
    }

    async fn instrument_for_symbol(&self, symbol: &str) -> Result<String, ExchangeError> {
        let snapshot = self.load_instruments().await?;
        canonical_to_instrument_from_map(symbol, &snapshot.by_canonical)
    }

    async fn fetch_ticker_wire(&self, instrument: &str) -> Result<DeribitTicker, ExchangeError> {
        let path = format!("public/ticker?instrument_name={instrument}");
        self.get_public(&path).await
    }

    fn ticker_from_wire(symbol: &str, ticker: &DeribitTicker) -> Ticker24h {
        let last_price = ticker
            .last_price
            .or(ticker.mark_price)
            .filter(|value| value.is_finite())
            .unwrap_or(0.0);
        let volume = ticker
            .stats
            .as_ref()
            .and_then(|stats| stats.volume)
            .filter(|value| value.is_finite())
            .unwrap_or(0.0);
        let quote_volume = ticker
            .stats
            .as_ref()
            .and_then(|stats| stats.volume_usd)
            .filter(|value| value.is_finite());
        let high_24h = ticker.stats.as_ref().and_then(|stats| stats.high);
        let low_24h = ticker.stats.as_ref().and_then(|stats| stats.low);
        Ticker24h {
            symbol: symbol.trim().to_uppercase(),
            last_price,
            last_price_display: ticker.last_price.map(|value| value.to_string()),
            volume,
            price_at_utc_midnight: None,
            bid_price: ticker.best_bid_price,
            ask_price: ticker.best_ask_price,
            extended: Some(TickerExtended {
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
                rolling_24h_open: None,
            }),
        }
    }

    fn perpetual_from_ticker(ticker: &DeribitTicker) -> PerpetualMarketInfo {
        let mut info = PerpetualMarketInfo {
            funding_rate: ticker.current_funding.filter(|value| value.is_finite()),
            predicted_funding: ticker.funding_8h.filter(|value| value.is_finite()),
            open_interest: ticker.open_interest.filter(|value| value.is_finite()),
            open_interest_delta: None,
            mark_price: ticker.mark_price.filter(|value| value.is_finite()),
            index_price: ticker.index_price.filter(|value| value.is_finite()),
            basis: None,
            long_short_ratio: None,
            liquidation_statistics: None,
            exchange_specific: exchange_specific_from_ticker(ticker),
        };
        info.compute_basis();
        info
    }

    async fn liquidation_statistics_from_trades(
        &self,
        instrument: &str,
    ) -> Result<Option<serde_json::Value>, ExchangeError> {
        let path = format!(
            "public/get_last_trades_by_instrument?instrument_name={instrument}&count={DERIBIT_LIQUIDATION_TRADES_SCAN}"
        );
        let result: DeribitTradesResult = self.get_public(&path).await?;
        let mut recent_count = 0_u64;
        let mut long_liquidations = 0_u64;
        let mut short_liquidations = 0_u64;
        for trade in &result.trades {
            if trade.liquidation.as_deref().is_none_or(str::is_empty) {
                continue;
            }
            recent_count += 1;
            if trade.direction.eq_ignore_ascii_case("sell") {
                long_liquidations += 1;
            } else if trade.direction.eq_ignore_ascii_case("buy") {
                short_liquidations += 1;
            }
        }
        if recent_count == 0 {
            return Ok(None);
        }
        Ok(Some(serde_json::json!({
            "recent_count": recent_count,
            "long_liquidations": long_liquidations,
            "short_liquidations": short_liquidations,
        })))
    }

    /// UTC midnight reference from hourly candles.
    ///
    /// # Errors
    ///
    /// Returns `ExchangeError` when candles are missing or no session-open price is found.
    pub async fn get_price_at_utc_midnight(&self, symbol: &str) -> Result<f64, ExchangeError> {
        let session_open_secs = crate::session_open_timestamp_utc_secs();
        let session_open_ms = session_open_secs * (MS_PER_SEC as u64);
        let session_open_ms_i64 = session_open_ms.try_into().unwrap_or(i64::MAX);
        crate::common::utc_midnight::price_at_utc_midnight(
            &self.price_at_utc_midnight_cache,
            symbol,
            session_open_ms_i64,
            || self.fetch_klines(symbol, "1h", 48),
            &format!("Deribit: no candles for {symbol}"),
            &format!("Deribit: no session open price for {symbol}"),
        )
        .await
    }

    /// Rolling 24h reference open from hourly candles (~24 bars back).
    ///
    /// # Errors
    ///
    /// Returns `ExchangeError` when fewer than 24 hourly candles are returned.
    pub async fn get_rolling_24h_open(&self, symbol: &str) -> Result<f64, ExchangeError> {
        let mut candles = self.fetch_klines(symbol, "1h", 30).await?;
        if candles.len() < 24 {
            return Err(ExchangeError::Api(format!(
                "Deribit: insufficient hourly candles for rolling 24h open on {symbol}"
            )));
        }
        candles.sort_by_key(|candle| candle.open_time);
        let index = candles.len() - 24;
        let open = candles[index].open;
        if open.is_finite() && open > 0.0 {
            Ok(open)
        } else {
            Err(ExchangeError::Api(format!(
                "Deribit: invalid rolling 24h open for {symbol}"
            )))
        }
    }

    async fn fetch_klines_aggregated(
        &self,
        symbol: &str,
        base_interval: &str,
        limit: u16,
        group_size: usize,
    ) -> Result<Vec<Candle>, ExchangeError> {
        const OHLC_AGGREGATE_FETCH_LIMIT: usize = 1500;
        let fetch_limit = usize::from(limit)
            .saturating_mul(group_size)
            .min(OHLC_AGGREGATE_FETCH_LIMIT);
        let fetch_limit_u16 =
            u16::try_from(fetch_limit.min(usize::from(u16::MAX))).unwrap_or(u16::MAX);
        let mut raw = self
            .fetch_klines_direct(symbol, base_interval, fetch_limit_u16)
            .await?;
        raw.sort_by_key(|candle| candle.open_time);
        let mut aggregated = aggregate_deribit_ohlc(raw, group_size);
        if aggregated.len() > usize::from(limit) {
            let start = aggregated.len() - usize::from(limit);
            aggregated = aggregated.split_off(start);
        }
        Ok(aggregated)
    }

    async fn fetch_klines_direct(
        &self,
        symbol: &str,
        interval: &str,
        limit: u16,
    ) -> Result<Vec<Candle>, ExchangeError> {
        let instrument = self.instrument_for_symbol(symbol).await?;
        let resolution = canonical_to_deribit_resolution(interval)?;
        let limit = limit.clamp(1, DERIBIT_KLINES_MAX);
        let interval_ms = deribit_resolution_ms(resolution);
        let end_ms = now_millis();
        let start_ms = end_ms.saturating_sub(i64::from(limit) * interval_ms);
        let path = format!(
            "public/get_tradingview_chart_data?instrument_name={instrument}&resolution={resolution}&start_timestamp={start_ms}&end_timestamp={end_ms}"
        );
        let chart: DeribitChartData = self.get_public(&path).await?;
        let len = chart
            .ticks
            .len()
            .min(chart.open.len())
            .min(chart.high.len())
            .min(chart.low.len())
            .min(chart.close.len())
            .min(chart.volume.len());
        Ok((0..len)
            .filter_map(|idx| {
                Some(Candle {
                    open_time: chart.ticks.get(idx).copied()?,
                    open: *chart.open.get(idx)?,
                    high: *chart.high.get(idx)?,
                    low: *chart.low.get(idx)?,
                    close: *chart.close.get(idx)?,
                    volume: *chart.volume.get(idx)?,
                })
            })
            .collect())
    }

    /// Resolves canonical symbol to wire instrument name for WebSocket channels.
    ///
    /// # Errors
    ///
    /// Returns `ExchangeError::Api` when the symbol is not listed.
    pub async fn wire_instrument_for_symbol(&self, symbol: &str) -> Result<String, ExchangeError> {
        self.instrument_for_symbol(symbol).await
    }
}

impl Default for DeribitClient {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait::async_trait]
impl TickerBySymbol for DeribitClient {
    async fn ticker_for_symbol(&self, symbol: &str) -> Result<Ticker24h, ExchangeError> {
        let instrument = self.instrument_for_symbol(symbol).await?;
        let ticker = self.fetch_ticker_wire(&instrument).await?;
        let canonical = instrument_to_canonical(&instrument)?;
        let mut out = Self::ticker_from_wire(&canonical, &ticker);
        out.price_at_utc_midnight = self.get_price_at_utc_midnight(&canonical).await.ok();
        if let Ok(rolling_open) = self.get_rolling_24h_open(&canonical).await
            && let Some(extended) = out.extended.as_mut()
        {
            extended.rolling_24h_open = Some(rolling_open);
        }
        Ok(out)
    }

    async fn fetch_usdt_symbols(&self) -> Result<Vec<String>, ExchangeError> {
        let snapshot = self.load_instruments().await?;
        Ok(snapshot.canonicals)
    }

    async fn fetch_ticker_24h_all(&self) -> Result<Vec<Ticker24h>, ExchangeError> {
        let snapshot = self.load_instruments().await?;
        let mut out = Vec::with_capacity(snapshot.canonicals.len());
        for canonical in &snapshot.canonicals {
            match self.ticker_for_symbol(canonical).await {
                Ok(ticker) => out.push(ticker),
                Err(error) => {
                    tracing::warn!(symbol = %canonical, error = %error, "Deribit: ticker fetch failed");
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
                "unsupported Deribit interval: {parsed}"
            ))),
            "4h" => self.fetch_klines_aggregated(symbol, "1h", limit, 4).await,
            "1w" => self.fetch_klines_aggregated(symbol, "1d", limit, 7).await,
            "1M" => self.fetch_klines_aggregated(symbol, "1d", limit, 30).await,
            "3M" => self.fetch_klines_aggregated(symbol, "1d", limit, 90).await,
            _ => self.fetch_klines_direct(symbol, interval, limit).await,
        }
    }
}

#[async_trait::async_trait]
impl MarketDataClient for DeribitClient {
    fn default_market_type(&self) -> MarketType {
        MarketType::Perpetual
    }

    async fn fetch_recent_trades(
        &self,
        symbol: &str,
        limit: u16,
    ) -> Result<Vec<Trade>, ExchangeError> {
        let instrument = self.instrument_for_symbol(symbol).await?;
        let limit = limit.clamp(1, DERIBIT_TRADES_MAX);
        let path = format!(
            "public/get_last_trades_by_instrument?instrument_name={instrument}&count={limit}"
        );
        let result: DeribitTradesResult = self.get_public(&path).await?;
        Ok(result
            .trades
            .into_iter()
            .map(|row| Trade {
                price: row.price,
                quantity: row.amount,
                side: if row.direction.eq_ignore_ascii_case("buy") {
                    TradeSide::Buy
                } else {
                    TradeSide::Sell
                },
                timestamp_ms: row.timestamp,
            })
            .collect())
    }

    async fn fetch_perpetual_info(
        &self,
        symbol: &str,
    ) -> Result<Option<PerpetualMarketInfo>, ExchangeError> {
        let instrument = self.instrument_for_symbol(symbol).await?;
        let ticker = self.fetch_ticker_wire(&instrument).await?;
        let mut info = Self::perpetual_from_ticker(&ticker);
        info.liquidation_statistics = self
            .liquidation_statistics_from_trades(&instrument)
            .await
            .ok()
            .flatten();
        Ok(Some(info))
    }
}

fn exchange_specific_from_ticker(ticker: &DeribitTicker) -> Option<serde_json::Value> {
    let mut map = serde_json::Map::new();
    insert_finite(&mut map, "interest_value", ticker.interest_value);
    insert_finite(
        &mut map,
        "estimated_delivery_price",
        ticker.estimated_delivery_price,
    );
    insert_finite(&mut map, "max_price", ticker.max_price);
    insert_finite(&mut map, "min_price", ticker.min_price);
    if map.is_empty() {
        None
    } else {
        Some(serde_json::Value::Object(map))
    }
}

fn insert_finite(
    map: &mut serde_json::Map<String, serde_json::Value>,
    key: &str,
    value: Option<f64>,
) {
    if let Some(parsed) = value.filter(|v| v.is_finite()) {
        map.insert(key.to_string(), serde_json::Value::from(parsed));
    }
}

fn now_millis() -> i64 {
    use std::time::{SystemTime, UNIX_EPOCH};
    i64::try_from(
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or(Duration::ZERO)
            .as_millis(),
    )
    .unwrap_or(i64::MAX)
}

fn aggregate_deribit_ohlc_chunk(chunk: &[Candle]) -> Candle {
    let first = &chunk[0];
    let last = chunk.last().expect("chunk non-empty");
    let high = chunk
        .iter()
        .map(|candle| candle.high)
        .fold(f64::NEG_INFINITY, f64::max);
    let low = chunk
        .iter()
        .map(|candle| candle.low)
        .fold(f64::INFINITY, f64::min);
    let volume: f64 = chunk.iter().map(|candle| candle.volume).sum();
    Candle {
        open_time: first.open_time,
        open: first.open,
        high,
        low,
        close: last.close,
        volume,
    }
}

fn aggregate_deribit_ohlc(candles: Vec<Candle>, group_size: usize) -> Vec<Candle> {
    if group_size <= 1 || candles.is_empty() {
        return candles;
    }
    let n = candles.len();
    let full_chunks = n / group_size;
    let remainder = n % group_size;
    let mut out: Vec<Candle> = candles
        .chunks(group_size)
        .filter(|chunk| chunk.len() == group_size)
        .map(aggregate_deribit_ohlc_chunk)
        .collect();
    if remainder > 0 {
        let start = full_chunks * group_size;
        out.push(aggregate_deribit_ohlc_chunk(&candles[start..]));
    }
    out
}

fn deribit_resolution_ms(resolution: &str) -> i64 {
    match resolution {
        "1" => 60 * MS_PER_SEC,
        "3" => 3 * 60 * MS_PER_SEC,
        "5" => 5 * 60 * MS_PER_SEC,
        "15" => 15 * 60 * MS_PER_SEC,
        "30" => 30 * 60 * MS_PER_SEC,
        "60" => 60 * 60 * MS_PER_SEC,
        "120" => 2 * 60 * 60 * MS_PER_SEC,
        "180" => 3 * 60 * 60 * MS_PER_SEC,
        "240" => 4 * 60 * 60 * MS_PER_SEC,
        "360" => 6 * 60 * 60 * MS_PER_SEC,
        "720" => 12 * 60 * 60 * MS_PER_SEC,
        "1D" => 24 * 60 * 60 * MS_PER_SEC,
        other => {
            tracing::warn!(
                resolution = other,
                "unknown Deribit resolution; defaulting to 1h"
            );
            60 * 60 * MS_PER_SEC
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{
        DeribitClient, DeribitTicker, canonical_to_instrument_from_map,
        exchange_specific_from_ticker, instrument_to_canonical,
    };
    use std::collections::HashMap;

    #[test]
    fn perpetual_funding_uses_current_and_predicted_8h() {
        let ticker = DeribitTicker {
            last_price: None,
            mark_price: Some(100.0),
            index_price: Some(99.0),
            open_interest: Some(10.0),
            best_bid_price: None,
            best_ask_price: None,
            current_funding: Some(0.0001),
            funding_8h: Some(0.0002),
            interest_value: Some(1.5),
            estimated_delivery_price: Some(99.5),
            max_price: Some(110.0),
            min_price: Some(90.0),
            stats: None,
        };
        let info = DeribitClient::perpetual_from_ticker(&ticker);
        assert_eq!(info.funding_rate, Some(0.0001));
        assert_eq!(info.predicted_funding, Some(0.0002));
        let specific = exchange_specific_from_ticker(&ticker).expect("specific");
        assert_eq!(specific["interest_value"], serde_json::json!(1.5));
    }

    #[test]
    fn instrument_canonical_round_trip() {
        assert_eq!(
            instrument_to_canonical("BTC-PERPETUAL").expect("btc"),
            "BTCUSD"
        );
        assert_eq!(
            instrument_to_canonical("ETH-PERPETUAL").expect("eth"),
            "ETHUSD"
        );
        assert_eq!(
            instrument_to_canonical("BTC_USDC-PERPETUAL").expect("btc usdc"),
            "BTCUSDC"
        );
        let mut map = HashMap::new();
        map.insert("BTCUSD".to_string(), "BTC-PERPETUAL".to_string());
        assert_eq!(
            canonical_to_instrument_from_map("BTCUSD", &map).expect("wire"),
            "BTC-PERPETUAL"
        );
    }
}
