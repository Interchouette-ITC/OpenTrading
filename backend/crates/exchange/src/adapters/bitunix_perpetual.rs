// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

use crate::traits::{OhlcFetchStrategy, OhlcPolicy};

const BITUNIX_PERPETUAL_UNSUPPORTED_INTERVALS: &[&str] = &[];
const OHLC_3M_BASE_INTERVAL: &str = "1d";
const OHLC_3M_GROUP_SIZE: usize = 90;
const OHLC_3M_INTRADAY_BASE: &str = "1m";
const OHLC_3M_INTRADAY_GROUP: usize = 3;

pub struct BitunixPerpetualOhlcPolicy;

impl OhlcPolicy for BitunixPerpetualOhlcPolicy {
    fn unsupported_intervals(&self) -> &'static [&'static str] {
        BITUNIX_PERPETUAL_UNSUPPORTED_INTERVALS
    }

    fn fetch_strategy(&self, interval: &str) -> OhlcFetchStrategy {
        match interval {
            "3m" => OhlcFetchStrategy::Aggregate {
                base_interval: OHLC_3M_INTRADAY_BASE,
                group_size: OHLC_3M_INTRADAY_GROUP,
            },
            "3M" => OhlcFetchStrategy::Aggregate {
                base_interval: OHLC_3M_BASE_INTERVAL,
                group_size: OHLC_3M_GROUP_SIZE,
            },
            _ => OhlcFetchStrategy::Direct,
        }
    }
}

pub static BITUNIX_PERPETUAL_OHLC_POLICY: BitunixPerpetualOhlcPolicy = BitunixPerpetualOhlcPolicy;
