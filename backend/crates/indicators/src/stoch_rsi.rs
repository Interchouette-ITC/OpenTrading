// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Stochastic RSI: stochastic oscillator applied to RSI values.
//! Typical params: `rsi_period=14`, `stoch_period=14`, `smooth_k=3`, `smooth_d=3`.
//! Overbought/oversold commonly at 80/20.

use crate::rsi;

/// SMA of optional values over a window; returns None if any value in window is None or window is empty.
fn sma_option(values: &[Option<f64>], period: usize, end_idx: usize) -> Option<f64> {
    if period == 0 || end_idx + 1 < period {
        return None;
    }
    let start = end_idx + 1 - period;
    let window = &values[start..=end_idx];
    let (sum, count) = window
        .iter()
        .filter_map(|&v| v)
        .fold((0.0_f64, 0_usize), |(s, c), v| (s + v, c + 1));
    if count == period {
        Some(sum / f64::from(period.try_into().unwrap_or(u32::MAX)))
    } else {
        None
    }
}

/// Stochastic RSI: %K and %D (0–100 scale).
/// Returns (`k_values`, `d_values`) with same length as closes; None where not defined.
#[must_use]
pub fn stoch_rsi(
    closes: &[f64],
    rsi_period: usize,
    stoch_period: usize,
    smooth_k: usize,
    smooth_d: usize,
) -> (Vec<Option<f64>>, Vec<Option<f64>>) {
    let n = closes.len();
    let mut k_out = vec![None; n];
    let mut d_out = vec![None; n];

    if rsi_period == 0 || stoch_period == 0 || smooth_k == 0 || smooth_d == 0 || n <= rsi_period {
        return (k_out, d_out);
    }

    let rsi_values = rsi::rsi(closes, rsi_period);
    let raw_start = rsi_period + stoch_period - 1;
    if raw_start >= n {
        return (k_out, d_out);
    }

    let mut raw_k: Vec<Option<f64>> = (0..n).map(|_| None).collect();

    for i in raw_start..n {
        let window_start = i + 1 - stoch_period;
        let rsi_i = match rsi_values[i] {
            Some(v) if v.is_finite() => v,
            _ => continue,
        };
        let (min_r, max_r) = (window_start..=i)
            .filter_map(|j| rsi_values[j])
            .filter(|v| v.is_finite())
            .fold((f64::INFINITY, f64::NEG_INFINITY), |(mn, mx), v| {
                (mn.min(v), mx.max(v))
            });
        raw_k[i] = if max_r > min_r {
            Some((rsi_i - min_r) / (max_r - min_r) * 100.0)
        } else {
            Some(50.0)
        };
    }

    let k_start = raw_start + smooth_k - 1;
    for (i, elem) in k_out.iter_mut().enumerate().skip(k_start) {
        *elem = sma_option(&raw_k, smooth_k, i);
    }

    let d_start = k_start + smooth_d - 1;
    for (i, elem) in d_out.iter_mut().enumerate().skip(d_start) {
        *elem = sma_option(&k_out, smooth_d, i);
    }

    (k_out, d_out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stoch_rsi_short_input() {
        let closes = vec![1.0, 2.0, 3.0];
        let (k, d) = stoch_rsi(&closes, 14, 14, 3, 3);
        assert_eq!(k.len(), 3);
        assert!(k.iter().all(Option::is_none));
        assert!(d.iter().all(Option::is_none));
    }

    #[test]
    fn stoch_rsi_enough_input() {
        let closes: Vec<f64> = (0..40).map(|i| f64::from(i).mul_add(0.5, 100.0)).collect();
        let (k, d) = stoch_rsi(&closes, 14, 14, 3, 3);
        assert_eq!(k.len(), 40);
        assert_eq!(d.len(), 40);
        let has_k = k.iter().any(Option::is_some);
        let has_d = d.iter().any(Option::is_some);
        assert!(has_k);
        assert!(has_d);
    }
}
