// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! MFI (Money Flow Index). Uses typical price and volume. Default period 14.

use crate::Ohlcv;

/// Typical price = (high + low + close) / 3. Raw money flow = typical price * volume.
fn typical_price_and_flow(ohlcv: &[Ohlcv]) -> Vec<(f64, f64)> {
    ohlcv
        .iter()
        .map(|c| {
            let tp = (c.high + c.low + c.close) / 3.0;
            (tp, tp * c.volume)
        })
        .collect()
}

/// MFI values per bar. Returns None for bars before period is filled.
#[must_use]
pub fn mfi(ohlcv: &[Ohlcv], period: usize) -> Vec<Option<f64>> {
    if period == 0 || ohlcv.len() <= period {
        return ohlcv.iter().map(|_| None).collect();
    }
    let tf: Vec<(f64, f64)> = typical_price_and_flow(ohlcv);
    let mut out = vec![None; ohlcv.len()];
    for i in period..ohlcv.len() {
        let window = &tf[i.saturating_sub(period)..=i];
        let mut pos_flow = 0.0;
        let mut neg_flow = 0.0;
        for w in window.windows(2) {
            if w[1].0 > w[0].0 {
                pos_flow += w[1].1;
            } else if w[1].0 < w[0].0 {
                neg_flow += w[1].1;
            }
        }
        out[i] = if neg_flow == 0.0 {
            Some(100.0)
        } else {
            let ratio = pos_flow / neg_flow;
            Some(100.0 - (100.0 / (1.0 + ratio)))
        };
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::Ohlcv;

    #[test]
    fn mfi_short_input() {
        let ohlcv = [
            Ohlcv::new(100.0, 101.0, 99.0, 100.5, 1000.0),
            Ohlcv::new(100.5, 102.0, 100.0, 101.0, 1000.0),
        ];
        let out = mfi(&ohlcv, 14);
        assert_eq!(out.len(), 2);
        assert!(out.iter().all(Option::is_none));
    }

    #[test]
    fn mfi_enough_bars() {
        let ohlcv: Vec<Ohlcv> = (0..20)
            .map(|i| {
                Ohlcv::new(
                    100.0 + f64::from(i),
                    101.0,
                    99.0,
                    f64::from(i).mul_add(0.5, 100.5),
                    1000.0,
                )
            })
            .collect();
        let out = mfi(&ohlcv, 14);
        assert_eq!(out.len(), 20);
        assert!(out[14].is_some());
    }
}
