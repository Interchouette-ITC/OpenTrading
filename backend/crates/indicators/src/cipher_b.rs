// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! VMC Cipher B style: `WaveTrend` oscillator plus divergence arrows.
//! `WaveTrend`: channel 9, avg 12, ma 3. Divergence: pivot on bar low/high, price vs WT1.

use crate::Ohlcv;

const CHLEN: usize = 9;
const AVG: usize = 12;
const MALEN: usize = 3;
const PIVOT_LOOKBACK: usize = 1;
const MIN_BARS_BETWEEN_PIVOTS: usize = 3;
const BULLISH_WT_TOLERANCE: f64 = 60.0;

fn ema(src: &[f64], period: usize) -> Vec<f64> {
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

fn sma(src: &[f64], period: usize) -> Vec<f64> {
    if src.is_empty() || period == 0 || src.len() < period {
        return vec![0.0; src.len()];
    }
    let mut out = vec![0.0; src.len()];
    let mut sum: f64 = src[..period].iter().sum();
    let period_f = f64::from(period.try_into().unwrap_or(u32::MAX));
    out[period - 1] = sum / period_f;
    for i in period..src.len() {
        sum += src[i] - src[i - period];
        out[i] = sum / period_f;
    }
    out
}

/// `WaveTrend` oscillator: WT1 (main) and WT2 (signal). Same length as ohlcv; early bars None.
pub fn wavetrend(ohlcv: &[Ohlcv]) -> (Vec<Option<f64>>, Vec<Option<f64>>) {
    let n = ohlcv.len();
    let mut wt1_out = vec![None; n];
    let mut wt2_out = vec![None; n];

    if n < CHLEN {
        return (wt1_out, wt2_out);
    }

    let hlc3: Vec<f64> = ohlcv
        .iter()
        .map(|c| (c.high + c.low + c.close) / 3.0)
        .collect();

    let esa = ema(&hlc3, CHLEN);
    let abs_dev: Vec<f64> = hlc3
        .iter()
        .zip(esa.iter())
        .map(|(h, e)| (h - e).abs())
        .collect();
    let de = ema(&abs_dev, CHLEN);

    let ci: Vec<f64> = hlc3
        .iter()
        .zip(esa.iter())
        .zip(de.iter())
        .map(|((h, e), d)| {
            if *d > 1e-20 {
                (h - e) / (0.015 * d)
            } else {
                0.0
            }
        })
        .collect();

    let wt1 = ema(&ci, AVG);
    let wt2 = sma(&wt1, MALEN);

    let first_valid = CHLEN.saturating_add(AVG).saturating_sub(1).max(MALEN - 1);
    for (i, elem) in wt1_out.iter_mut().enumerate().skip(first_valid) {
        *elem = Some(wt1[i]);
    }
    let first_valid_wt2 = first_valid + MALEN - 1;
    for (i, elem) in wt2_out.iter_mut().enumerate().skip(first_valid_wt2) {
        *elem = Some(wt2[i]);
    }

    (wt1_out, wt2_out)
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DivergenceKind {
    Bullish = 0,
    Bearish = 1,
}

type PivotPoint = (usize, f64, f64);

fn is_pivot_low(lows: &[f64], i: usize, left: usize, right: usize) -> bool {
    if i < left || i + right >= lows.len() {
        return false;
    }
    let mid = lows[i];
    lows[i - left..=i + right].iter().all(|&v| v >= mid)
}

fn is_pivot_high(highs: &[f64], i: usize, left: usize, right: usize) -> bool {
    if i < left || i + right >= highs.len() {
        return false;
    }
    let mid = highs[i];
    highs[i - left..=i + right].iter().all(|&v| v <= mid)
}

/// Collects all pivot lows (index, low, wt) and pivot highs (index, high, wt) in time order.
fn collect_pivots(
    ohlcv: &[Ohlcv],
    wt1: &[Option<f64>],
    left: usize,
    right: usize,
) -> (Vec<PivotPoint>, Vec<PivotPoint>) {
    let n = ohlcv.len();
    let mut pivot_lows = Vec::new();
    let mut pivot_highs = Vec::new();
    if n != wt1.len() || n < left + right + 1 {
        return (pivot_lows, pivot_highs);
    }
    let lows: Vec<f64> = ohlcv.iter().map(|c| c.low).collect();
    let highs: Vec<f64> = ohlcv.iter().map(|c| c.high).collect();
    let wt1_vals: Vec<f64> = wt1.iter().map(|o| o.unwrap_or(f64::NAN)).collect();
    for i in left..(n.saturating_sub(right)) {
        if is_pivot_low(&lows, i, left, right) {
            let w = wt1_vals[i];
            if w.is_finite() {
                pivot_lows.push((i, lows[i], w));
            }
        }
        if is_pivot_high(&highs, i, left, right) {
            let w = wt1_vals[i];
            if w.is_finite() {
                pivot_highs.push((i, highs[i], w));
            }
        }
    }
    (pivot_lows, pivot_highs)
}

/// Regular divergence: bullish when any earlier pivot low has higher price low and WT within tolerance. Bearish when any earlier pivot high has lower price high and lower WT. Fallback: if no bullish but we have a lower low vs earlier pivot, mark one bullish. Each bar gets at most one arrow (no bar marked both).
fn divergences(
    ohlcv: &[Ohlcv],
    wt1: &[Option<f64>],
    left: usize,
    right: usize,
) -> (Vec<usize>, Vec<DivergenceKind>) {
    let (pivot_lows, pivot_highs) = collect_pivots(ohlcv, wt1, left, right);
    let mut indices = Vec::new();
    let mut kinds = Vec::new();
    let mut any_bullish = false;
    for (k, &(i_cur, low_cur, w_cur)) in pivot_lows.iter().enumerate().skip(1) {
        if indices.contains(&i_cur) {
            continue;
        }
        for &(i_prev, low_prev, w_prev) in pivot_lows.iter().take(k) {
            if i_cur >= i_prev + MIN_BARS_BETWEEN_PIVOTS
                && low_cur < low_prev
                && w_cur >= w_prev - BULLISH_WT_TOLERANCE
            {
                indices.push(i_cur);
                kinds.push(DivergenceKind::Bullish);
                any_bullish = true;
                break;
            }
        }
    }
    if !any_bullish && pivot_lows.len() >= 2 {
        'fallback: for (k, &(i_cur, low_cur, _)) in pivot_lows.iter().enumerate().skip(1) {
            if indices.contains(&i_cur) {
                continue;
            }
            for &(i_prev, low_prev, _) in pivot_lows.iter().take(k) {
                if i_cur >= i_prev + MIN_BARS_BETWEEN_PIVOTS && low_cur < low_prev {
                    indices.push(i_cur);
                    kinds.push(DivergenceKind::Bullish);
                    break 'fallback;
                }
            }
        }
    }
    for (k, &(i_cur, high_cur, w_cur)) in pivot_highs.iter().enumerate().skip(1) {
        if indices.contains(&i_cur) {
            continue;
        }
        for &(i_prev, high_prev, w_prev) in pivot_highs.iter().take(k) {
            if i_cur >= i_prev + MIN_BARS_BETWEEN_PIVOTS && high_cur > high_prev && w_cur < w_prev {
                indices.push(i_cur);
                kinds.push(DivergenceKind::Bearish);
                break;
            }
        }
    }
    (indices, kinds)
}

/// Full Cipher B: `WaveTrend` + divergence arrows (price vs WT1). Regular divergence only; one arrow per detected divergence.
#[must_use]
pub fn cipher_b(ohlcv: &[Ohlcv]) -> CipherBResult {
    let (wt1, wt2) = wavetrend(ohlcv);
    let (div_indices, div_kinds) = divergences(ohlcv, &wt1, PIVOT_LOOKBACK, PIVOT_LOOKBACK);
    CipherBResult {
        wt1,
        wt2,
        div_indices,
        div_kinds,
    }
}

pub struct CipherBResult {
    pub wt1: Vec<Option<f64>>,
    pub wt2: Vec<Option<f64>>,
    pub div_indices: Vec<usize>,
    pub div_kinds: Vec<DivergenceKind>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn wavetrend_short() {
        let ohlcv = [
            Ohlcv::new(1.0, 2.0, 0.5, 1.5, 100.0),
            Ohlcv::new(1.5, 2.5, 1.0, 2.0, 100.0),
        ];
        let (wt1, wt2) = wavetrend(&ohlcv);
        assert_eq!(wt1.len(), 2);
        assert_eq!(wt2.len(), 2);
        assert!(wt1.iter().all(Option::is_none));
        assert!(wt2.iter().all(Option::is_none));
    }

    #[test]
    fn wavetrend_enough_bars() {
        let ohlcv: Vec<Ohlcv> = (0..40)
            .map(|i| {
                let c = f64::from(i).mul_add(0.5, 100.0);
                Ohlcv::new(c - 0.2, c + 0.2, c - 0.3, c, 100.0)
            })
            .collect();
        let (wt1, wt2) = wavetrend(&ohlcv);
        assert_eq!(wt1.len(), 40);
        assert!(wt1.iter().any(Option::is_some));
        assert!(wt2.iter().any(Option::is_some));
    }

    #[test]
    fn divergence_produces_arrows() {
        let mut ohlcv: Vec<Ohlcv> = Vec::with_capacity(70);
        let base = 100.0;
        for i in 0..70 {
            let (o, h, l, c) = if i < 22 {
                (
                    f64::from(i.try_into().unwrap_or(u32::MAX)).mul_add(0.3, base),
                    f64::from(i.try_into().unwrap_or(u32::MAX)).mul_add(0.3, base) + 0.5,
                    f64::from(i.try_into().unwrap_or(u32::MAX)).mul_add(0.3, base) - 0.2,
                    f64::from(i.try_into().unwrap_or(u32::MAX)).mul_add(0.3, base) + 0.2,
                )
            } else if i <= 26 {
                let down = f64::from((i - 22).try_into().unwrap_or(u32::MAX)) * 0.4;
                (
                    ohlcv[i - 1].close,
                    base + 6.6 - down + 0.3,
                    base + 6.6 - down - 0.2,
                    base + 6.6 - down,
                )
            } else if i <= 35 {
                let up = f64::from((i - 26).try_into().unwrap_or(u32::MAX)) * 0.2;
                (
                    ohlcv[i - 1].close,
                    ohlcv[i - 1].close + 0.3,
                    ohlcv[i - 1].close - 0.1,
                    ohlcv[i - 1].close + up,
                )
            } else if i <= 45 {
                let down = f64::from((i - 35).try_into().unwrap_or(u32::MAX)) * 0.35;
                (
                    ohlcv[i - 1].close,
                    ohlcv[i - 1].close + 0.2,
                    ohlcv[i - 1].close - 0.3,
                    (ohlcv[26].low + 1.0) - down,
                )
            } else {
                (
                    ohlcv[i - 1].close,
                    ohlcv[i - 1].close + 0.2,
                    ohlcv[i - 1].close - 0.1,
                    ohlcv[i - 1].close + 0.1,
                )
            };
            let (h, l) = (o.max(h).max(c) + 0.1, o.min(l).min(c) - 0.1);
            ohlcv.push(Ohlcv::new(o, h, l, c, 100.0));
        }
        let result = cipher_b(&ohlcv);
        assert!(
            !result.div_indices.is_empty(),
            "expected at least one divergence; got {} pivots",
            result.div_indices.len()
        );
    }
}
