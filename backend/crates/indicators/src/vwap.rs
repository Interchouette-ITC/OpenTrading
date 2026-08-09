// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Volume Weighted Average Price (VWAP). Session-based: reset by day.

use crate::Ohlcv;

const SECS_PER_DAY: i64 = 86_400;

fn typical_price(c: &Ohlcv) -> f64 {
    (c.high + c.low + c.close) / 3.0
}

/// VWAP per bar. Resets when day (`times_utc_sec` / `SECS_PER_DAY`) changes.
/// If `times_utc_sec` is empty or length differs from ohlcv, treats whole series as one session.
#[must_use]
pub fn vwap(ohlcv: &[Ohlcv], times_utc_sec: &[i64]) -> Vec<f64> {
    if ohlcv.is_empty() {
        return Vec::new();
    }
    let use_sessions = times_utc_sec.len() == ohlcv.len();
    let mut out = Vec::with_capacity(ohlcv.len());
    let mut cum_tp_vol = 0.0;
    let mut cum_vol = 0.0;
    let mut prev_day: Option<i64> = None;
    for (i, c) in ohlcv.iter().enumerate() {
        if use_sessions {
            let day = times_utc_sec[i] / SECS_PER_DAY;
            if prev_day.is_some_and(|d| d != day) {
                cum_tp_vol = 0.0;
                cum_vol = 0.0;
            }
            prev_day = Some(day);
        }
        let tp = typical_price(c);
        cum_tp_vol = tp.mul_add(c.volume, cum_tp_vol);
        cum_vol += c.volume;
        out.push(if cum_vol == 0.0 {
            tp
        } else {
            cum_tp_vol / cum_vol
        });
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::Ohlcv;

    #[test]
    fn vwap_empty() {
        assert_eq!(vwap(&[], &[]), Vec::new());
    }

    #[test]
    fn vwap_single_session() {
        let ohlcv = [
            Ohlcv::new(100.0, 101.0, 99.0, 100.0, 100.0),
            Ohlcv::new(100.0, 102.0, 100.0, 101.0, 100.0),
        ];
        let times = [0_i64, 3600];
        let out = vwap(&ohlcv, &times);
        assert_eq!(out.len(), 2);
    }
}
