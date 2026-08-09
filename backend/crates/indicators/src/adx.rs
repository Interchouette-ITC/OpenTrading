// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! ADX (Average Directional Index) with +DI and -DI. Wilder's RMA smoothing. Typical period 14.

use crate::ma;

/// One bar: ADX, +DI, -DI.
#[derive(Debug, Clone, Copy)]
pub struct AdxPoint {
    pub adx: f64,
    pub plus_di: f64,
    pub minus_di: f64,
}

/// +DM and -DM per bar (bar 0: zero). Wilder rules: +DM = up move if > down move else 0; -DM = down move if > up move else 0.
fn directional_movement(high: &[f64], low: &[f64]) -> (Vec<f64>, Vec<f64>) {
    if high.len() < 2 || high.len() != low.len() {
        return (Vec::new(), Vec::new());
    }
    let n = high.len();
    let mut plus_dm = vec![0.0; n];
    let mut minus_dm = vec![0.0; n];
    for i in 1..n {
        let up = high[i] - high[i - 1];
        let down = low[i - 1] - low[i];
        if up > down && up > 0.0 {
            plus_dm[i] = up;
        }
        if down > up && down > 0.0 {
            minus_dm[i] = down;
        }
    }
    (plus_dm, minus_dm)
}

/// True Range (same as ATR input).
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

/// ADX with +DI and -DI. One point per bar; early bars have zeros (caller may treat as None).
#[must_use]
pub fn adx(high: &[f64], low: &[f64], close: &[f64], period: usize) -> Vec<AdxPoint> {
    let n = high.len();
    if period == 0 || n < period {
        return (0..n)
            .map(|_| AdxPoint {
                adx: 0.0,
                plus_di: 0.0,
                minus_di: 0.0,
            })
            .collect();
    }
    let (plus_dm, minus_dm) = directional_movement(high, low);
    let tr = true_range(high, low, close);
    let rma_plus = ma::rma(&plus_dm, period);
    let rma_minus = ma::rma(&minus_dm, period);
    let rma_tr = ma::rma(&tr, period);

    let mut plus_di_vals = vec![0.0; n];
    let mut minus_di_vals = vec![0.0; n];
    let mut dx = vec![0.0; n];
    for i in period - 1..n {
        if rma_tr[i] > 0.0 {
            plus_di_vals[i] = 100.0 * rma_plus[i] / rma_tr[i];
            minus_di_vals[i] = 100.0 * rma_minus[i] / rma_tr[i];
        }
        let sum = plus_di_vals[i] + minus_di_vals[i];
        if sum > 0.0 {
            dx[i] = 100.0 * (plus_di_vals[i] - minus_di_vals[i]).abs() / sum;
        }
    }

    let first_adx_idx = 2 * period - 2;
    if first_adx_idx >= n {
        return (0..n)
            .map(|i| AdxPoint {
                adx: 0.0,
                plus_di: plus_di_vals[i],
                minus_di: minus_di_vals[i],
            })
            .collect();
    }
    let period_f = f64::from(period.try_into().unwrap_or(u32::MAX));
    let dx_sum: f64 = (period - 1..=first_adx_idx).map(|i| dx[i]).sum();
    let mut adx_vals = vec![0.0; n];
    adx_vals[first_adx_idx] = dx_sum / period_f;
    for i in first_adx_idx + 1..n {
        let prev_period_f = f64::from((period - 1).try_into().unwrap_or(u32::MAX));
        adx_vals[i] = adx_vals[i - 1].mul_add(prev_period_f, dx[i]) / period_f;
    }

    (0..n)
        .map(|i| AdxPoint {
            adx: adx_vals[i],
            plus_di: plus_di_vals[i],
            minus_di: minus_di_vals[i],
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn adx_short_input() {
        let h = [1.0, 2.0, 3.0];
        let l = [0.5, 1.0, 1.5];
        let c = [0.8, 1.5, 2.5];
        let out = adx(&h, &l, &c, 14);
        assert_eq!(out.len(), 3);
    }

    #[test]
    fn adx_enough_input() {
        let n = 40;
        let high: Vec<f64> = (0..n)
            .map(|i| f64::from(i.try_into().unwrap_or(u32::MAX)).mul_add(0.5, 100.0))
            .collect();
        let low: Vec<f64> = (0..n)
            .map(|i| f64::from(i.try_into().unwrap_or(u32::MAX)).mul_add(-0.3, 99.0))
            .collect();
        let close: Vec<f64> = (0..n)
            .map(|i| f64::from(i.try_into().unwrap_or(u32::MAX)).mul_add(0.4, 99.5))
            .collect();
        let out = adx(&high, &low, &close, 14);
        assert_eq!(out.len(), n);
        assert!(out[26].adx >= 0.0);
        assert!(out[26].plus_di >= 0.0);
        assert!(out[26].minus_di >= 0.0);
    }
}
