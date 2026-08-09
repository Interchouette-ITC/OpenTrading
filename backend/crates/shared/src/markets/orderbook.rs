// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Order book snapshot responses for API and MCP.

use open_trading_exchange::{
    MarketType, OrderBook, OrderBookLevel, OrderBookState, OrderBookSubscriptionRegistry,
    acquire_orderbook_for_precompute,
};
use serde_json::Value as JsonValue;

use super::MarketError;
use super::instrument::resolve_market_type;

const DEFAULT_ORDERBOOK_DEPTH: u16 = 50;
const MAX_ORDERBOOK_DEPTH: u16 = 500;
/// Depth included in precomputed AI market JSON when the order book block is enabled.
pub const PRECOMPUTE_ORDERBOOK_DEPTH: u16 = 10;

/// Query options for order book fetch.
#[derive(Debug, Clone)]
pub struct MarketOrderbookParams {
    pub exchange_id: u64,
    pub symbol: String,
    pub market_type: Option<String>,
    pub depth: Option<u16>,
}

fn clamp_depth(depth: Option<u16>) -> u16 {
    depth
        .unwrap_or(DEFAULT_ORDERBOOK_DEPTH)
        .clamp(1, MAX_ORDERBOOK_DEPTH)
}

async fn live_orderbook_for_params(
    params: &MarketOrderbookParams,
    live_state: &OrderBookState,
    order_book_registry: Option<&OrderBookSubscriptionRegistry>,
    depth: u16,
) -> Result<Option<OrderBook>, MarketError> {
    if !exchange_supports_order_book(params.exchange_id) {
        return Ok(None);
    }
    let market_type = resolve_market_type(params.exchange_id, params.market_type.as_deref())?;
    let key = open_trading_exchange::InstrumentKey {
        symbol: params.symbol.trim().to_lowercase(),
        exchange_id: params.exchange_id,
        market_type,
    };
    let book = if let Some(registry) = order_book_registry {
        acquire_orderbook_for_precompute(live_state, registry, key).await
    } else {
        live_state
            .get(&params.symbol, params.exchange_id, market_type)
            .await
    };
    Ok(book.map(|book| book.truncate_to_depth(usize::from(depth))))
}

/// Reads order book JSON from in-memory live feed state only.
///
/// Returns `Ok(None)` when no live book exists yet for the instrument.
///
/// # Errors
///
/// Returns [`MarketError`] when the exchange or market type is invalid.
pub async fn market_orderbook_live_response(
    params: MarketOrderbookParams,
    live_state: &OrderBookState,
    order_book_registry: Option<&OrderBookSubscriptionRegistry>,
) -> Result<Option<JsonValue>, MarketError> {
    let depth = clamp_depth(params.depth);
    let market_type = resolve_market_type(params.exchange_id, params.market_type.as_deref())?;
    let Some(book) =
        live_orderbook_for_params(&params, live_state, order_book_registry, depth).await?
    else {
        return Ok(None);
    };
    Ok(Some(orderbook_to_json(
        &book,
        params.exchange_id,
        &params.symbol,
        market_type,
    )))
}

/// Live order book JSON for HTTP/MCP callers (`null` when depth is not available yet).
///
/// # Errors
///
/// Returns [`MarketError`] when the exchange or market type is invalid.
pub async fn market_orderbook_response(
    params: MarketOrderbookParams,
    live_state: Option<&OrderBookState>,
    order_book_registry: Option<&OrderBookSubscriptionRegistry>,
) -> Result<JsonValue, MarketError> {
    let Some(state) = live_state else {
        return Ok(JsonValue::Null);
    };
    Ok(
        market_orderbook_live_response(params, state, order_book_registry)
            .await?
            .unwrap_or(JsonValue::Null),
    )
}

/// True when the exchange registry exposes order book depth.
#[must_use]
pub fn exchange_supports_order_book(exchange_id: u64) -> bool {
    open_trading_exchange::all_descriptors()
        .iter()
        .any(|descriptor| {
            descriptor.exchange as u64 == exchange_id && descriptor.capabilities.feed.order_book
        })
}

/// Compact order book block for precomputed AI JSON (top levels + summary fields).
///
/// Reads live depth from `OrderBookState` only. When the book is not cached yet, registers a
/// temporary WS subscription via `order_book_registry` and waits for the feed to populate state.
/// Returns [`serde_json::Value::Null`] when the exchange does not support order books or no live
/// book arrives in time.
///
/// # Errors
///
/// Returns [`MarketError`] when the exchange or market type is invalid.
pub async fn precompute_orderbook_json(
    symbol: &str,
    exchange_id: u64,
    market_type: MarketType,
    live_state: Option<&OrderBookState>,
    order_book_registry: Option<&OrderBookSubscriptionRegistry>,
) -> Result<JsonValue, MarketError> {
    let Some(state) = live_state else {
        return Ok(JsonValue::Null);
    };
    let params = MarketOrderbookParams {
        exchange_id,
        symbol: symbol.to_string(),
        market_type: Some(market_type.as_str().to_string()),
        depth: Some(PRECOMPUTE_ORDERBOOK_DEPTH),
    };
    let Some(book) = live_orderbook_for_params(
        &params,
        state,
        order_book_registry,
        PRECOMPUTE_ORDERBOOK_DEPTH,
    )
    .await?
    else {
        return Ok(JsonValue::Null);
    };
    let json = orderbook_to_json(&book, exchange_id, symbol, market_type);
    Ok(enrich_orderbook_precompute_json(json))
}

fn enrich_orderbook_precompute_json(mut book: JsonValue) -> JsonValue {
    let Some(obj) = book.as_object_mut() else {
        return book;
    };
    let bids = parse_levels(obj.get("bids"));
    let asks = parse_levels(obj.get("asks"));
    if let Some((bid_pct, ask_pct)) = bid_ask_imbalance_pct(&bids, &asks) {
        obj.insert(
            "imbalance".to_string(),
            serde_json::json!({
                "bid_pct": bid_pct,
                "ask_pct": ask_pct,
            }),
        );
    }
    if let Some(wall) = largest_wall_json(&bids, &asks) {
        obj.insert("largest_wall".to_string(), wall);
    }
    if let (Some(best_bid), Some(best_ask)) = (
        obj.get("best_bid").and_then(JsonValue::as_f64),
        obj.get("best_ask").and_then(JsonValue::as_f64),
    ) {
        let mid = f64::midpoint(best_bid, best_ask);
        if mid > 0.0 {
            let spread_pct = ((best_ask - best_bid) / mid) * 100.0;
            obj.insert("spread_pct".to_string(), serde_json::json!(spread_pct));
        }
    }
    serde_json::Value::Object(std::mem::take(obj))
}

fn parse_levels(value: Option<&JsonValue>) -> Vec<OrderBookLevel> {
    value
        .and_then(|v| serde_json::from_value::<Vec<OrderBookLevel>>(v.clone()).ok())
        .unwrap_or_default()
}

fn sum_quantity(levels: &[OrderBookLevel]) -> f64 {
    levels.iter().map(|level| level.quantity).sum()
}

fn bid_ask_imbalance_pct(bids: &[OrderBookLevel], asks: &[OrderBookLevel]) -> Option<(f64, f64)> {
    let bid_qty = sum_quantity(bids);
    let ask_qty = sum_quantity(asks);
    let total = bid_qty + ask_qty;
    if total <= 0.0 || !total.is_finite() {
        return None;
    }
    let bid_pct = (bid_qty / total) * 100.0;
    Some((bid_pct, 100.0 - bid_pct))
}

fn largest_wall_json(bids: &[OrderBookLevel], asks: &[OrderBookLevel]) -> Option<JsonValue> {
    let mut best: Option<(&str, &OrderBookLevel)> = None;
    for level in bids {
        if should_replace_wall(best.map(|(_, l)| l), level, true) {
            best = Some(("bid", level));
        }
    }
    for level in asks {
        if should_replace_wall(best.map(|(_, l)| l), level, false) {
            best = Some(("ask", level));
        }
    }
    best.map(|(side, level)| {
        serde_json::json!({
            "side": side,
            "price": level.price,
            "quantity": level.quantity,
        })
    })
}

fn should_replace_wall(
    current: Option<&OrderBookLevel>,
    candidate: &OrderBookLevel,
    is_bid: bool,
) -> bool {
    current.is_none_or(|existing| {
        candidate
            .quantity
            .partial_cmp(&existing.quantity)
            .is_some_and(|ord| ord == std::cmp::Ordering::Greater)
            || (quantities_equal(candidate.quantity, existing.quantity)
                && ((is_bid && candidate.price > existing.price)
                    || (!is_bid && candidate.price < existing.price)))
    })
}

fn quantities_equal(left: f64, right: f64) -> bool {
    (left - right).abs() < f64::EPSILON
}

#[must_use]
pub fn orderbook_to_json(
    book: &OrderBook,
    exchange_id: u64,
    symbol: &str,
    market_type: MarketType,
) -> JsonValue {
    serde_json::json!({
        "symbol": symbol.trim().to_uppercase(),
        "exchange_id": exchange_id,
        "market_type": market_type.as_str(),
        "bids": book.bids,
        "asks": book.asks,
        "updated_at_ms": book.updated_at_ms,
        "best_bid": book.best_bid(),
        "best_ask": book.best_ask(),
        "source": "live",
    })
}

#[cfg(test)]
mod tests {
    use super::{enrich_orderbook_precompute_json, exchange_supports_order_book};

    #[test]
    fn exchange_supports_order_book_matches_registry() {
        assert!(exchange_supports_order_book(1));
        assert!(exchange_supports_order_book(3));
        assert!(exchange_supports_order_book(12));
        assert!(!exchange_supports_order_book(13));
    }

    #[test]
    fn enrich_orderbook_adds_summary_fields() {
        let input = serde_json::json!({
            "best_bid": 100.0,
            "best_ask": 101.0,
            "bids": [{"price": 100.0, "quantity": 3.0}],
            "asks": [{"price": 101.0, "quantity": 1.0}],
        });
        let out = enrich_orderbook_precompute_json(input);
        let obj = out.as_object().expect("object");
        assert!(obj.contains_key("spread_pct"));
        assert!(obj.contains_key("imbalance"));
        assert!(obj.contains_key("largest_wall"));
        let imbalance = obj.get("imbalance").expect("imbalance");
        assert_eq!(
            imbalance.get("bid_pct").and_then(serde_json::Value::as_f64),
            Some(75.0)
        );
    }
}
