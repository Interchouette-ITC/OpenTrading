// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Per-exchange symbol subscription set driven by watchlist clients. Feeds subscribe to the union of
//! symbols requested by all connections for each exchange. Feeds are woken when the set changes.

use std::collections::{HashMap, HashSet};
use std::sync::Arc;
use tokio::sync::{Notify, RwLock};

/// Opaque connection id from the API (one per watchlist WebSocket connection).
pub type ConnectionId = u64;

/// Per exchange: set of normalized symbols requested by one connection.
type PerConnectionMap = HashMap<u64, HashSet<String>>;

/// Per-connection requested (symbol, `exchange_id`). API updates when clients send watchlist;
/// Notifies waiters when the set changes; subscription loop re-runs on wake.
#[derive(Clone)]
pub struct SubscriptionRegistry {
    inner: Arc<RwLock<HashMap<ConnectionId, PerConnectionMap>>>,
    notify: Arc<Notify>,
}

impl Default for SubscriptionRegistry {
    fn default() -> Self {
        Self::new()
    }
}

impl SubscriptionRegistry {
    #[must_use]
    pub fn new() -> Self {
        Self {
            inner: Arc::new(RwLock::new(HashMap::new())),
            notify: Arc::new(Notify::new()),
        }
    }

    /// Set requested symbols for one connection. Items are (symbol, `exchange_id`); symbols
    /// normalized to lowercase for exchange APIs. Notifies waiters when the set changes.
    pub async fn set_connection(&self, conn_id: ConnectionId, items: &[(String, u64)]) {
        let mut by_exchange: PerConnectionMap = HashMap::new();
        for (symbol, exchange_id) in items {
            let s = symbol.trim().to_lowercase();
            if s.is_empty() {
                continue;
            }
            by_exchange.entry(*exchange_id).or_default().insert(s);
        }
        let mut g = self.inner.write().await;
        if by_exchange.is_empty() {
            g.remove(&conn_id);
        } else {
            g.insert(conn_id, by_exchange);
        }
        drop(g);
        self.notify.notify_waiters();
    }

    /// Remove one connection's requested symbols (e.g. on disconnect). Wakes feed tasks.
    pub async fn remove_connection(&self, conn_id: ConnectionId) {
        let mut g = self.inner.write().await;
        g.remove(&conn_id);
        drop(g);
        self.notify.notify_waiters();
    }

    /// Union of all requested symbols for the given exchange. Empty set if no one requested anything.
    pub async fn symbols_for_exchange(&self, exchange_id: u64) -> HashSet<String> {
        let g = self.inner.read().await;
        let mut out = HashSet::new();
        for per_exchange in g.values() {
            if let Some(syms) = per_exchange.get(&exchange_id) {
                out.extend(syms.iter().cloned());
            }
        }
        drop(g);
        out
    }

    /// Wait until the next time the registry is updated (`set_connection` or `remove_connection`).
    /// Feed tasks use this to resubscribe immediately when a client sends a watchlist or disconnects.
    pub fn wait_for_change(&self) -> tokio::sync::futures::Notified<'_> {
        self.notify.notified()
    }

    /// Blocks until at least one symbol is requested for `exchange_id`.
    pub async fn wait_until_symbols(&self, exchange_id: u64) {
        loop {
            if !self.symbols_for_exchange(exchange_id).await.is_empty() {
                return;
            }
            let notified = self.wait_for_change();
            if !self.symbols_for_exchange(exchange_id).await.is_empty() {
                return;
            }
            notified.await;
        }
    }
}
