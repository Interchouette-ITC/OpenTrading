// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

use crate::traits::{OhlcFetchStrategy, OhlcPolicy};

const HTX_UNSUPPORTED_INTERVALS: &[&str] = &["1s", "3m", "2h", "6h", "8h", "12h"];
const OHLC_3M_BASE_INTERVAL: &str = "1M";
const OHLC_3M_GROUP_SIZE: usize = 3;

pub struct HtxOhlcPolicy;

impl OhlcPolicy for HtxOhlcPolicy {
    fn unsupported_intervals(&self) -> &'static [&'static str] {
        HTX_UNSUPPORTED_INTERVALS
    }

    fn fetch_strategy(&self, interval: &str) -> OhlcFetchStrategy {
        match interval {
            "3M" => OhlcFetchStrategy::Aggregate {
                base_interval: OHLC_3M_BASE_INTERVAL,
                group_size: OHLC_3M_GROUP_SIZE,
            },
            _ => OhlcFetchStrategy::Direct,
        }
    }
}

pub static HTX_OHLC_POLICY: HtxOhlcPolicy = HtxOhlcPolicy;
