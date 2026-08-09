// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Canonical interval parsing from toolbar/frontend strings.
//! Each exchange maps the canonical form to its API format.

use crate::ExchangeError;

/// Parses toolbar interval string into canonical form (Binance-style: 1m, 1h, 1d, 1w, 1M).
/// Used by all exchange clients to normalize input before mapping to exchange-specific values.
#[must_use]
pub fn parse_canonical_interval(interval: &str) -> &'static str {
    let s = interval.trim();
    if s.eq_ignore_ascii_case("1w") || s.eq_ignore_ascii_case("1week") {
        return "1w";
    }
    if s == "3M" {
        return "3M";
    }
    if s == "1M" || s == "6M" || s == "12M" {
        return "1M";
    }
    match s.to_lowercase().as_str() {
        "1s" | "5s" | "10s" | "15s" | "30s" | "45s" => "1s",
        "1m" | "1min" | "2m" | "2min" => "1m",
        "3m" | "3min" => "3m",
        "5m" | "5min" | "10m" | "10min" => "5m",
        "15m" | "15min" => "15m",
        "30m" | "30min" | "45m" | "45min" => "30m",
        "1h" | "1hour" | "60" => "1h",
        "2h" | "2hour" | "120" | "3h" | "3hour" | "180" => "2h",
        "4h" | "4hour" | "240" => "4h",
        "6h" | "6hour" | "480" => "6h",
        "8h" | "8hour" => "8h",
        "12h" | "12hour" | "720" => "12h",
        _ => "1d",
    }
}

/// Maps canonical interval to `KuCoin` candles type parameter.
///
/// # Errors
///
/// Returns `ExchangeError` when the canonical interval is not supported by `KuCoin` candles API.
pub fn canonical_to_kucoin_type(canonical: &str) -> Result<&'static str, ExchangeError> {
    match canonical {
        "1w" => Ok("1week"),
        "1d" => Ok("1day"),
        "1M" => Ok("1month"),
        "1s" | "1m" => Ok("1min"),
        "3m" => Ok("3min"),
        "5m" => Ok("5min"),
        "15m" => Ok("15min"),
        "30m" => Ok("30min"),
        "1h" => Ok("1hour"),
        "2h" => Ok("2hour"),
        "4h" => Ok("4hour"),
        "6h" => Ok("6hour"),
        "8h" => Ok("8hour"),
        "12h" => Ok("12hour"),
        other => Err(ExchangeError::Api(format!(
            "unsupported KuCoin interval: {other}"
        ))),
    }
}

/// Maps canonical interval to Hyperliquid `candleSnapshot` interval.
///
/// # Errors
///
/// Returns `ExchangeError` when the canonical interval is not supported.
pub fn canonical_to_hyperliquid_interval(canonical: &str) -> Result<&'static str, ExchangeError> {
    let parsed = parse_canonical_interval(canonical);
    match parsed {
        "1m" | "3m" | "5m" | "15m" | "30m" | "1h" | "2h" | "4h" | "8h" | "12h" | "1d" | "1w"
        | "1M" => Ok(parsed),
        other => Err(ExchangeError::Api(format!(
            "unsupported Hyperliquid interval: {other}"
        ))),
    }
}

///
/// # Errors
///
/// Returns `ExchangeError` when the canonical interval is not supported.
pub fn canonical_to_deribit_resolution(canonical: &str) -> Result<&'static str, ExchangeError> {
    let parsed = parse_canonical_interval(canonical);
    match parsed {
        "1m" => Ok("1"),
        "3m" => Ok("3"),
        "5m" => Ok("5"),
        "15m" => Ok("15"),
        "30m" => Ok("30"),
        "1h" => Ok("60"),
        "2h" => Ok("120"),
        "6h" => Ok("360"),
        "8h" => Err(ExchangeError::Api(format!(
            "unsupported Deribit interval: {parsed}"
        ))),
        "12h" => Ok("720"),
        "1d" => Ok("1D"),
        "4h" | "1w" | "1M" | "3M" => Err(ExchangeError::Api(format!(
            "Deribit interval {parsed} requires aggregation; use get_ohlc"
        ))),
        other => Err(ExchangeError::Api(format!(
            "unsupported Deribit interval: {other}"
        ))),
    }
}

/// (input, expected) pairs for tests; single source for interval parsing expectations.
#[cfg(test)]
pub const CANONICAL_INTERVAL_TEST_CASES: &[(&str, &str)] = &[
    ("1m", "1m"),
    ("1min", "1m"),
    ("3m", "3m"),
    ("3min", "3m"),
    ("5m", "5m"),
    ("5min", "5m"),
    ("10m", "5m"),
    ("10min", "5m"),
    ("15m", "15m"),
    ("15min", "15m"),
    ("30m", "30m"),
    ("30min", "30m"),
    ("1h", "1h"),
    ("1hour", "1h"),
    ("60", "1h"),
    ("2h", "2h"),
    ("2hour", "2h"),
    ("4h", "4h"),
    ("8h", "8h"),
    ("12h", "12h"),
    ("12hour", "12h"),
    ("1d", "1d"),
    ("1day", "1d"),
    ("1D", "1d"),
    ("1w", "1w"),
    ("1week", "1w"),
    ("1W", "1w"),
    ("1M", "1M"),
    ("3M", "3M"),
    ("6M", "1M"),
    ("12M", "1M"),
];

const SECS_1M: u64 = 60;
const SECS_3M: u64 = 180;
const SECS_5M: u64 = 300;
const SECS_15M: u64 = 900;
const SECS_30M: u64 = 1_800;
const SECS_1H: u64 = 3_600;
const SECS_2H: u64 = 7_200;
const SECS_4H: u64 = 14_400;
const SECS_6H: u64 = 21_600;
const SECS_8H: u64 = 28_800;
const SECS_12H: u64 = 43_200;
const SECS_1W: u64 = 7 * crate::constants::SECS_PER_DAY;
const SECS_1M_MONTH: u64 = 30 * crate::constants::SECS_PER_DAY;

/// Duration in seconds for one bar of the canonical interval (KuCoin-native intervals).
///
/// # Errors
///
/// Returns `ExchangeError` when the canonical interval is not served natively by `KuCoin` candles.
pub fn canonical_interval_secs(canonical: &str) -> Result<u64, ExchangeError> {
    match canonical {
        "1s" | "1m" => Ok(SECS_1M),
        "3m" => Ok(SECS_3M),
        "5m" => Ok(SECS_5M),
        "15m" => Ok(SECS_15M),
        "30m" => Ok(SECS_30M),
        "1h" => Ok(SECS_1H),
        "2h" => Ok(SECS_2H),
        "4h" => Ok(SECS_4H),
        "6h" => Ok(SECS_6H),
        "8h" => Ok(SECS_8H),
        "12h" => Ok(SECS_12H),
        "1d" => Ok(crate::constants::SECS_PER_DAY),
        "1w" => Ok(SECS_1W),
        "1M" => Ok(SECS_1M_MONTH),
        other => Err(ExchangeError::Api(format!(
            "unsupported KuCoin interval: {other}"
        ))),
    }
}

/// `KuCoin` candles `startAt` / `endAt` (Unix seconds) for a single request window.
#[must_use]
pub fn kucoin_candle_time_range(limit: u16, interval_secs: u64, now_secs: u64) -> (u64, u64) {
    let end_at = now_secs;
    let start_at = end_at.saturating_sub(u64::from(limit) * interval_secs);
    (start_at, end_at)
}

/// Maps canonical interval to Coinbase (`seconds_str`, seconds).
///
/// # Errors
///
/// Returns `ExchangeError` for intervals handled by aggregation in `get_ohlc` or unsupported values.
pub fn canonical_to_coinbase_seconds(
    canonical: &str,
) -> Result<(&'static str, u64), ExchangeError> {
    match canonical {
        "1s" | "1m" | "3m" => Ok(("60", SECS_1M)),
        "5m" => Ok(("300", SECS_5M)),
        "15m" => Ok(("900", SECS_15M)),
        "30m" => Ok(("1800", SECS_30M)),
        "1h" => Ok(("3600", SECS_1H)),
        "2h" => Ok(("7200", SECS_2H)),
        "4h" => Ok(("14400", SECS_4H)),
        "6h" => Ok(("21600", SECS_6H)),
        "1d" => Ok(("86400", crate::constants::SECS_PER_DAY)),
        "1w" | "1M" | "3M" => Err(ExchangeError::Api(format!(
            "Coinbase interval {canonical} requires aggregation; use get_ohlc"
        ))),
        other => Err(ExchangeError::Api(format!(
            "unsupported Coinbase interval: {other}"
        ))),
    }
}

#[cfg(test)]
mod tests {
    use super::{
        CANONICAL_INTERVAL_TEST_CASES, SECS_4H, canonical_interval_secs,
        canonical_to_coinbase_seconds, canonical_to_deribit_resolution, canonical_to_kucoin_type,
        kucoin_candle_time_range, parse_canonical_interval,
    };

    #[test]
    fn all_canonical_interval_cases() {
        for (input, expected) in CANONICAL_INTERVAL_TEST_CASES {
            assert_eq!(
                parse_canonical_interval(input),
                *expected,
                "input {input:?}"
            );
        }
    }

    #[test]
    fn minutes_vs_months_case_sensitive() {
        assert_eq!(parse_canonical_interval("1m"), "1m");
        assert_eq!(parse_canonical_interval("3m"), "3m");
        assert_eq!(parse_canonical_interval("1M"), "1M");
        assert_eq!(parse_canonical_interval("3M"), "3M");
    }

    #[test]
    fn kucoin_interval_mapping() {
        let cases = [
            ("1d", "1day"),
            ("1w", "1week"),
            ("1M", "1month"),
            ("4h", "4hour"),
        ];
        for (canonical, expected) in cases {
            assert_eq!(
                canonical_to_kucoin_type(canonical).unwrap(),
                expected,
                "canonical {canonical:?}"
            );
        }
        assert!(canonical_to_kucoin_type("3M").is_err());
        assert!(canonical_to_kucoin_type("unknown").is_err());
    }

    #[test]
    fn coinbase_interval_mapping_rejects_aggregated() {
        assert!(canonical_to_coinbase_seconds("1w").is_err());
        assert!(canonical_to_coinbase_seconds("1M").is_err());
        assert!(canonical_to_coinbase_seconds("3M").is_err());
        assert_eq!(
            canonical_to_coinbase_seconds("1d").unwrap(),
            ("86400", crate::constants::SECS_PER_DAY)
        );
    }

    #[test]
    fn canonical_interval_secs_kucoin_native() {
        let cases = [
            ("1m", 60_u64),
            ("3m", 180),
            ("4h", SECS_4H),
            ("1d", crate::constants::SECS_PER_DAY),
            ("1w", 7 * crate::constants::SECS_PER_DAY),
            ("1M", 30 * crate::constants::SECS_PER_DAY),
        ];
        for (canonical, expected) in cases {
            assert_eq!(
                canonical_interval_secs(canonical).unwrap(),
                expected,
                "canonical {canonical:?}"
            );
        }
        assert!(canonical_interval_secs("3M").is_err());
    }

    #[test]
    fn deribit_resolution_rejects_aggregated_intervals() {
        for interval in ["4h", "1w", "1M", "3M"] {
            assert!(
                canonical_to_deribit_resolution(interval).is_err(),
                "interval {interval}"
            );
        }
        assert_eq!(canonical_to_deribit_resolution("1d").unwrap(), "1D");
        assert_eq!(canonical_to_deribit_resolution("1h").unwrap(), "60");
        assert!(
            canonical_to_deribit_resolution("8h")
                .unwrap_err()
                .to_string()
                .contains("unsupported Deribit interval")
        );
        // Deribit API enum: 1,3,5,10,15,30,60,120,180,360,720,1D — no 240 (4h).
        for (interval, wire) in [
            ("1m", "1"),
            ("3m", "3"),
            ("5m", "5"),
            ("15m", "15"),
            ("30m", "30"),
            ("1h", "60"),
            ("2h", "120"),
            ("6h", "360"),
            ("12h", "720"),
            ("1d", "1D"),
        ] {
            assert_eq!(
                canonical_to_deribit_resolution(interval).unwrap(),
                wire,
                "interval {interval}"
            );
        }
    }

    #[test]
    fn kucoin_candle_time_range_saturating() {
        let now = 1_000_000_u64;
        let (start, end) = kucoin_candle_time_range(10, SECS_4H, now);
        assert_eq!(end, now);
        assert_eq!(start, now - 10 * SECS_4H);
        let (start_zero, end_zero) = kucoin_candle_time_range(u16::MAX, SECS_4H, 100);
        assert_eq!(end_zero, 100);
        assert_eq!(start_zero, 0);
    }
}
