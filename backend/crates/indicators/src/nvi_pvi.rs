// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Negative Volume Index (NVI) and Positive Volume Index (PVI). Two cumulative series.

use crate::Ohlcv;

/// NVI and PVI per bar. Initial value 1000 for both; then cumulate by volume condition.
#[must_use]
pub fn nvi_pvi(ohlcv: &[Ohlcv]) -> (Vec<f64>, Vec<f64>) {
    const INITIAL: f64 = 1000.0;
    if ohlcv.is_empty() {
        return (Vec::new(), Vec::new());
    }
    let mut nvi = vec![INITIAL; ohlcv.len()];
    let mut pvi = vec![INITIAL; ohlcv.len()];
    for i in 1..ohlcv.len() {
        let prev_vol = ohlcv[i - 1].volume;
        let vol = ohlcv[i].volume;
        let prev_close = ohlcv[i - 1].close;
        let close = ohlcv[i].close;
        let ratio = if prev_close == 0.0 {
            1.0
        } else {
            close / prev_close
        };
        nvi[i] = if vol < prev_vol {
            nvi[i - 1] * ratio
        } else {
            nvi[i - 1]
        };
        pvi[i] = if vol > prev_vol {
            pvi[i - 1] * ratio
        } else {
            pvi[i - 1]
        };
    }
    (nvi, pvi)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::Ohlcv;

    #[test]
    fn nvi_pvi_empty() {
        let (n, p) = nvi_pvi(&[]);
        assert_eq!(n, Vec::new());
        assert_eq!(p, Vec::new());
    }

    #[test]
    fn nvi_pvi_single() {
        let ohlcv = [Ohlcv::new(100.0, 101.0, 99.0, 100.0, 500.0)];
        let (n, p) = nvi_pvi(&ohlcv);
        assert_eq!(n.len(), 1);
        assert_eq!(p.len(), 1);
        assert!((n[0] - 1000.0).abs() < 1e-10);
        assert!((p[0] - 1000.0).abs() < 1e-10);
    }
}
