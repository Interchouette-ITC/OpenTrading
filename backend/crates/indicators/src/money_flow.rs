// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

use crate::Ohlcv;

#[must_use]
pub fn money_flow_multiplier(c: &Ohlcv) -> f64 {
    let range = c.high - c.low;
    if range == 0.0 {
        return 0.0;
    }
    ((c.close - c.low) - (c.high - c.close)) / range
}
