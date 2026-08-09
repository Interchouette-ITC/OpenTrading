// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Shared moving averages: SMA, EMA, RMA (Wilder). Used by MACD, Bollinger, ATR, ADX.

/// Simple moving average. None until period bars are available.
pub fn sma(src: &[f64], period: usize) -> Vec<Option<f64>> {
    if period == 0 || src.len() < period {
        return src.iter().map(|_| None).collect();
    }
    let period_f = f64::from(period.try_into().unwrap_or(u32::MAX));
    let mut out: Vec<Option<f64>> = (0..period - 1).map(|_| None).collect();
    let mut sum: f64 = src[..period].iter().sum();
    out.push(Some(sum / period_f));
    for i in period..src.len() {
        sum = sum - src[i - period] + src[i];
        out.push(Some(sum / period_f));
    }
    out
}

/// EMA: first value = src[0], then alpha * src + (1 - alpha) * `ema_prev` (ta.ema).
pub fn ema(src: &[f64], period: usize) -> Vec<f64> {
    if src.is_empty() || period == 0 {
        return Vec::new();
    }
    let k = 2.0 / (f64::from(period.try_into().unwrap_or(u32::MAX)) + 1.0);
    let mut out = vec![0.0; src.len()];
    out[0] = src[0];
    for (i, &x) in src.iter().enumerate().skip(1) {
        out[i] = (x - out[i - 1]).mul_add(k, out[i - 1]);
    }
    out
}

/// Wilder's RMA (smoothed): first value = mean of first `period` values, then (`rma_prev` * (period - 1) + src) / period.
pub fn rma(src: &[f64], period: usize) -> Vec<f64> {
    if src.len() < period || period == 0 {
        return Vec::new();
    }
    let n = src.len();
    let mut out = vec![0.0; n];
    let period_f = f64::from(period.try_into().unwrap_or(u32::MAX));
    let sum: f64 = src[..period].iter().sum();
    out[period - 1] = sum / period_f;
    for i in period..n {
        let prev_period_f = f64::from((period - 1).try_into().unwrap_or(u32::MAX));
        out[i] = out[i - 1].mul_add(prev_period_f, src[i]) / period_f;
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sma_short_input() {
        let src = [1.0, 2.0, 3.0];
        let out = sma(&src, 5);
        assert_eq!(out.len(), 3);
        assert!(out.iter().all(Option::is_none));
    }

    #[test]
    fn sma_exact_period() {
        let src = [1.0, 2.0, 3.0];
        let out = sma(&src, 3);
        assert_eq!(out.len(), 3);
        assert!(out[0].is_none());
        assert!(out[1].is_none());
        assert_eq!(out[2], Some(2.0));
    }

    #[test]
    fn ema_empty() {
        let out = ema(&[], 14);
        assert_eq!(out, Vec::new());
    }

    #[test]
    fn ema_one_value() {
        let out = ema(&[100.0], 14);
        assert_eq!(out.len(), 1);
        assert!((out[0] - 100.0).abs() < 1e-10);
    }

    #[test]
    fn rma_short_input() {
        let out = rma(&[1.0, 2.0], 14);
        assert_eq!(out, Vec::new());
    }

    #[test]
    fn rma_period_filled() {
        let src: Vec<f64> = (0..20).map(f64::from).collect();
        let out = rma(&src, 5);
        assert_eq!(out.len(), 20);
        let expected = (0.0 + 1.0 + 2.0 + 3.0 + 4.0) / 5.0;
        assert!((out[4] - expected).abs() < 1e-10);
    }
}
