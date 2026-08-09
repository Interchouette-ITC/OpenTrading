// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! ATR (Average True Range). Wilder's smoothing (RMA) of True Range. Typical period 14.

use crate::ma;

/// True Range per bar. First bar: high - low; then max(high-low, |high-prev_close|, |low-prev_close|).
fn true_range(high: &[f64], low: &[f64], close: &[f64]) -> Vec<f64> {
    if high.is_empty() || high.len() != low.len() || high.len() != close.len() {
        return Vec::new();
    }
    let n = high.len();
    let mut tr = vec![0.0; n];
    tr[0] = high[0] - low[0];
    for i in 1..n {
        let hl = high[i] - low[i];
        let hc = (high[i] - close[i - 1]).abs();
        let lc = (low[i] - close[i - 1]).abs();
        tr[i] = hl.max(hc).max(lc);
    }
    tr
}

/// ATR: RMA of True Range. Returns one value per bar; first (period - 1) bars are 0.0 (caller may use NaN).
#[must_use]
pub fn atr(high: &[f64], low: &[f64], close: &[f64], period: usize) -> Vec<f64> {
    if period == 0 || high.len() < period {
        return high.iter().map(|_| 0.0).collect();
    }
    let tr = true_range(high, low, close);
    ma::rma(&tr, period)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn atr_short_input() {
        let h = [1.0, 2.0];
        let l = [0.5, 1.0];
        let c = [0.8, 1.5];
        let out = atr(&h, &l, &c, 14);
        assert_eq!(out.len(), 2);
    }

    #[test]
    fn atr_enough_input() {
        let n = 20;
        let high: Vec<f64> = (0..n)
            .map(|i| 100.0 + f64::from(i.try_into().unwrap_or(u32::MAX)))
            .collect();
        let low: Vec<f64> = (0..n)
            .map(|i| f64::from(i.try_into().unwrap_or(u32::MAX)).mul_add(-0.5, 99.0))
            .collect();
        let close: Vec<f64> = (0..n)
            .map(|i| f64::from(i.try_into().unwrap_or(u32::MAX)).mul_add(0.5, 99.5))
            .collect();
        let out = atr(&high, &low, &close, 5);
        assert_eq!(out.len(), n);
        assert!(out[4] > 0.0);
        assert!(out[19] > 0.0);
    }
}
