// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Accumulation/Distribution (A/D). Cumulative of MFM * volume.

use crate::Ohlcv;
use crate::money_flow::money_flow_multiplier;

/// A/D line: cumulative(MFM * volume) per bar.
#[must_use]
pub fn accumulation_distribution(ohlcv: &[Ohlcv]) -> Vec<f64> {
    let mut out = Vec::with_capacity(ohlcv.len());
    let mut ad = 0.0;
    for c in ohlcv {
        ad = money_flow_multiplier(c).mul_add(c.volume, ad);
        out.push(ad);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::Ohlcv;

    #[test]
    fn ad_empty() {
        assert_eq!(accumulation_distribution(&[]), Vec::new());
    }

    #[test]
    fn ad_single() {
        let ohlcv = [Ohlcv::new(100.0, 102.0, 99.0, 101.0, 500.0)];
        let out = accumulation_distribution(&ohlcv);
        assert_eq!(out.len(), 1);
        assert!(out[0].abs() > 0.0);
    }
}
