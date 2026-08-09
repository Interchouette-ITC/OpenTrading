// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Merges symbol sets from two subscription registries for depth-capable feeds.

use super::orderbook_subscription::OrderBookSubscriptionRegistry;
use super::subscription::SubscriptionRegistry;
use crate::instrument::MarketType;
use std::collections::HashSet;

/// Union of watchlist symbols and order-book-registry spot symbols for one exchange.
pub async fn merged_spot_symbols(
    watchlist: &SubscriptionRegistry,
    order_book: &OrderBookSubscriptionRegistry,
    exchange_id: u64,
) -> HashSet<String> {
    merged_symbols_for_market(watchlist, order_book, exchange_id, MarketType::Spot).await
}

/// Union of watchlist symbols and order-book-registry symbols for one exchange and market type.
pub async fn merged_symbols_for_market(
    watchlist: &SubscriptionRegistry,
    order_book: &OrderBookSubscriptionRegistry,
    exchange_id: u64,
    market_type: MarketType,
) -> HashSet<String> {
    let mut symbols = watchlist.symbols_for_exchange(exchange_id).await;
    symbols.extend(
        order_book
            .symbols_for_market_type(exchange_id, market_type)
            .await,
    );
    symbols
}

/// Blocks until the merged spot symbol set is non-empty.
pub async fn wait_until_merged_spot_symbols(
    watchlist: &SubscriptionRegistry,
    order_book: &OrderBookSubscriptionRegistry,
    exchange_id: u64,
) {
    wait_until_merged_symbols_for_market(watchlist, order_book, exchange_id, MarketType::Spot)
        .await;
}

/// Blocks until the merged symbol set is non-empty for the given market type.
pub async fn wait_until_merged_symbols_for_market(
    watchlist: &SubscriptionRegistry,
    order_book: &OrderBookSubscriptionRegistry,
    exchange_id: u64,
    market_type: MarketType,
) {
    loop {
        if !merged_symbols_for_market(watchlist, order_book, exchange_id, market_type)
            .await
            .is_empty()
        {
            return;
        }
        tokio::select! {
            () = watchlist.wait_for_change() => {}
            () = order_book.wait_for_change() => {}
        }
    }
}

/// Merged watchlist and order-book-registry symbol set for standalone spot depth feeds.
pub struct MergedSpotDepthContext<'a> {
    pub label: &'static str,
    pub exchange_id: u64,
    pub watchlist: &'a SubscriptionRegistry,
    pub panel: &'a OrderBookSubscriptionRegistry,
}

impl MergedSpotDepthContext<'_> {
    pub async fn wait_until_symbols(&self) {
        wait_until_merged_spot_symbols(self.watchlist, self.panel, self.exchange_id).await;
    }

    pub async fn symbols(&self) -> HashSet<String> {
        merged_spot_symbols(self.watchlist, self.panel, self.exchange_id).await
    }

    pub async fn wait_for_change(&self) {
        tokio::select! {
            () = self.watchlist.wait_for_change() => {}
            () = self.panel.wait_for_change() => {}
        }
    }

    pub fn log_symbols(&self, symbols: &[String]) {
        super::logging::watchlist_updated(self.label, self.exchange_id, symbols);
    }

    pub fn log_ready(&self, count: usize, channel: &'static str) {
        super::logging::websocket_ready(self.label, self.exchange_id, count, channel);
    }
}

#[cfg(test)]
mod tests {
    use super::{merged_spot_symbols, wait_until_merged_spot_symbols};
    use crate::feed::{OrderBookSubscriptionRegistry, SubscriptionRegistry};
    use crate::instrument::InstrumentKey;

    #[tokio::test]
    async fn merged_symbols_include_watchlist_and_order_book() {
        let watchlist = SubscriptionRegistry::new();
        let order_book = OrderBookSubscriptionRegistry::new();
        watchlist
            .set_connection(1, &[("btcusdt".to_string(), 3)])
            .await;
        order_book
            .set_connection(2, &[InstrumentKey::spot("ethusdt".to_string(), 3)])
            .await;
        let symbols = merged_spot_symbols(&watchlist, &order_book, 3).await;
        assert_eq!(symbols.len(), 2);
        assert!(symbols.contains("btcusdt"));
        assert!(symbols.contains("ethusdt"));
    }

    #[tokio::test]
    async fn wait_until_merged_unblocks_when_order_book_registers() {
        let watchlist = SubscriptionRegistry::new();
        let order_book = OrderBookSubscriptionRegistry::new();
        let order_book_clone = order_book.clone();
        let waiter = tokio::spawn(async move {
            wait_until_merged_spot_symbols(&watchlist, &order_book_clone, 3).await;
        });
        tokio::time::sleep(std::time::Duration::from_millis(20)).await;
        order_book
            .set_connection(1, &[InstrumentKey::spot("btcusdt".to_string(), 3)])
            .await;
        tokio::time::timeout(std::time::Duration::from_secs(1), waiter)
            .await
            .expect("waiter should complete")
            .expect("join ok");
    }
}
