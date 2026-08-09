// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! MACD (Moving Average Convergence Divergence).

use crate::ma;

/// MACD result per bar: macd line, signal line, histogram.
#[derive(Debug, Clone, Copy)]
pub struct MacdPoint {
    pub macd: f64,
    pub signal: f64,
    pub histogram: f64,
}

/// MACD with configurable fast, slow, signal periods. One point per bar from index 0.
#[must_use]
pub fn macd(closes: &[f64], fast: usize, slow: usize, signal: usize) -> Vec<MacdPoint> {
    if fast == 0 || slow == 0 || signal == 0 || closes.is_empty() {
        return Vec::new();
    }
    let fast_ema = ma::ema(closes, fast);
    let slow_ema = ma::ema(closes, slow);
    let macd_line: Vec<f64> = fast_ema
        .iter()
        .zip(slow_ema.iter())
        .map(|(f, s)| f - s)
        .collect();
    let signal_ema = ma::ema(&macd_line, signal);
    closes
        .iter()
        .enumerate()
        .map(|(i, _)| {
            let m = macd_line[i];
            let sig = signal_ema[i];
            MacdPoint {
                macd: m,
                signal: sig,
                histogram: m - sig,
            }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn macd_one_point_per_bar() {
        let closes = [1.0, 2.0];
        let out = macd(&closes, 12, 26, 9);
        assert_eq!(out.len(), 2);
    }

    #[test]
    fn macd_default_periods() {
        let closes: Vec<f64> = (0..50).map(|i| f64::from(i).mul_add(0.5, 100.0)).collect();
        let out = macd(&closes, 12, 26, 9);
        assert_eq!(out.len(), closes.len());
    }
}
