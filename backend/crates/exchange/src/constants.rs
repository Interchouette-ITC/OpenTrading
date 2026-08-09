// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Shared constants for exchange clients and caches.

use std::time::Duration;

/// Milliseconds per second (Unix timestamp conversion).
pub const MS_PER_SEC: i64 = 1000;

/// Seconds per day.
pub const SECS_PER_DAY: u64 = 86_400;

/// Maximum klines per request for Binance API.
pub const BINANCE_KLINES_MAX: u16 = 1000;

/// Maximum klines per request for `KuCoin` candles API.
pub const KUCOIN_KLINES_MAX: u16 = 1500;

/// Default token bucket capacity for exchange rate limiters.
pub const DEFAULT_RATE_LIMIT_CAPACITY: u32 = 5;

/// Default TTL for ticker caches (30s).
pub const CACHE_TTL_TICKER: Duration = Duration::from_secs(30);

/// Default TTL for UTC midnight price cache (5 min).
pub const CACHE_TTL_UTC_MIDNIGHT_PRICE: Duration = Duration::from_mins(5);

/// Default TTL for exchange symbols list cache (5 min).
pub const CACHE_TTL_SYMBOLS: Duration = Duration::from_mins(5);
