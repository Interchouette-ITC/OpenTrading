// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

use crate::traits::{OhlcFetchStrategy, OhlcPolicy};

const HYPERLIQUID_UNSUPPORTED_INTERVALS: &[&str] = &["6h"];
const OHLC_3M_BASE_INTERVAL: &str = "1M";
const OHLC_3M_GROUP_SIZE: usize = 3;

pub struct HyperliquidOhlcPolicy;

impl OhlcPolicy for HyperliquidOhlcPolicy {
    fn unsupported_intervals(&self) -> &'static [&'static str] {
        HYPERLIQUID_UNSUPPORTED_INTERVALS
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

pub static HYPERLIQUID_OHLC_POLICY: HyperliquidOhlcPolicy = HyperliquidOhlcPolicy;
