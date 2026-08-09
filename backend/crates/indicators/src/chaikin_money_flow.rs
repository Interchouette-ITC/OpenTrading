// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Chaikin Money Flow (CMF). Bounded oscillator ~-1..+1, period typically 20.

use crate::Ohlcv;
use crate::money_flow::money_flow_multiplier;

/// CMF per bar. None until period is filled.
#[must_use]
pub fn chaikin_money_flow(ohlcv: &[Ohlcv], period: usize) -> Vec<Option<f64>> {
    if period == 0 || ohlcv.len() < period {
        return ohlcv.iter().map(|_| None).collect();
    }
    let mfv: Vec<f64> = ohlcv
        .iter()
        .map(|c| money_flow_multiplier(c) * c.volume)
        .collect();
    let mut out = vec![None; ohlcv.len()];
    for i in (period - 1)..ohlcv.len() {
        let start = i + 1 - period;
        let sum_mfv: f64 = mfv[start..=i].iter().sum();
        let sum_vol: f64 = ohlcv[start..=i].iter().map(|c| c.volume).sum();
        out[i] = if sum_vol == 0.0 {
            Some(0.0)
        } else {
            Some(sum_mfv / sum_vol)
        };
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::Ohlcv;

    #[test]
    fn cmf_short_input() {
        let ohlcv = [
            Ohlcv::new(100.0, 101.0, 99.0, 100.5, 1000.0),
            Ohlcv::new(100.5, 102.0, 100.0, 101.0, 1000.0),
        ];
        let out = chaikin_money_flow(&ohlcv, 20);
        assert_eq!(out.len(), 2);
        assert!(out.iter().all(Option::is_none));
    }

    #[test]
    fn cmf_period_one() {
        let ohlcv = [Ohlcv::new(100.0, 102.0, 99.0, 101.0, 500.0)];
        let out = chaikin_money_flow(&ohlcv, 1);
        assert_eq!(out.len(), 1);
        assert!(out[0].is_some());
    }
}
