// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

use crate::traits::{OhlcFetchStrategy, OhlcPolicy};

const OHLC_3M_BASE_INTERVAL: &str = "1M";
const OHLC_3M_GROUP_SIZE: usize = 3;

pub struct BinanceOhlcPolicy;

impl OhlcPolicy for BinanceOhlcPolicy {
    fn unsupported_intervals(&self) -> &'static [&'static str] {
        &[]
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

pub static BINANCE_OHLC_POLICY: BinanceOhlcPolicy = BinanceOhlcPolicy;
