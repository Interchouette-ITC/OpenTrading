// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! API server defaults and limits. Single place for handler constants.

use std::time::Duration;

/// Max size for LLM request payload: HTTP body (`PayloadConfig`) and WebSocket first frame. Kept moderate to avoid oversized single messages.
pub const LLM_MAX_PAYLOAD_SIZE: usize = 30 * 1024 * 1024;

/// Capacity of the tick broadcast channel.
pub const TICK_BROADCAST_CAPACITY: usize = 256;

/// Minimum ms between snapshot pushes.
pub const PUSH_THROTTLE_MS: u64 = 500;

/// Mid-bar refresh interval when candle interval is 1m, 3m, 5m, or 15m.
pub const OHLC_REFRESH_SECS_20: Duration = Duration::from_secs(20);
/// Mid-bar refresh interval when candle interval is 8h, 12h, or 1d.
pub const OHLC_REFRESH_MINS_5: Duration = Duration::from_mins(5);
/// Mid-bar refresh interval when candle interval is 1w, 1M, or 3M.
pub const OHLC_REFRESH_MINS_15: Duration = Duration::from_mins(15);
/// Default mid-bar refresh interval when interval is unknown.
pub const OHLC_REFRESH_MINS_1: Duration = Duration::from_mins(1);
/// Wait after the expected bar close before fetching so the exchange can settle.
pub const OHLC_CLOSE_SETTLE: Duration = Duration::from_secs(1);
/// Gap between close-fetch retries while waiting for the exchange to roll the forming bar.
pub const OHLC_CLOSE_RETRY: Duration = Duration::from_millis(500);
/// Max time after the first close fetch to keep retrying for a rolled forming bar.
pub const OHLC_CLOSE_RETRY_BUDGET: Duration = Duration::from_secs(8);

/// Returns the mid-bar refresh interval for the given candle interval string.
#[must_use]
pub fn ohlc_refresh_interval_for(interval: &str) -> Duration {
    match interval {
        "1m" | "3m" | "5m" | "15m" => OHLC_REFRESH_SECS_20,
        "8h" | "12h" | "1d" => OHLC_REFRESH_MINS_5,
        "1w" | "1M" | "3M" => OHLC_REFRESH_MINS_15,
        _ => OHLC_REFRESH_MINS_1,
    }
}

/// Bar length in seconds for intervals that align cleanly on the Unix epoch.
#[must_use]
pub fn ohlc_bar_secs(interval: &str) -> Option<u64> {
    match interval {
        "1m" => Some(60),
        "3m" => Some(180),
        "5m" => Some(300),
        "15m" => Some(900),
        "30m" => Some(1_800),
        "1h" => Some(3_600),
        "2h" => Some(7_200),
        "4h" => Some(14_400),
        "6h" => Some(21_600),
        "8h" => Some(28_800),
        "12h" => Some(43_200),
        "1d" => Some(86_400),
        _ => None,
    }
}

/// Delay from `now_secs` until the next bar-close OHLC fetch (close + settle).
///
/// Falls back to the mid-bar refresh period when the interval has no epoch-aligned bar length.
#[must_use]
pub fn delay_until_ohlc_close_fetch(interval: &str, now_secs: u64) -> Duration {
    let Some(bar_secs) = ohlc_bar_secs(interval) else {
        return ohlc_refresh_interval_for(interval);
    };
    let rem = now_secs % bar_secs;
    let until_close_secs = if rem == 0 { 0 } else { bar_secs - rem };
    Duration::from_secs(until_close_secs) + OHLC_CLOSE_SETTLE
}

/// Expected forming-bar `open_time` (ms) for the bar that contains `now_secs`.
#[must_use]
pub fn expected_forming_open_time_ms(interval: &str, now_secs: u64) -> Option<i64> {
    let bar_secs = ohlc_bar_secs(interval)?;
    let open_secs = now_secs.div_euclid(bar_secs).saturating_mul(bar_secs);
    i64::try_from(open_secs.saturating_mul(1_000)).ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn delay_until_close_fetch_waits_settle_on_boundary() {
        // 1_700_000_040 % 60 == 0 → already on a bar boundary.
        assert_eq!(
            delay_until_ohlc_close_fetch("1m", 1_700_000_040),
            OHLC_CLOSE_SETTLE
        );
    }

    #[test]
    fn delay_until_close_fetch_waits_remainder_plus_settle() {
        // 1_700_000_000 % 60 == 20 → 40s until close + 1s settle.
        assert_eq!(
            delay_until_ohlc_close_fetch("1m", 1_700_000_000),
            Duration::from_secs(41)
        );
    }

    #[test]
    fn delay_until_close_fetch_falls_back_for_week() {
        assert_eq!(
            delay_until_ohlc_close_fetch("1w", 1_700_000_000),
            OHLC_REFRESH_MINS_15
        );
    }

    #[test]
    fn expected_forming_open_time_ms_aligns_to_bar() {
        // 1_700_000_041 → bar open at 1_700_000_040s → 1_700_000_040_000 ms.
        assert_eq!(
            expected_forming_open_time_ms("1m", 1_700_000_041),
            Some(1_700_000_040_000)
        );
        assert_eq!(expected_forming_open_time_ms("1w", 1_700_000_000), None);
    }
}
