// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Exchange WebSocket feeds: connect to exchange ticker streams, maintain in-memory state.
//! Subscription set is driven by watchlist clients; same pattern for all exchanges.

mod binance;
mod binance_depth;
mod bitget;
mod bitstamp;
mod bitunix_depth;
mod bitunix_perpetual;
mod bybit;
mod coinbase;
mod constants;
mod deribit;
mod htx;
mod hyperliquid;
mod kraken;
mod kucoin;
mod logging;
mod okx;
mod order_book_persist;
mod orderbook_acquire;
mod orderbook_subscription;
mod run_with_backoff;
mod state;
mod subscription;
mod subscription_union;
pub mod utc_midnight;
mod ws_keepalive;

pub use orderbook_acquire::{PRECOMPUTE_ORDERBOOK_WAIT, acquire_orderbook_for_precompute};
pub use orderbook_subscription::{OrderBookSubscriptionRegistry, PRECOMPUTE_CONNECTION_ID};
pub use state::{OrderBookState, TickerKey, TickerState};
pub use subscription::{ConnectionId, SubscriptionRegistry};

/// Run the Binance 24hr ticker WebSocket feed.
pub async fn run_binance_feed(
    state: TickerState,
    registry: std::sync::Arc<SubscriptionRegistry>,
    exchange_id: u64,
    tick_tx: tokio::sync::broadcast::Sender<(String, u64)>,
) {
    binance::run_binance_feed(state, registry, exchange_id, tick_tx).await;
}

/// Run the Binance partial depth WebSocket feed (`depth20@100ms`) for watchlist and order book panel.
pub async fn run_binance_depth_feed(
    order_book_state: OrderBookState,
    watchlist_registry: std::sync::Arc<SubscriptionRegistry>,
    order_book_registry: std::sync::Arc<OrderBookSubscriptionRegistry>,
    exchange_id: u64,
) {
    binance_depth::run_binance_depth_feed(
        order_book_state,
        watchlist_registry,
        order_book_registry,
        exchange_id,
    )
    .await;
}

/// Run the `KuCoin` ticker WebSocket feed (bullet-public token + connect + subscribe).
pub async fn run_kucoin_feed(
    state: TickerState,
    order_book_state: OrderBookState,
    registry: std::sync::Arc<SubscriptionRegistry>,
    order_book_registry: std::sync::Arc<OrderBookSubscriptionRegistry>,
    exchange_id: u64,
    tick_tx: tokio::sync::broadcast::Sender<(String, u64)>,
) {
    kucoin::run_kucoin_feed(
        state,
        order_book_state,
        registry,
        order_book_registry,
        exchange_id,
        tick_tx,
    )
    .await;
}

/// Run the Coinbase Exchange ticker WebSocket feed.
pub async fn run_coinbase_feed(
    state: TickerState,
    order_book_state: OrderBookState,
    registry: std::sync::Arc<SubscriptionRegistry>,
    order_book_registry: std::sync::Arc<OrderBookSubscriptionRegistry>,
    exchange_id: u64,
    tick_tx: tokio::sync::broadcast::Sender<(String, u64)>,
) {
    coinbase::run_coinbase_feed(
        state,
        order_book_state,
        registry,
        order_book_registry,
        exchange_id,
        tick_tx,
    )
    .await;
}

/// Run the OKX public WebSocket feed.
pub async fn run_okx_feed(
    state: TickerState,
    order_book_state: OrderBookState,
    registry: std::sync::Arc<SubscriptionRegistry>,
    order_book_registry: std::sync::Arc<OrderBookSubscriptionRegistry>,
    exchange_id: u64,
    tick_tx: tokio::sync::broadcast::Sender<(String, u64)>,
) {
    okx::run_okx_feed(
        state,
        order_book_state,
        registry,
        order_book_registry,
        exchange_id,
        tick_tx,
    )
    .await;
}

pub async fn run_bybit_feed(
    state: TickerState,
    order_book_state: OrderBookState,
    registry: std::sync::Arc<SubscriptionRegistry>,
    order_book_registry: std::sync::Arc<OrderBookSubscriptionRegistry>,
    exchange_id: u64,
    tick_tx: tokio::sync::broadcast::Sender<(String, u64)>,
) {
    bybit::run_bybit_feed(
        state,
        order_book_state,
        registry,
        order_book_registry,
        exchange_id,
        tick_tx,
    )
    .await;
}

pub async fn run_kraken_feed(
    state: TickerState,
    order_book_state: OrderBookState,
    registry: std::sync::Arc<SubscriptionRegistry>,
    order_book_registry: std::sync::Arc<OrderBookSubscriptionRegistry>,
    exchange_id: u64,
    tick_tx: tokio::sync::broadcast::Sender<(String, u64)>,
) {
    kraken::run_kraken_feed(
        state,
        order_book_state,
        registry,
        order_book_registry,
        exchange_id,
        tick_tx,
    )
    .await;
}

pub async fn run_bitget_feed(
    state: TickerState,
    order_book_state: OrderBookState,
    registry: std::sync::Arc<SubscriptionRegistry>,
    order_book_registry: std::sync::Arc<OrderBookSubscriptionRegistry>,
    exchange_id: u64,
    tick_tx: tokio::sync::broadcast::Sender<(String, u64)>,
) {
    bitget::run_bitget_feed(
        state,
        order_book_state,
        registry,
        order_book_registry,
        exchange_id,
        tick_tx,
    )
    .await;
}

pub async fn run_bitstamp_feed(
    state: TickerState,
    order_book_state: OrderBookState,
    registry: std::sync::Arc<SubscriptionRegistry>,
    order_book_registry: std::sync::Arc<OrderBookSubscriptionRegistry>,
    exchange_id: u64,
    tick_tx: tokio::sync::broadcast::Sender<(String, u64)>,
) {
    bitstamp::run_bitstamp_feed(
        state,
        order_book_state,
        registry,
        order_book_registry,
        exchange_id,
        tick_tx,
    )
    .await;
}

pub async fn run_htx_feed(
    state: TickerState,
    order_book_state: OrderBookState,
    registry: std::sync::Arc<SubscriptionRegistry>,
    order_book_registry: std::sync::Arc<OrderBookSubscriptionRegistry>,
    exchange_id: u64,
    tick_tx: tokio::sync::broadcast::Sender<(String, u64)>,
) {
    htx::run_htx_feed(
        state,
        order_book_state,
        registry,
        order_book_registry,
        exchange_id,
        tick_tx,
    )
    .await;
}

pub async fn run_hyperliquid_feed(
    state: TickerState,
    order_book_state: OrderBookState,
    registry: std::sync::Arc<SubscriptionRegistry>,
    order_book_registry: std::sync::Arc<OrderBookSubscriptionRegistry>,
    exchange_id: u64,
    tick_tx: tokio::sync::broadcast::Sender<(String, u64)>,
) {
    hyperliquid::run_hyperliquid_feed(
        state,
        order_book_state,
        registry,
        order_book_registry,
        exchange_id,
        tick_tx,
    )
    .await;
}

pub async fn run_deribit_feed(
    state: TickerState,
    order_book_state: OrderBookState,
    registry: std::sync::Arc<SubscriptionRegistry>,
    order_book_registry: std::sync::Arc<OrderBookSubscriptionRegistry>,
    exchange_id: u64,
    tick_tx: tokio::sync::broadcast::Sender<(String, u64)>,
) {
    deribit::run_deribit_feed(
        state,
        order_book_state,
        registry,
        order_book_registry,
        exchange_id,
        tick_tx,
    )
    .await;
}

pub async fn run_bitunix_perpetual_feed(
    state: TickerState,
    order_book_state: OrderBookState,
    registry: std::sync::Arc<SubscriptionRegistry>,
    order_book_registry: std::sync::Arc<OrderBookSubscriptionRegistry>,
    exchange_id: u64,
    tick_tx: tokio::sync::broadcast::Sender<(String, u64)>,
) {
    bitunix_perpetual::run_bitunix_perpetual_feed(
        state,
        order_book_state,
        registry,
        order_book_registry,
        exchange_id,
        tick_tx,
    )
    .await;
}
