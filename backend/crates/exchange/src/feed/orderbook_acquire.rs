// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! On-demand order book snapshot acquisition for precompute (WS state only).

use super::orderbook_subscription::{OrderBookSubscriptionRegistry, PRECOMPUTE_CONNECTION_ID};
use super::state::OrderBookState;
use crate::instrument::{InstrumentKey, OrderBook};
use std::time::Duration;

/// Max wait after registering a precompute instrument before returning `None`.
pub const PRECOMPUTE_ORDERBOOK_WAIT: Duration = Duration::from_secs(5);

/// Returns a live book from `OrderBookState`, registering a temporary depth subscription when missing.
pub async fn acquire_orderbook_for_precompute(
    state: &OrderBookState,
    registry: &OrderBookSubscriptionRegistry,
    key: InstrumentKey,
) -> Option<OrderBook> {
    if let Some(book) = state.get_for(&key).await {
        return Some(book);
    }
    registry
        .set_connection(PRECOMPUTE_CONNECTION_ID, std::slice::from_ref(&key))
        .await;
    let book = state.wait_for_update(&key, PRECOMPUTE_ORDERBOOK_WAIT).await;
    registry.remove_connection(PRECOMPUTE_CONNECTION_ID).await;
    book
}

#[cfg(test)]
mod tests {
    use super::PRECOMPUTE_ORDERBOOK_WAIT;
    use super::acquire_orderbook_for_precompute;
    use crate::feed::{OrderBookState, OrderBookSubscriptionRegistry};
    use crate::{InstrumentKey, OrderBook, OrderBookLevel};
    use std::time::Duration;

    #[tokio::test]
    async fn acquire_returns_immediate_when_book_present() {
        let state = OrderBookState::new();
        let registry = OrderBookSubscriptionRegistry::new();
        let key = InstrumentKey::spot("btcusdt", 1);
        let book = OrderBook {
            bids: vec![OrderBookLevel {
                price: 100.0,
                quantity: 1.0,
            }],
            asks: vec![OrderBookLevel {
                price: 101.0,
                quantity: 1.0,
            }],
            updated_at_ms: Some(1),
        };
        state.set_for(key.clone(), book.clone()).await;
        let got = acquire_orderbook_for_precompute(&state, &registry, key).await;
        assert!(got.is_some());
        let got = got.expect("book");
        assert!((got.bids[0].price - book.bids[0].price).abs() < f64::EPSILON);
        assert!(
            registry
                .symbols_for_market_type(1, crate::MarketType::Spot)
                .await
                .is_empty()
        );
    }

    #[tokio::test]
    async fn acquire_waits_for_feed_update() {
        let state = OrderBookState::new();
        let registry = OrderBookSubscriptionRegistry::new();
        let key = InstrumentKey::spot("ethusdt", 1);
        let state_clone = state.clone();
        let key_clone = key.clone();
        let waiter = tokio::spawn(async move {
            acquire_orderbook_for_precompute(&state_clone, &registry, key_clone).await
        });
        tokio::time::sleep(Duration::from_millis(50)).await;
        let book = OrderBook {
            bids: vec![OrderBookLevel {
                price: 200.0,
                quantity: 2.0,
            }],
            asks: vec![OrderBookLevel {
                price: 201.0,
                quantity: 2.0,
            }],
            updated_at_ms: Some(2),
        };
        state.set_for(key, book.clone()).await;
        let got = tokio::time::timeout(PRECOMPUTE_ORDERBOOK_WAIT + Duration::from_secs(1), waiter)
            .await
            .expect("waiter should finish")
            .expect("join ok");
        assert!(got.is_some());
        let got = got.expect("book");
        assert!((got.bids[0].price - 200.0).abs() < f64::EPSILON);
    }
}
