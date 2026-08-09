// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Exchange API clients for Binance, `KuCoin`, and `Coinbase` (spot pairs: BASE+QUOTE from frontend, e.g. ETHUSDT, ETHUSDC, ETHBTC).

mod adapters;
mod binance;
mod bitget;
mod bitstamp;
mod bitunix_perpetual;
mod bitunix_spot;
mod bybit;
mod cache;
mod capabilities;
mod coinbase;
mod common;
mod constants;
mod de;
mod deribit;
mod error;
mod feed;
mod http;
mod htx;
mod hyperliquid;
mod instrument;
mod interval;
mod kraken;
mod kraken_symbol;
mod kucoin;
#[cfg(test)]
mod ohlc_expectations;
mod okx;
mod quote;
mod rate_limit;
mod registry;
mod retry;
mod spot_market_data;
mod symbol;
mod traits;
mod util;

pub use binance::BinanceClient;
pub use bitget::BitgetClient;
pub use bitstamp::BitstampClient;
pub use bitunix_perpetual::BitunixPerpetualClient;
pub use bitunix_spot::BitunixSpotClient;
pub use bybit::BybitClient;
pub use cache::Cache;
pub use capabilities::ExchangeCapabilities;
pub use coinbase::CoinbaseClient;
pub use deribit::DeribitClient;
pub use error::ExchangeError;
pub use feed::{
    ConnectionId, OrderBookState, OrderBookSubscriptionRegistry, PRECOMPUTE_CONNECTION_ID,
    PRECOMPUTE_ORDERBOOK_WAIT, SubscriptionRegistry, TickerKey, TickerState,
    acquire_orderbook_for_precompute, run_binance_depth_feed, run_binance_feed, run_bitget_feed,
    run_bitstamp_feed, run_bitunix_perpetual_feed, run_bybit_feed, run_coinbase_feed,
    run_deribit_feed, run_htx_feed, run_hyperliquid_feed, run_kraken_feed, run_kucoin_feed,
    run_okx_feed,
};
pub use htx::HtxClient;
pub use hyperliquid::HyperliquidClient;
pub use instrument::{
    Instrument, InstrumentKey, MarketType, OrderBook, OrderBookLevel, PerpetualMarketInfo, Trade,
    TradeSide,
};
pub use kraken::KrakenClient;
pub use kucoin::KucoinClient;
pub use okx::OkxClient;
pub use quote::{QUOTE_SUFFIXES, QuoteCurrency};
pub use rate_limit::RateLimiter;
pub use registry::{
    ExchangeDescriptor, FeedRunnerKind, all_descriptors, descriptor_for, descriptor_for_id,
    enabled_descriptors, market_data_client, spawn_all_feeds, spawn_order_book_feeds,
};
pub use retry::{RetryConfig, retry_with_backoff};
pub use spot_market_data::SpotMarketDataClient;
pub use symbol::{symbol_base_quote, symbol_from_product_id, symbol_to_product_id};
pub use traits::{ALL_CANONICAL_OHLC_INTERVALS, OhlcFetchStrategy, OhlcPolicy, SymbolFormat};

pub use constants::SECS_PER_DAY;

/// Exchange adapter for market data.
#[async_trait::async_trait]
pub trait TickerBySymbol: Send + Sync {
    async fn ticker_for_symbol(&self, symbol: &str) -> Result<Ticker24h, ExchangeError>;
    async fn fetch_usdt_symbols(&self) -> Result<Vec<String>, ExchangeError>;
    async fn fetch_ticker_24h_all(&self) -> Result<Vec<Ticker24h>, ExchangeError>;
    async fn fetch_klines(
        &self,
        symbol: &str,
        interval: &str,
        limit: u16,
    ) -> Result<Vec<Candle>, ExchangeError>;
}

/// Extended market data: trades and perpetual metadata.
#[async_trait::async_trait]
pub trait MarketDataClient: TickerBySymbol {
    fn default_market_type(&self) -> MarketType;

    async fn fetch_recent_trades(
        &self,
        symbol: &str,
        limit: u16,
    ) -> Result<Vec<Trade>, ExchangeError>;

    async fn fetch_perpetual_info(
        &self,
        symbol: &str,
    ) -> Result<Option<PerpetualMarketInfo>, ExchangeError>;
}

/// Exchange by id; variant names identify the adapter.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Exchange {
    Binance = 1,
    Kucoin = 2,
    Coinbase = 3,
    Okx = 4,
    Bybit = 5,
    Kraken = 6,
    Bitget = 7,
    Bitstamp = 8,
    Htx = 9,
    Hyperliquid = 10,
    Deribit = 11,
    BitunixPerpetual = 12,
    BitunixSpot = 13,
}

impl Exchange {
    #[must_use]
    pub const fn from_id(id: u64) -> Option<Self> {
        match id {
            1 => Some(Self::Binance),
            2 => Some(Self::Kucoin),
            3 => Some(Self::Coinbase),
            4 => Some(Self::Okx),
            5 => Some(Self::Bybit),
            6 => Some(Self::Kraken),
            7 => Some(Self::Bitget),
            8 => Some(Self::Bitstamp),
            9 => Some(Self::Htx),
            10 => Some(Self::Hyperliquid),
            11 => Some(Self::Deribit),
            12 => Some(Self::BitunixPerpetual),
            13 => Some(Self::BitunixSpot),
            _ => None,
        }
    }

    /// Display label for UI (single source of truth for id → name).
    #[must_use]
    pub fn label(self) -> &'static str {
        descriptor_for(self).map_or("Unknown", |d| d.label)
    }

    #[must_use]
    pub fn client(self) -> std::sync::Arc<dyn MarketDataClient> {
        market_data_client(self)
    }

    /// Returns registry descriptor when this exchange is registered.
    #[must_use]
    pub fn descriptor(self) -> Option<&'static ExchangeDescriptor> {
        descriptor_for(self)
    }

    #[must_use]
    pub fn all() -> &'static [Self] {
        static ALL: [Exchange; 13] = [
            Exchange::Binance,
            Exchange::Kucoin,
            Exchange::Coinbase,
            Exchange::Okx,
            Exchange::Bybit,
            Exchange::Kraken,
            Exchange::Bitget,
            Exchange::Bitstamp,
            Exchange::Htx,
            Exchange::Hyperliquid,
            Exchange::Deribit,
            Exchange::BitunixPerpetual,
            Exchange::BitunixSpot,
        ];
        &ALL
    }
}

/// 24h ticker for one symbol.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct Ticker24h {
    pub symbol: String,
    pub last_price: f64,
    /// Exchange-provided price string (e.g. "55.45", "0.01000").
    #[serde(skip_serializing_if = "Option::is_none")]
    pub last_price_display: Option<String>,
    pub volume: f64,
    /// Price at UTC midnight (fixed daily reference). Not rolling 24h ago.
    pub price_at_utc_midnight: Option<f64>,
    /// Bid price from WS order book (fetched via watchlist stream; not part of extended).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub bid_price: Option<f64>,
    /// Ask price from WS order book (fetched via watchlist stream; not part of extended).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ask_price: Option<f64>,
    /// Extended ticker data (exchange-specific fields). Only populated when feed provides it.
    pub extended: Option<TickerExtended>,
}

/// Extended ticker fields from exchange WebSocket feeds. Fields are optional and exchange-specific.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct TickerExtended {
    /// High price (24h rolling window for Binance).
    pub high_24h: Option<f64>,
    /// Low price (24h rolling window for Binance).
    pub low_24h: Option<f64>,
    /// Weighted average price (VWAP over 24h rolling window).
    pub weighted_avg_price: Option<f64>,
    /// Previous day's close (UTC day boundary for Binance).
    pub prev_day_close: Option<f64>,
    /// Quote volume (quote asset volume, e.g. USDT volume).
    pub quote_volume: Option<f64>,
    /// Number of trades (in 24h rolling window).
    pub num_trades: Option<u64>,
    /// Statistics open time (ms) - start of 24h rolling window.
    pub stats_open_time: Option<i64>,
    /// Statistics close time (ms) - end of 24h rolling window.
    pub stats_close_time: Option<i64>,
    /// First trade ID (in 24h rolling window).
    pub first_trade_id: Option<u64>,
    /// Last trade ID (in 24h rolling window).
    pub last_trade_id: Option<u64>,
    /// Last trade quantity (base asset).
    pub last_trade_qty: Option<f64>,
    /// Rolling 24h open price (not UTC midnight). WASM uses this with `last_price` to compute `ChgRolling` / Chg%Rolling.
    pub rolling_24h_open: Option<f64>,
}

impl Ticker24h {
    /// Quote-currency 24h turnover for cross-asset volume ranking (e.g. USDT volume).
    #[must_use]
    pub fn quote_volume_for_ranking(&self) -> f64 {
        if let Some(quote_vol) = self
            .extended
            .as_ref()
            .and_then(|extended| extended.quote_volume)
            && quote_vol.is_finite()
            && quote_vol > 0.0
        {
            return quote_vol;
        }
        if self.last_price.is_finite()
            && self.last_price > 0.0
            && self.volume.is_finite()
            && self.volume > 0.0
        {
            let estimate = self.volume * self.last_price;
            if estimate.is_finite() && estimate > 0.0 {
                return estimate;
            }
        }
        if self.volume.is_finite() && self.volume > 0.0 {
            self.volume
        } else {
            0.0
        }
    }
}

/// One OHLCV candle (exchange format).
#[derive(Debug, Clone)]
pub struct Candle {
    pub open_time: i64,
    pub open: f64,
    pub high: f64,
    pub low: f64,
    pub close: f64,
    pub volume: f64,
}

/// Returns Unix timestamp (seconds) of 00:00 UTC for the current calendar day.
///
/// # Panics
/// Panics if system time is before `UNIX_EPOCH`.
#[must_use]
pub fn session_open_timestamp_utc_secs() -> u64 {
    let now_secs = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .expect("time before UNIX_EPOCH")
        .as_secs();
    let days_since_epoch = now_secs / SECS_PER_DAY;
    days_since_epoch * SECS_PER_DAY
}

/// Find session-open (or any reference) price from hourly candles.
/// Returns the open price of the candle closest to the given reference timestamp.
#[must_use]
pub fn find_utc_midnight_price(candles: &[Candle], midnight_timestamp: i64) -> Option<f64> {
    candles
        .iter()
        .min_by_key(|c| (c.open_time - midnight_timestamp).abs())
        .map(|c| c.open)
}
