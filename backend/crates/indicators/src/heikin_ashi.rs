// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Heikin Ashi candle calculation from raw OHLC.

use crate::Ohlcv;

/// One Heikin Ashi candle.
#[derive(Debug, Clone, Copy)]
pub struct HeikinAshiCandle {
    pub open: f64,
    pub high: f64,
    pub low: f64,
    pub close: f64,
}

/// Converts a slice of OHLCV into Heikin Ashi candles.
///
/// `HA_Close` = (O + H + L + C) / 4
/// `HA_Open` = (`prev_HA_Open` + `prev_HA_Close`) / 2
/// `HA_High` = max(H, `HA_Open`, `HA_Close`)
/// `HA_Low` = min(L, `HA_Open`, `HA_Close`)
///
/// # Panics
/// Panics if the internal buffer is empty when computing a candle (should not happen on valid input).
#[must_use]
pub fn heikin_ashi(ohlcv: &[Ohlcv]) -> Vec<HeikinAshiCandle> {
    if ohlcv.is_empty() {
        return Vec::new();
    }
    let mut out = Vec::with_capacity(ohlcv.len());
    let first = &ohlcv[0];
    let ha_close = (first.open + first.high + first.low + first.close) / 4.0;
    let ha_open = f64::midpoint(first.open, first.close);
    out.push(HeikinAshiCandle {
        open: ha_open,
        high: first.high.max(ha_open).max(ha_close),
        low: first.low.min(ha_open).min(ha_close),
        close: ha_close,
    });
    for c in ohlcv.iter().skip(1) {
        let prev = out.last().expect("out non-empty");
        let ha_close = (c.open + c.high + c.low + c.close) / 4.0;
        let ha_open = f64::midpoint(prev.open, prev.close);
        out.push(HeikinAshiCandle {
            open: ha_open,
            high: c.high.max(ha_open).max(ha_close),
            low: c.low.min(ha_open).min(ha_close),
            close: ha_close,
        });
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn heikin_ashi_empty() {
        assert_eq!(heikin_ashi(&[]).len(), 0);
    }

    #[test]
    fn heikin_ashi_single() {
        let ohlcv = [Ohlcv::new(100.0, 110.0, 95.0, 105.0, 1000.0)];
        let ha = heikin_ashi(&ohlcv);
        assert_eq!(ha.len(), 1);
        let expected_close = (100.0 + 110.0 + 95.0 + 105.0) / 4.0;
        assert!((ha[0].close - expected_close).abs() < 1e-10);
    }
}
