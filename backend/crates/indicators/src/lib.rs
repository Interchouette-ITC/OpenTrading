// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Shared technical indicator calculations.
//! Used by backend (Rust) and by frontend (WASM via open-trading-wasm).

mod accumulation_distribution;
mod adx;
mod atr;
mod bollinger;
mod breakout;
mod chaikin_money_flow;
mod cipher_b;
mod ease_of_movement;
mod heikin_ashi;
mod ma;
mod macd;
mod mfi;
mod money_flow;
mod nvi_pvi;
mod obv;
mod performance;
mod renko;
mod reversal;
mod rsi;
mod stoch_rsi;
mod trends;
mod volume_price_trend;
mod vwap;

pub use accumulation_distribution::accumulation_distribution;
pub use adx::{AdxPoint, adx};
pub use atr::atr;
pub use bollinger::{BollingerPoint, bollinger};
pub use breakout::breakout;
pub use chaikin_money_flow::chaikin_money_flow;
pub use cipher_b::{CipherBResult, DivergenceKind, cipher_b};
pub use ease_of_movement::ease_of_movement;
pub use heikin_ashi::{HeikinAshiCandle, heikin_ashi};
pub use macd::{MacdPoint, macd};
pub use mfi::mfi;
pub use nvi_pvi::nvi_pvi;
pub use obv::obv;
pub use performance::{PerformancePeriods, compute_period_returns};
pub use renko::{RenkoBrick, renko_atr, renko_box};
pub use reversal::{ReversalKind, ReversalPatternFlags, detect_reversal_at, reversal_kind_code};
pub use rsi::rsi;
pub use stoch_rsi::stoch_rsi;
pub use trends::{WindowSummary, window_summary};
pub use volume_price_trend::volume_price_trend;
pub use vwap::vwap;

/// One OHLCV candle (open, high, low, close, volume).
#[derive(Debug, Clone, Copy)]
pub struct Ohlcv {
    pub open: f64,
    pub high: f64,
    pub low: f64,
    pub close: f64,
    pub volume: f64,
}

impl Ohlcv {
    #[must_use]
    pub const fn new(open: f64, high: f64, low: f64, close: f64, volume: f64) -> Self {
        Self {
            open,
            high,
            low,
            close,
            volume,
        }
    }
}
