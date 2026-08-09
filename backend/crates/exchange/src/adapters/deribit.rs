// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

use crate::traits::{OhlcFetchStrategy, OhlcPolicy};

const DERIBIT_UNSUPPORTED_INTERVALS: &[&str] = &["8h"];
/// Deribit `get_tradingview_chart_data` resolutions: 1,3,5,10,15,30,60,120,180,360,720,1D (no 4h/240).
const OHLC_HOURLY_BASE_INTERVAL: &str = "1h";
const OHLC_DAILY_BASE_INTERVAL: &str = "1d";
const OHLC_4H_GROUP_SIZE: usize = 4;
const OHLC_1W_GROUP_SIZE: usize = 7;
const OHLC_1M_GROUP_SIZE: usize = 30;
const OHLC_3M_GROUP_SIZE: usize = 90;

pub struct DeribitOhlcPolicy;

impl OhlcPolicy for DeribitOhlcPolicy {
    fn unsupported_intervals(&self) -> &'static [&'static str] {
        DERIBIT_UNSUPPORTED_INTERVALS
    }

    fn fetch_strategy(&self, interval: &str) -> OhlcFetchStrategy {
        match interval {
            "4h" => OhlcFetchStrategy::Aggregate {
                base_interval: OHLC_HOURLY_BASE_INTERVAL,
                group_size: OHLC_4H_GROUP_SIZE,
            },
            "1w" => OhlcFetchStrategy::Aggregate {
                base_interval: OHLC_DAILY_BASE_INTERVAL,
                group_size: OHLC_1W_GROUP_SIZE,
            },
            "1M" => OhlcFetchStrategy::Aggregate {
                base_interval: OHLC_DAILY_BASE_INTERVAL,
                group_size: OHLC_1M_GROUP_SIZE,
            },
            "3M" => OhlcFetchStrategy::Aggregate {
                base_interval: OHLC_DAILY_BASE_INTERVAL,
                group_size: OHLC_3M_GROUP_SIZE,
            },
            _ => OhlcFetchStrategy::Direct,
        }
    }
}

pub static DERIBIT_OHLC_POLICY: DeribitOhlcPolicy = DeribitOhlcPolicy;
