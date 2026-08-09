// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! In-memory ticker state shared between exchange WebSocket feeds and API readers.

use crate::Ticker24h;
use crate::instrument::{InstrumentKey, MarketType, OrderBook};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::{RwLock, broadcast};

const ORDERBOOK_UPDATE_CAPACITY: usize = 256;

/// Legacy key alias: spot feeds still identify tickers by `(symbol, exchange_id)`.
pub type TickerKey = (String, u64);

/// Shared state: latest ticker per instrument. Updated by feed tasks, read by API.
#[derive(Clone, Default)]
pub struct TickerState {
    inner: Arc<RwLock<HashMap<InstrumentKey, Ticker24h>>>,
    utc_midnight_prices: Arc<RwLock<HashMap<InstrumentKey, f64>>>,
    rolling_24h_open: Arc<RwLock<HashMap<InstrumentKey, f64>>>,
    last_open_interest: Arc<RwLock<HashMap<InstrumentKey, f64>>>,
}

impl TickerState {
    #[must_use]
    pub fn new() -> Self {
        Self {
            inner: Arc::new(RwLock::new(HashMap::new())),
            utc_midnight_prices: Arc::new(RwLock::new(HashMap::new())),
            rolling_24h_open: Arc::new(RwLock::new(HashMap::new())),
            last_open_interest: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    fn normalize_key(symbol: &str, exchange_id: u64, market_type: MarketType) -> InstrumentKey {
        InstrumentKey {
            symbol: symbol.trim().to_lowercase(),
            exchange_id,
            market_type,
        }
    }

    /// Set UTC midnight price for a spot instrument.
    pub async fn set_utc_midnight_price(&self, symbol: String, exchange_id: u64, price: f64) {
        self.set_utc_midnight_price_for(InstrumentKey::spot(symbol, exchange_id), price)
            .await;
    }

    pub async fn set_utc_midnight_price_for(&self, key: InstrumentKey, price: f64) {
        let mut g = self.utc_midnight_prices.write().await;
        g.insert(key, price);
    }

    /// Get UTC midnight price for a spot instrument.
    pub async fn get_utc_midnight_price(&self, symbol: &str, exchange_id: u64) -> Option<f64> {
        self.get_utc_midnight_price_for(&InstrumentKey::spot(symbol, exchange_id))
            .await
    }

    pub async fn get_utc_midnight_price_for(&self, key: &InstrumentKey) -> Option<f64> {
        let g = self.utc_midnight_prices.read().await;
        g.get(key).copied()
    }

    pub async fn set_rolling_24h_open(&self, symbol: String, exchange_id: u64, value: f64) {
        self.set_rolling_24h_open_for(InstrumentKey::spot(symbol, exchange_id), value)
            .await;
    }

    pub async fn set_rolling_24h_open_for(&self, key: InstrumentKey, value: f64) {
        let mut g = self.rolling_24h_open.write().await;
        g.insert(key, value);
    }

    pub async fn get_rolling_24h_open(&self, symbol: &str, exchange_id: u64) -> Option<f64> {
        self.get_rolling_24h_open_for(&InstrumentKey::spot(symbol, exchange_id))
            .await
    }

    pub async fn get_rolling_24h_open_for(&self, key: &InstrumentKey) -> Option<f64> {
        let g = self.rolling_24h_open.read().await;
        g.get(key).copied()
    }

    /// Set one spot ticker. Called by feed when an exchange sends an update.
    pub async fn set(&self, symbol: String, exchange_id: u64, ticker: Ticker24h) {
        self.set_for(InstrumentKey::spot(symbol, exchange_id), ticker)
            .await;
    }

    pub async fn set_for(&self, key: InstrumentKey, ticker: Ticker24h) {
        let mut g = self.inner.write().await;
        g.insert(key, ticker);
    }

    /// Get one spot ticker by symbol and `exchange_id`.
    pub async fn get(&self, symbol: &str, exchange_id: u64) -> Option<Ticker24h> {
        self.get_for(&InstrumentKey::spot(symbol, exchange_id))
            .await
    }

    pub async fn get_for(&self, key: &InstrumentKey) -> Option<Ticker24h> {
        let g = self.inner.read().await;
        g.get(key).cloned()
    }

    pub async fn get_with_market_type(
        &self,
        symbol: &str,
        exchange_id: u64,
        market_type: MarketType,
    ) -> Option<Ticker24h> {
        self.get_for(&Self::normalize_key(symbol, exchange_id, market_type))
            .await
    }

    /// Resolves a ticker using the requested market type, then other types supported on the exchange.
    pub async fn get_with_market_type_fallback(
        &self,
        symbol: &str,
        exchange_id: u64,
        market_type: MarketType,
    ) -> Option<(MarketType, Ticker24h)> {
        if let Some(ticker) = self
            .get_with_market_type(symbol, exchange_id, market_type)
            .await
        {
            return Some((market_type, ticker));
        }
        let descriptor = crate::descriptor_for_id(exchange_id)?;
        for &candidate in descriptor.supported_market_types {
            if candidate == market_type {
                continue;
            }
            if let Some(ticker) = self
                .get_with_market_type(symbol, exchange_id, candidate)
                .await
            {
                return Some((candidate, ticker));
            }
        }
        None
    }

    /// Get tickers for requested spot `(symbol, exchange_id)` pairs.
    pub async fn get_many(&self, items: &[(String, u64)]) -> Vec<(String, u64, Ticker24h)> {
        let g = self.inner.read().await;
        items
            .iter()
            .filter_map(|(symbol, exchange_id)| {
                let key = InstrumentKey::spot(symbol, *exchange_id);
                g.get(&key)
                    .map(|t| (symbol.clone(), *exchange_id, t.clone()))
            })
            .collect()
    }

    /// Get tickers for instruments with explicit market type.
    pub async fn get_many_with_market_type(
        &self,
        items: &[(String, u64, MarketType)],
    ) -> Vec<(String, u64, MarketType, Ticker24h)> {
        let g = self.inner.read().await;
        items
            .iter()
            .filter_map(|(symbol, exchange_id, market_type)| {
                let key = Self::normalize_key(symbol, *exchange_id, *market_type);
                g.get(&key)
                    .map(|t| (symbol.clone(), *exchange_id, *market_type, t.clone()))
            })
            .collect()
    }

    pub async fn snapshot(&self) -> HashMap<InstrumentKey, Ticker24h> {
        let g = self.inner.read().await;
        g.clone()
    }

    /// Returns the last stored open interest for an instrument, if any.
    pub async fn get_last_open_interest_for(&self, key: &InstrumentKey) -> Option<f64> {
        let g = self.last_open_interest.read().await;
        g.get(key).copied()
    }

    /// Stores open interest and returns the delta from the previous value when present.
    pub async fn record_open_interest_for(
        &self,
        key: InstrumentKey,
        open_interest: f64,
    ) -> Option<f64> {
        if !open_interest.is_finite() {
            return None;
        }
        let mut g = self.last_open_interest.write().await;
        let delta = g.get(&key).map(|previous| open_interest - previous);
        g.insert(key, open_interest);
        drop(g);
        delta.filter(|value| value.is_finite())
    }
}

/// Shared state: latest order book per instrument. Updated by feeds that maintain depth.
#[derive(Clone)]
pub struct OrderBookState {
    inner: Arc<RwLock<HashMap<InstrumentKey, OrderBook>>>,
    update_tx: broadcast::Sender<InstrumentKey>,
}

impl Default for OrderBookState {
    fn default() -> Self {
        Self::new()
    }
}

impl OrderBookState {
    #[must_use]
    pub fn new() -> Self {
        let (update_tx, _) = broadcast::channel(ORDERBOOK_UPDATE_CAPACITY);
        Self {
            inner: Arc::new(RwLock::new(HashMap::new())),
            update_tx,
        }
    }

    #[must_use]
    pub fn subscribe(&self) -> broadcast::Receiver<InstrumentKey> {
        self.update_tx.subscribe()
    }

    pub async fn set_for(&self, key: InstrumentKey, book: OrderBook) {
        let mut g = self.inner.write().await;
        g.insert(key.clone(), book);
        drop(g);
        let _ = self.update_tx.send(key);
    }

    pub async fn get_for(&self, key: &InstrumentKey) -> Option<OrderBook> {
        let g = self.inner.read().await;
        g.get(key).cloned()
    }

    pub async fn get(
        &self,
        symbol: &str,
        exchange_id: u64,
        market_type: MarketType,
    ) -> Option<OrderBook> {
        self.get_for(&InstrumentKey {
            symbol: symbol.trim().to_lowercase(),
            exchange_id,
            market_type,
        })
        .await
    }

    /// Blocks until `key` is updated or `timeout` elapses, then returns the latest book if any.
    pub async fn wait_for_update(
        &self,
        key: &InstrumentKey,
        timeout: std::time::Duration,
    ) -> Option<OrderBook> {
        if let Some(book) = self.get_for(key).await {
            return Some(book);
        }
        let mut rx = self.subscribe();
        let deadline = tokio::time::Instant::now() + timeout;
        loop {
            let remaining = deadline.saturating_duration_since(tokio::time::Instant::now());
            if remaining.is_zero() {
                return self.get_for(key).await;
            }
            tokio::select! {
                result = rx.recv() => {
                    match result {
                        Ok(updated) if updated == *key => {
                            return self.get_for(key).await;
                        }
                        Ok(_) | Err(broadcast::error::RecvError::Lagged(_)) => {}
                        Err(broadcast::error::RecvError::Closed) => {
                            return self.get_for(key).await;
                        }
                    }
                }
                () = tokio::time::sleep(remaining) => {
                    return self.get_for(key).await;
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::TickerState;
    use crate::MarketType;

    #[tokio::test]
    async fn utc_midnight_price_isolated_per_exchange() {
        let state = TickerState::new();
        state
            .set_utc_midnight_price("btcusdt".to_string(), 1, 60_000.0)
            .await;
        state
            .set_utc_midnight_price("btcusdt".to_string(), 4, 61_000.0)
            .await;

        assert_eq!(
            state.get_utc_midnight_price("BTCUSDT", 1).await,
            Some(60_000.0)
        );
        assert_eq!(
            state.get_utc_midnight_price("btcusdt", 4).await,
            Some(61_000.0)
        );
        assert_eq!(state.get_utc_midnight_price("btcusdt", 5).await, None);
    }

    #[tokio::test]
    async fn open_interest_delta_tracks_previous_value() {
        let state = TickerState::new();
        let key = crate::InstrumentKey {
            symbol: "btcusd".to_string(),
            exchange_id: 10,
            market_type: MarketType::Perpetual,
        };
        assert_eq!(
            state.record_open_interest_for(key.clone(), 100.0).await,
            None
        );
        assert_eq!(
            state.record_open_interest_for(key.clone(), 125.0).await,
            Some(25.0)
        );
        assert_eq!(state.get_last_open_interest_for(&key).await, Some(125.0));
    }

    #[tokio::test]
    async fn spot_and_perpetual_keys_are_distinct() {
        let state = TickerState::new();
        let spot = crate::Ticker24h {
            symbol: "BTCUSDT".to_string(),
            last_price: 1.0,
            last_price_display: None,
            volume: 0.0,
            price_at_utc_midnight: None,
            bid_price: None,
            ask_price: None,
            extended: None,
        };
        let perp = crate::Ticker24h {
            last_price: 2.0,
            ..spot.clone()
        };
        state
            .set_for(
                crate::InstrumentKey {
                    symbol: "btcusdt".to_string(),
                    exchange_id: 1,
                    market_type: MarketType::Spot,
                },
                spot,
            )
            .await;
        state
            .set_for(
                crate::InstrumentKey {
                    symbol: "btcusdt".to_string(),
                    exchange_id: 1,
                    market_type: MarketType::Perpetual,
                },
                perp,
            )
            .await;

        assert_eq!(
            state.get("BTCUSDT", 1).await.map(|t| t.last_price),
            Some(1.0)
        );
        assert_eq!(
            state
                .get_with_market_type("BTCUSDT", 1, MarketType::Perpetual)
                .await
                .map(|t| t.last_price),
            Some(2.0)
        );
    }

    #[tokio::test]
    async fn order_book_update_notifies_subscribers() {
        use super::OrderBookState;
        use crate::{OrderBook, OrderBookLevel};

        let state = OrderBookState::new();
        let mut rx = state.subscribe();
        let key = crate::InstrumentKey::spot("btcusdt", 3);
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
        state.set_for(key.clone(), book).await;
        let notified = rx.recv().await.expect("broadcast");
        assert_eq!(notified, key);
    }
}
