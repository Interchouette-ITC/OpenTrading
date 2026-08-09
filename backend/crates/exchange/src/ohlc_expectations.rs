// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Expected OHLC delivery mode per exchange and canonical interval (registry test matrix).

use crate::Exchange;

/// How an interval is served: native API call, server aggregation, or not offered.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum OhlcDelivery {
    Native,
    Aggregate { base: &'static str, group: usize },
    Excluded,
}

fn aggregate_3m_from_1m() -> OhlcDelivery {
    OhlcDelivery::Aggregate {
        base: "1M",
        group: 3,
    }
}

fn aggregate_long_from_daily(group: usize) -> OhlcDelivery {
    OhlcDelivery::Aggregate { base: "1d", group }
}

fn binance_kucoin_bitget(interval: &str) -> OhlcDelivery {
    if interval == "3M" {
        aggregate_3m_from_1m()
    } else {
        OhlcDelivery::Native
    }
}

fn coinbase(interval: &str) -> OhlcDelivery {
    match interval {
        "8h" | "12h" => OhlcDelivery::Excluded,
        "1w" => aggregate_long_from_daily(7),
        "1M" => aggregate_long_from_daily(30),
        "3M" => aggregate_long_from_daily(90),
        _ => OhlcDelivery::Native,
    }
}

fn bybit(interval: &str) -> OhlcDelivery {
    match interval {
        "8h" => OhlcDelivery::Excluded,
        "3M" => aggregate_3m_from_1m(),
        _ => OhlcDelivery::Native,
    }
}

fn kraken(interval: &str) -> OhlcDelivery {
    match interval {
        "3m" | "2h" | "6h" | "8h" | "12h" => OhlcDelivery::Excluded,
        "1w" => aggregate_long_from_daily(7),
        "1M" => aggregate_long_from_daily(30),
        "3M" => aggregate_long_from_daily(90),
        _ => OhlcDelivery::Native,
    }
}

fn bitstamp(interval: &str) -> OhlcDelivery {
    match interval {
        "8h" => OhlcDelivery::Excluded,
        "1w" => aggregate_long_from_daily(7),
        "1M" => aggregate_long_from_daily(30),
        "3M" => aggregate_long_from_daily(90),
        _ => OhlcDelivery::Native,
    }
}

fn htx(interval: &str) -> OhlcDelivery {
    match interval {
        "3m" | "2h" | "6h" | "8h" | "12h" => OhlcDelivery::Excluded,
        "3M" => aggregate_3m_from_1m(),
        _ => OhlcDelivery::Native,
    }
}

fn hyperliquid(interval: &str) -> OhlcDelivery {
    match interval {
        "6h" => OhlcDelivery::Excluded,
        "3M" => aggregate_3m_from_1m(),
        _ => OhlcDelivery::Native,
    }
}

fn deribit(interval: &str) -> OhlcDelivery {
    match interval {
        "8h" => OhlcDelivery::Excluded,
        "4h" => OhlcDelivery::Aggregate {
            base: "1h",
            group: 4,
        },
        "1w" => aggregate_long_from_daily(7),
        "1M" => aggregate_long_from_daily(30),
        "3M" => aggregate_long_from_daily(90),
        _ => OhlcDelivery::Native,
    }
}

fn bitunix_spot(interval: &str) -> OhlcDelivery {
    match interval {
        "8h" => OhlcDelivery::Excluded,
        "3M" => aggregate_3m_from_1m(),
        _ => OhlcDelivery::Native,
    }
}

fn bitunix_perpetual(interval: &str) -> OhlcDelivery {
    match interval {
        "3m" => OhlcDelivery::Aggregate {
            base: "1m",
            group: 3,
        },
        "3M" => OhlcDelivery::Aggregate {
            base: "1d",
            group: 90,
        },
        _ => OhlcDelivery::Native,
    }
}

/// Expected delivery for one exchange and canonical OHLC interval.
#[must_use]
pub fn expected_ohlc_delivery(exchange: Exchange, interval: &str) -> OhlcDelivery {
    match exchange {
        Exchange::Binance | Exchange::Kucoin | Exchange::Bitget => binance_kucoin_bitget(interval),
        Exchange::Coinbase => coinbase(interval),
        Exchange::Okx => OhlcDelivery::Native,
        Exchange::Bybit => bybit(interval),
        Exchange::Kraken => kraken(interval),
        Exchange::Bitstamp => bitstamp(interval),
        Exchange::Htx => htx(interval),
        Exchange::Hyperliquid => hyperliquid(interval),
        Exchange::Deribit => deribit(interval),
        Exchange::BitunixSpot => bitunix_spot(interval),
        Exchange::BitunixPerpetual => bitunix_perpetual(interval),
    }
}
