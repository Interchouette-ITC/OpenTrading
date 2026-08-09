// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

use crate::traits::{OhlcFetchStrategy, OhlcPolicy};

pub struct OkxOhlcPolicy;

impl OhlcPolicy for OkxOhlcPolicy {
    fn unsupported_intervals(&self) -> &'static [&'static str] {
        &[]
    }

    fn fetch_strategy(&self, _interval: &str) -> OhlcFetchStrategy {
        OhlcFetchStrategy::Direct
    }
}

pub static OKX_OHLC_POLICY: OkxOhlcPolicy = OkxOhlcPolicy;
