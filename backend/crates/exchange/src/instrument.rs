// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Instrument identity, market type, order book, trades, and perpetual metadata.

use serde::{Deserialize, Serialize};
use std::fmt;

/// Product category for a tradable instrument.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum MarketType {
    Spot,
    Perpetual,
    Future,
    Option,
}

impl MarketType {
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Spot => "spot",
            Self::Perpetual => "perpetual",
            Self::Future => "future",
            Self::Option => "option",
        }
    }

    /// Parses wire/API market type; unknown values default to spot.
    #[must_use]
    pub fn parse(value: Option<&str>) -> Self {
        match value.map(str::trim).filter(|s| !s.is_empty()) {
            Some("perpetual" | "perp") => Self::Perpetual,
            Some("future" | "futures") => Self::Future,
            Some("option" | "options") => Self::Option,
            _ => Self::Spot,
        }
    }
}

impl fmt::Display for MarketType {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.as_str())
    }
}

/// Canonical instrument key: exchange + normalized symbol + product type.
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct Instrument {
    pub exchange_id: u64,
    pub symbol: String,
    pub market_type: MarketType,
}

impl Instrument {
    #[must_use]
    pub fn spot(symbol: impl Into<String>, exchange_id: u64) -> Self {
        Self {
            exchange_id,
            symbol: symbol.into(),
            market_type: MarketType::Spot,
        }
    }

    #[must_use]
    pub fn key(&self) -> InstrumentKey {
        InstrumentKey {
            symbol: self.symbol.trim().to_lowercase(),
            exchange_id: self.exchange_id,
            market_type: self.market_type,
        }
    }
}

/// In-memory map key for ticker/orderbook state.
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct InstrumentKey {
    pub symbol: String,
    pub exchange_id: u64,
    pub market_type: MarketType,
}

impl InstrumentKey {
    #[must_use]
    pub fn spot(symbol: impl Into<String>, exchange_id: u64) -> Self {
        Self {
            symbol: symbol.into().trim().to_lowercase(),
            exchange_id,
            market_type: MarketType::Spot,
        }
    }
}

/// One price level in an order book.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OrderBookLevel {
    pub price: f64,
    pub quantity: f64,
}

/// Full depth order book snapshot.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OrderBook {
    pub bids: Vec<OrderBookLevel>,
    pub asks: Vec<OrderBookLevel>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub updated_at_ms: Option<i64>,
}

impl OrderBook {
    #[must_use]
    pub fn best_bid(&self) -> Option<f64> {
        self.bids.first().map(|level| level.price)
    }

    #[must_use]
    pub fn best_ask(&self) -> Option<f64> {
        self.asks.first().map(|level| level.price)
    }

    /// Returns a copy with at most `depth` levels per side.
    #[must_use]
    pub fn truncate_to_depth(&self, depth: usize) -> Self {
        Self {
            bids: self.bids.iter().take(depth).cloned().collect(),
            asks: self.asks.iter().take(depth).cloned().collect(),
            updated_at_ms: self.updated_at_ms,
        }
    }
}

/// Aggressor side for a public trade print.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TradeSide {
    Buy,
    Sell,
}

/// One public trade print.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Trade {
    pub price: f64,
    pub quantity: f64,
    pub side: TradeSide,
    pub timestamp_ms: i64,
}

/// Optional perpetual-only market metadata.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct PerpetualMarketInfo {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub funding_rate: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub predicted_funding: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub open_interest: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub open_interest_delta: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub mark_price: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub index_price: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub basis: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub long_short_ratio: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub liquidation_statistics: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub exchange_specific: Option<serde_json::Value>,
}

impl PerpetualMarketInfo {
    /// Fills `basis` from mark and index when both are present.
    pub fn compute_basis(&mut self) {
        if self.basis.is_some() {
            return;
        }
        let (Some(mark), Some(index)) = (self.mark_price, self.index_price) else {
            return;
        };
        if index.is_finite() && index != 0.0 && mark.is_finite() {
            self.basis = Some((mark - index) / index);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{Instrument, MarketType, PerpetualMarketInfo};

    #[test]
    fn market_type_parse_defaults_to_spot() {
        assert_eq!(MarketType::parse(None), MarketType::Spot);
        assert_eq!(MarketType::parse(Some("perp")), MarketType::Perpetual);
        assert_eq!(MarketType::parse(Some("unknown")), MarketType::Spot);
    }

    #[test]
    fn instrument_key_normalizes_symbol_case() {
        let key = Instrument::spot("BTCUSDT", 1).key();
        assert_eq!(key.symbol, "btcusdt");
        assert_eq!(key.market_type, MarketType::Spot);
    }

    #[test]
    fn perpetual_basis_computed_from_mark_and_index() {
        let mut info = PerpetualMarketInfo {
            mark_price: Some(101.0),
            index_price: Some(100.0),
            ..PerpetualMarketInfo::default()
        };
        info.compute_basis();
        assert!((info.basis.unwrap() - 0.01).abs() < f64::EPSILON);
    }
}
