// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

use crate::traits::{OhlcFetchStrategy, OhlcPolicy};

const KRAKEN_UNSUPPORTED_INTERVALS: &[&str] = &["1s", "3m", "2h", "6h", "8h", "12h"];
const OHLC_3M_BASE_INTERVAL: &str = "1d";
const OHLC_3M_GROUP_SIZE: usize = 90;
const OHLC_1W_GROUP_SIZE: usize = 7;
const OHLC_1M_GROUP_SIZE: usize = 30;

pub struct KrakenOhlcPolicy;

impl OhlcPolicy for KrakenOhlcPolicy {
    fn unsupported_intervals(&self) -> &'static [&'static str] {
        KRAKEN_UNSUPPORTED_INTERVALS
    }

    fn fetch_strategy(&self, interval: &str) -> OhlcFetchStrategy {
        match interval {
            "3M" => OhlcFetchStrategy::Aggregate {
                base_interval: OHLC_3M_BASE_INTERVAL,
                group_size: OHLC_3M_GROUP_SIZE,
            },
            "1w" => OhlcFetchStrategy::Aggregate {
                base_interval: "1d",
                group_size: OHLC_1W_GROUP_SIZE,
            },
            "1M" => OhlcFetchStrategy::Aggregate {
                base_interval: "1d",
                group_size: OHLC_1M_GROUP_SIZE,
            },
            _ => OhlcFetchStrategy::Direct,
        }
    }
}

pub static KRAKEN_OHLC_POLICY: KrakenOhlcPolicy = KrakenOhlcPolicy;
