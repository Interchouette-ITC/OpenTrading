// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Bollinger Bands: middle = SMA(close, period), upper/lower = middle ± mult * std(close, period).

use crate::ma;

/// One bar: middle band, upper band, lower band.
#[derive(Debug, Clone, Copy)]
pub struct BollingerPoint {
    pub middle: f64,
    pub upper: f64,
    pub lower: f64,
}

/// Bollinger Bands. Returns one point per bar; bars before `period` have middle/upper/lower = 0.0 (caller may treat as None).
#[must_use]
pub fn bollinger(closes: &[f64], period: usize, mult: f64) -> Vec<BollingerPoint> {
    if period == 0 || closes.len() < period || !mult.is_finite() {
        return closes
            .iter()
            .map(|_| BollingerPoint {
                middle: 0.0,
                upper: 0.0,
                lower: 0.0,
            })
            .collect();
    }
    let sma_out = ma::sma(closes, period);
    let n = closes.len();
    let mut out = Vec::with_capacity(n);
    for i in 0..n {
        let Some(middle) = sma_out.get(i).and_then(|o| *o) else {
            out.push(BollingerPoint {
                middle: 0.0,
                upper: 0.0,
                lower: 0.0,
            });
            continue;
        };
        let start = i.saturating_sub(period - 1);
        let window = &closes[start..=i];
        let len_f = f64::from(window.len().try_into().unwrap_or(u32::MAX));
        let variance = window
            .iter()
            .map(|x| (x - middle).mul_add(x - middle, 0.0))
            .sum::<f64>()
            / len_f;
        let std = if variance > 0.0 { variance.sqrt() } else { 0.0 };
        let half_width = mult * std;
        out.push(BollingerPoint {
            middle,
            upper: middle + half_width,
            lower: middle - half_width,
        });
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bollinger_short_input() {
        let closes = [1.0, 2.0, 3.0];
        let out = bollinger(&closes, 5, 2.0);
        assert_eq!(out.len(), 3);
    }

    #[test]
    fn bollinger_enough_input() {
        let closes: Vec<f64> = (0..30).map(|i| 100.0 + f64::from(i)).collect();
        let out = bollinger(&closes, 20, 2.0);
        assert_eq!(out.len(), closes.len());
        assert!(out[19].middle > 0.0);
        assert!(out[19].upper > out[19].middle);
        assert!(out[19].lower < out[19].middle);
    }

    #[test]
    fn bollinger_constant_price_zero_std() {
        let closes = [50.0; 25];
        let out = bollinger(&closes, 20, 2.0);
        assert_eq!(out.len(), 25);
        let p = out[24];
        assert!((p.middle - 50.0).abs() < 1e-10);
        assert!((p.upper - 50.0).abs() < 1e-10);
        assert!((p.lower - 50.0).abs() < 1e-10);
    }
}
