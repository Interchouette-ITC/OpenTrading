// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

pub mod asset_names;
pub mod exchange;
pub mod instrument;
pub mod ohlc;
pub mod orderbook;
pub mod popular;
pub mod search;
pub mod ticker;
pub mod trades;

/// Minimum search query length; shorter queries return empty. Used by API and MCP.
pub const MIN_SEARCH_QUERY_LEN: usize = 3;
/// Default OHLC candle count when limit is omitted. Used by API and MCP.
pub const DEFAULT_OHLC_LIMIT: u16 = 100;
/// 1d bar count for performance panel (1D–1Y). Frontend uses same value (`DAYS_PER_YEAR`) so both get same six period returns.
pub const OHLC_1D_LIMIT_FOR_PERFORMANCE: u16 = 366;
/// Default OHLC interval when not specified. Used by API; MCP may require interval in params.
pub const DEFAULT_OHLC_INTERVAL: &str = "1d";

pub use asset_names::{asset_display_names, asset_image_url};
pub use exchange::{
    ExchangeEntry, all_exchanges, exchange_client, exchange_ids_hint, list_exchanges, ohlc_params,
};
pub use instrument::{
    ensure_market_type_supported, parse_market_type, require_market_type, resolve_market_type,
    resolve_market_type_or_exchange_default,
};
pub use ohlc::{
    ALL_OHLC_INTERVALS, MarketError, aggregate_ohlc, candles_to_json_array, get_ohlc,
    market_ohlc_json, market_ohlc_response, supported_ohlc_intervals,
};
pub use orderbook::{
    MarketOrderbookParams, PRECOMPUTE_ORDERBOOK_DEPTH, exchange_supports_order_book,
    market_orderbook_live_response, market_orderbook_response, precompute_orderbook_json,
};
pub use popular::{MarketPopularParams, market_popular_response, warm_popular_markets_cache};
pub use search::{
    DEFAULT_SEARCH_LIMIT, MAX_SEARCH_LIMIT, MarketBrowseParams, MarketSearchHit,
    MarketSearchParams, enrich_market_hit_icons, market_browse_response, market_hit_from_symbol,
    market_search_response, market_search_with_params, search_symbols,
};
pub use ticker::{
    add_ticker_display_fields, feed_snapshot_json, market_by_symbol_json,
    market_by_symbol_response, market_by_symbol_response_with_state, ticker_response_json,
    ticker_to_json_value,
};
pub use trades::{MarketTradesParams, market_trades_response};
