// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Per-exchange order book symbol set driven by depth WebSocket subscriptions.

use crate::instrument::{InstrumentKey, MarketType};
use std::collections::{HashMap, HashSet};
use std::sync::Arc;
use tokio::sync::{Notify, RwLock};

use super::subscription::ConnectionId;

/// Reserved connection id for temporary precompute depth subscriptions.
pub const PRECOMPUTE_CONNECTION_ID: ConnectionId = u64::MAX;

type PerConnectionSet = HashSet<InstrumentKey>;

/// Union of instruments requested by depth stream clients. Depth feeds subscribe from this set.
#[derive(Clone, Default)]
pub struct OrderBookSubscriptionRegistry {
    inner: Arc<RwLock<HashMap<ConnectionId, PerConnectionSet>>>,
    notify: Arc<Notify>,
}

impl OrderBookSubscriptionRegistry {
    #[must_use]
    pub fn new() -> Self {
        Self {
            inner: Arc::new(RwLock::new(HashMap::new())),
            notify: Arc::new(Notify::new()),
        }
    }

    /// Replaces the instrument set for one depth connection and wakes feed tasks.
    pub async fn set_connection(&self, conn_id: ConnectionId, keys: &[InstrumentKey]) {
        let mut g = self.inner.write().await;
        if keys.is_empty() {
            g.remove(&conn_id);
        } else {
            g.insert(conn_id, keys.iter().cloned().collect());
        }
        drop(g);
        self.notify.notify_waiters();
    }

    /// Removes one connection on disconnect.
    pub async fn remove_connection(&self, conn_id: ConnectionId) {
        let mut g = self.inner.write().await;
        g.remove(&conn_id);
        drop(g);
        self.notify.notify_waiters();
    }

    /// Symbols for one exchange and market type from depth subscriptions.
    pub async fn symbols_for_market_type(
        &self,
        exchange_id: u64,
        market_type: MarketType,
    ) -> HashSet<String> {
        let g = self.inner.read().await;
        let out: HashSet<String> = g
            .values()
            .flat_map(|keys| {
                keys.iter()
                    .filter(|key| key.exchange_id == exchange_id && key.market_type == market_type)
                    .map(|key| key.symbol.clone())
            })
            .collect();
        drop(g);
        out
    }

    pub fn wait_for_change(&self) -> tokio::sync::futures::Notified<'_> {
        self.notify.notified()
    }
}

#[cfg(test)]
mod tests {
    use super::OrderBookSubscriptionRegistry;
    use crate::instrument::{InstrumentKey, MarketType};

    #[tokio::test]
    async fn union_instruments_across_connections() {
        let registry = OrderBookSubscriptionRegistry::new();
        registry
            .set_connection(1, &[InstrumentKey::spot("btcusdt".to_string(), 1)])
            .await;
        registry
            .set_connection(2, &[InstrumentKey::spot("ethusdt".to_string(), 1)])
            .await;
        let symbols = registry.symbols_for_market_type(1, MarketType::Spot).await;
        assert_eq!(symbols.len(), 2);
        assert!(symbols.contains("btcusdt"));
        assert!(symbols.contains("ethusdt"));
    }

    #[tokio::test]
    async fn remove_connection_drops_symbols() {
        let registry = OrderBookSubscriptionRegistry::new();
        registry
            .set_connection(1, &[InstrumentKey::spot("btcusdt".to_string(), 1)])
            .await;
        registry.remove_connection(1).await;
        assert!(
            registry
                .symbols_for_market_type(1, MarketType::Spot)
                .await
                .is_empty()
        );
    }
}
