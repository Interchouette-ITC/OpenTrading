// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! On-Balance Volume (OBV). Cumulative volume flow.

use crate::Ohlcv;

/// OBV per bar. First bar uses first volume as initial OBV; then add/subtract volume by close direction.
#[must_use]
pub fn obv(ohlcv: &[Ohlcv]) -> Vec<f64> {
    if ohlcv.is_empty() {
        return Vec::new();
    }
    let mut out = vec![0.0; ohlcv.len()];
    out[0] = ohlcv[0].volume;
    for i in 1..ohlcv.len() {
        let prev_close = ohlcv[i - 1].close;
        let close = ohlcv[i].close;
        let vol = ohlcv[i].volume;
        out[i] = out[i - 1]
            + if close > prev_close {
                vol
            } else if close < prev_close {
                -vol
            } else {
                0.0
            };
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::Ohlcv;

    #[test]
    fn obv_empty() {
        assert_eq!(obv(&[]), Vec::new());
    }

    #[test]
    fn obv_single() {
        let ohlcv = [Ohlcv::new(100.0, 101.0, 99.0, 100.0, 500.0)];
        let out = obv(&ohlcv);
        assert_eq!(out.len(), 1);
        assert!((out[0] - 500.0).abs() < 1e-10);
    }
}
