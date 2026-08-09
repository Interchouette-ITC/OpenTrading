// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Breakout indicator: flags bars where close breaks N-period high or low.
//! N-period high/low use the window [i - period, i) (no look-ahead).
//! Optional smoothing: EMA of the raw 1/-1/0 signal for a smoother, less jagged line.

/// Returns one value per bar: 1.0 (up break), -1.0 (down break), 0.0 (none), NaN for i < period.
///
/// If `smooth_bars` >= 2, values are smoothed with an EMA (alpha = `2/(1+smooth_bars)`).
#[must_use]
pub fn breakout(
    high: &[f64],
    low: &[f64],
    close: &[f64],
    period: usize,
    smooth_bars: usize,
) -> Vec<f64> {
    let n = high.len();
    if period == 0 || n != low.len() || n != close.len() || n < period {
        return high.iter().map(|_| f64::NAN).collect();
    }
    let mut raw = vec![f64::NAN; n];
    for i in period..n {
        let window_high = high[i - period..i]
            .iter()
            .fold(f64::NEG_INFINITY, |a, &b| a.max(b));
        let window_low = low[i - period..i]
            .iter()
            .fold(f64::INFINITY, |a, &b| a.min(b));
        raw[i] = if close[i] > window_high {
            1.0
        } else if close[i] < window_low {
            -1.0
        } else {
            0.0
        };
    }
    if smooth_bars < 2 {
        return raw;
    }
    let alpha = 2.0 / (f64::from(smooth_bars.try_into().unwrap_or(u32::MAX)) + 1.0);
    let mut out = raw.clone();
    for i in (period + 1)..n {
        out[i] = (raw[i] - out[i - 1]).mul_add(alpha, out[i - 1]);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn short_input() {
        let h = [1.0, 2.0];
        let l = [0.5, 1.0];
        let c = [0.8, 1.5];
        let out = breakout(&h, &l, &c, 2, 1);
        assert_eq!(out.len(), 2);
        assert!(out[0].is_nan());
        assert!(out[1].is_nan());
    }

    #[test]
    fn up_breakout() {
        let high = [10.0, 11.0, 12.0, 13.0, 14.0];
        let low = [9.0, 10.0, 11.0, 12.0, 13.0];
        let close = [9.5, 10.5, 11.5, 12.5, 15.0];
        let out = breakout(&high, &low, &close, 3, 1);
        assert_eq!(out.len(), 5);
        assert!(out[0].is_nan());
        assert!(out[1].is_nan());
        assert!(out[2].is_nan());
        assert!((out[3] - 1.0).abs() < 1e-10);
        assert!((out[4] - 1.0).abs() < 1e-10);
    }

    #[test]
    fn down_breakout() {
        let high = [10.0, 11.0, 12.0];
        let low = [9.0, 10.0, 8.0];
        let close = [9.5, 10.5, 8.5];
        let out = breakout(&high, &low, &close, 2, 1);
        assert_eq!(out.len(), 3);
        assert!(out[0].is_nan());
        assert!(out[1].is_nan());
        assert!((out[2] - (-1.0)).abs() < 1e-10);
    }
}
