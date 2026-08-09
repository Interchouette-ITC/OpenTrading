// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Helpers to build shared [`OrderBook`] snapshots from WebSocket depth rows.

use crate::{OrderBook, OrderBookLevel};

/// Default max depth stored by WebSocket feeds (memory cap).
pub const FEED_ORDERBOOK_MAX_DEPTH: usize = 50;

/// Builds an order book from sorted bid/ask side vectors (`(price, quantity)`).
#[must_use]
pub fn from_sorted_sides(
    bids: &[(f64, f64)],
    asks: &[(f64, f64)],
    depth: usize,
    updated_at_ms: Option<i64>,
) -> OrderBook {
    OrderBook {
        bids: bids
            .iter()
            .take(depth)
            .filter_map(|(price, quantity)| level_from_pair(*price, *quantity))
            .collect(),
        asks: asks
            .iter()
            .take(depth)
            .filter_map(|(price, quantity)| level_from_pair(*price, *quantity))
            .collect(),
        updated_at_ms,
    }
}

fn level_from_pair(price: f64, quantity: f64) -> Option<OrderBookLevel> {
    if !price.is_finite() || !quantity.is_finite() || quantity <= 0.0 {
        return None;
    }
    Some(OrderBookLevel { price, quantity })
}

#[cfg(test)]
mod tests {
    use super::from_sorted_sides;
    use crate::OrderBook;

    #[test]
    fn from_sorted_sides_respects_depth() {
        let bids = [(100.0, 1.0), (99.0, 2.0), (98.0, 3.0)];
        let asks = [(101.0, 1.5), (102.0, 2.5)];
        let book = from_sorted_sides(&bids, &asks, 2, Some(1_000));
        assert_eq!(book.bids.len(), 2);
        assert_eq!(book.asks.len(), 2);
        assert_eq!(book.best_bid(), Some(100.0));
        assert_eq!(book.best_ask(), Some(101.0));
    }

    #[test]
    fn truncate_to_depth_caps_each_side() {
        let book = from_sorted_sides(&[(1.0, 1.0), (0.5, 2.0)], &[(2.0, 1.0)], 5, None);
        let trimmed = OrderBook {
            bids: book.bids.clone(),
            asks: book.asks.clone(),
            updated_at_ms: book.updated_at_ms,
        }
        .truncate_to_depth(1);
        assert_eq!(trimmed.bids.len(), 1);
        assert_eq!(trimmed.asks.len(), 1);
    }
}
