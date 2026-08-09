// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Ease of Movement (EOM). Distance / box ratio, then smoothed. Period typically 14.

use crate::Ohlcv;
use crate::ma;

const fn midpoint(c: &Ohlcv) -> f64 {
    f64::midpoint(c.high, c.low)
}

/// EOM raw: (midpoint - `prev_midpoint`) / (volume / (high - low)); avoid div by zero.
fn eom_raw(ohlcv: &[Ohlcv]) -> Vec<Option<f64>> {
    if ohlcv.len() < 2 {
        return ohlcv.iter().map(|_| None).collect();
    }
    let mut out = vec![None; ohlcv.len()];
    for i in 1..ohlcv.len() {
        let dist = midpoint(&ohlcv[i]) - midpoint(&ohlcv[i - 1]);
        let range = ohlcv[i].high - ohlcv[i].low;
        let box_ratio = if range == 0.0 || ohlcv[i].volume == 0.0 {
            continue;
        } else {
            ohlcv[i].volume / range
        };
        out[i] = Some(dist / box_ratio);
    }
    out
}

/// EOM smoothed by SMA(period). None until period filled.
#[must_use]
pub fn ease_of_movement(ohlcv: &[Ohlcv], period: usize) -> Vec<Option<f64>> {
    let raw: Vec<f64> = eom_raw(ohlcv)
        .into_iter()
        .map(|o| o.unwrap_or(0.0))
        .collect();
    if period == 0 || raw.is_empty() {
        return raw.into_iter().map(|_| None).collect();
    }
    ma::sma(&raw, period)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::Ohlcv;

    #[test]
    fn eom_short_input() {
        let ohlcv = [
            Ohlcv::new(100.0, 101.0, 99.0, 100.5, 1000.0),
            Ohlcv::new(100.5, 102.0, 100.0, 101.0, 1000.0),
        ];
        let out = ease_of_movement(&ohlcv, 14);
        assert_eq!(out.len(), 2);
    }
}
