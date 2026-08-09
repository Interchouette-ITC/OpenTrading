// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Trend window summaries built on top of `Ohlcv`.
//!
//! Used for \"Last 24 days\", \"Last week\", etc. style windows.

use crate::Ohlcv;

/// Summary metrics for one contiguous window of candles.
#[derive(Debug, Clone, Copy)]
pub struct WindowSummary {
    pub start_price: f64,
    pub end_price: f64,
    pub change_abs: f64,
    pub change_pct: f64,
    pub high_price: f64,
    pub low_price: f64,
    pub volume_sum: f64,
}

/// Computes summary metrics for a non-empty slice of `Ohlcv` candles.
#[must_use]
pub fn window_summary(window: &[Ohlcv]) -> Option<WindowSummary> {
    let first = window.first()?;
    let last = window.last()?;
    let start = first.close;
    let end = last.close;

    if !start.is_finite() || !end.is_finite() || start == 0.0 {
        return None;
    }

    let mut high = first.high;
    let mut low = first.low;
    let mut volume_sum = 0.0_f64;

    for c in window {
        if c.high > high {
            high = c.high;
        }
        if c.low < low {
            low = c.low;
        }
        volume_sum += c.volume;
    }

    let change_abs = end - start;
    let change_pct = (change_abs / start) * 100.0;

    Some(WindowSummary {
        start_price: start,
        end_price: end,
        change_abs,
        change_pct,
        high_price: high,
        low_price: low,
        volume_sum,
    })
}
