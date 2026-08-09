// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Volume Price Trend (VPT). Cumulative of volume * (close - `prev_close`) / `prev_close`.

use crate::Ohlcv;

/// VPT per bar. First bar: VPT = 0.
#[must_use]
pub fn volume_price_trend(ohlcv: &[Ohlcv]) -> Vec<f64> {
    if ohlcv.is_empty() {
        return Vec::new();
    }
    let mut out = vec![0.0; ohlcv.len()];
    for i in 1..ohlcv.len() {
        let prev_close = ohlcv[i - 1].close;
        let close = ohlcv[i].close;
        let vol = ohlcv[i].volume;
        let change_pct = if prev_close == 0.0 {
            0.0
        } else {
            (close - prev_close) / prev_close
        };
        out[i] = vol.mul_add(change_pct, out[i - 1]);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::Ohlcv;

    #[test]
    fn vpt_empty() {
        assert_eq!(volume_price_trend(&[]), Vec::new());
    }

    #[test]
    fn vpt_two_bars() {
        let ohlcv = [
            Ohlcv::new(100.0, 101.0, 99.0, 100.0, 1000.0),
            Ohlcv::new(100.0, 102.0, 100.0, 101.0, 500.0),
        ];
        let out = volume_price_trend(&ohlcv);
        assert_eq!(out.len(), 2);
        assert!(out[0].abs() < 1e-10);
        let expected = 500.0f64.mul_add(0.01, 0.0);
        assert!((out[1] - expected).abs() < 1e-10);
    }
}
