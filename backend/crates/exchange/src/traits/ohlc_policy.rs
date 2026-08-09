// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! OHLC fetch routing: direct klines vs server-side aggregation.

/// How `get_ohlc` obtains bars for a canonical interval.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum OhlcFetchStrategy {
    /// Call `fetch_klines(symbol, interval, limit)` directly.
    Direct,
    /// Fetch `base_interval` candles and aggregate `group_size` bars into one.
    Aggregate {
        base_interval: &'static str,
        group_size: usize,
    },
}

/// Per-exchange OHLC interval rules for shared market helpers.
pub trait OhlcPolicy: Send + Sync {
    /// Canonical intervals rejected before any exchange call.
    fn unsupported_intervals(&self) -> &'static [&'static str];

    /// Resolves fetch strategy for a canonical interval (e.g. `3M`, `1w`).
    fn fetch_strategy(&self, interval: &str) -> OhlcFetchStrategy;
}

/// Toolbar / API intervals served by `get_ohlc` (must match `shared::markets::ohlc::ALL_OHLC_INTERVALS`).
pub const ALL_CANONICAL_OHLC_INTERVALS: &[&str] = &[
    "1m", "3m", "5m", "15m", "30m", "1h", "2h", "4h", "6h", "8h", "12h", "1d", "1w", "1M", "3M",
];
