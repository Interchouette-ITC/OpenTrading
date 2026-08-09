// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Per-exchange capability flags exposed to API consumers.

use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

/// WebSocket and depth features from exchange feeds.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
pub struct ExchangeFeedCapabilities {
    /// WebSocket feed provides bid/ask for watchlist spread.
    pub ws_bid_ask: bool,
    /// WebSocket feed maintains L2 order book depth in `OrderBookState`.
    pub order_book: bool,
}

/// Features an exchange adapter supports; used in `list_exchanges` and routing.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
pub struct ExchangeCapabilities {
    /// `fetch_ticker_24h_all` returns all symbols in one call.
    pub bulk_ticker_24h: bool,
    /// Native weekly and monthly candles without server-side aggregation.
    pub native_long_period_candles: bool,
    #[serde(flatten)]
    pub feed: ExchangeFeedCapabilities,
}

impl ExchangeCapabilities {
    #[must_use]
    pub const fn feed(ws_bid_ask: bool, order_book: bool) -> ExchangeFeedCapabilities {
        ExchangeFeedCapabilities {
            ws_bid_ask,
            order_book,
        }
    }

    #[must_use]
    pub const fn spot_cex_default() -> Self {
        Self {
            bulk_ticker_24h: true,
            native_long_period_candles: true,
            feed: Self::feed(true, true),
        }
    }

    #[must_use]
    pub const fn spot_cex_ticker_only() -> Self {
        Self {
            bulk_ticker_24h: true,
            native_long_period_candles: true,
            feed: Self::feed(true, false),
        }
    }

    #[must_use]
    pub const fn coinbase() -> Self {
        Self {
            bulk_ticker_24h: false,
            native_long_period_candles: false,
            feed: Self::feed(true, true),
        }
    }
}
