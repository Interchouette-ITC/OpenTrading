// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Deribit perpetual WebSocket feed (`ticker` + `book` channels).

use super::orderbook_subscription::OrderBookSubscriptionRegistry;
use super::state::{OrderBookState, TickerState};
use super::subscription::SubscriptionRegistry;
use super::subscription_union::{merged_symbols_for_market, wait_until_merged_symbols_for_market};
use super::utc_midnight;
use super::ws_keepalive::{reply_protocol_ping, text_message};
use crate::common::order_book::{FEED_ORDERBOOK_MAX_DEPTH, from_sorted_sides};
use crate::deribit::{DeribitClient, instrument_to_canonical};
use crate::instrument::InstrumentKey;
use crate::{MarketType, Ticker24h, TickerExtended};
use futures_util::{SinkExt, StreamExt};
use serde::Deserialize;
use std::collections::HashSet;
use std::sync::Arc;
use tokio_tungstenite::{connect_async, tungstenite::Message};

const DERIBIT_WS_URL: &str = "wss://www.deribit.com/ws/api/v2";

#[derive(Debug, Deserialize)]
struct WsMessage {
    method: Option<String>,
    params: Option<WsParams>,
}

#[derive(Debug, Deserialize)]
struct WsParams {
    channel: Option<String>,
    data: Option<serde_json::Value>,
    #[serde(rename = "type")]
    kind: Option<String>,
}

#[derive(Debug, Deserialize)]
struct WsTicker {
    instrument_name: String,
    last_price: Option<f64>,
    mark_price: Option<f64>,
    best_bid_price: Option<f64>,
    best_ask_price: Option<f64>,
    stats: Option<WsTickerStats>,
}

#[derive(Debug, Deserialize)]
struct WsTickerStats {
    high: Option<f64>,
    low: Option<f64>,
    volume: Option<f64>,
    volume_usd: Option<f64>,
}

#[derive(Debug, Deserialize)]
struct WsBook {
    instrument_name: String,
    bids: Vec<[f64; 2]>,
    asks: Vec<[f64; 2]>,
}

pub async fn run_deribit_feed(
    state: TickerState,
    order_book_state: OrderBookState,
    registry: Arc<SubscriptionRegistry>,
    order_book_registry: Arc<OrderBookSubscriptionRegistry>,
    exchange_id: u64,
    tick_tx: tokio::sync::broadcast::Sender<(String, u64)>,
) {
    super::run_with_backoff::run_with_reconnect("Deribit", false, || {
        connect_and_run(
            &state,
            &order_book_state,
            &registry,
            &order_book_registry,
            exchange_id,
            &tick_tx,
        )
    })
    .await;
}

fn spawn_deribit_rest_snapshots(state: &TickerState, list: &[String], exchange_id: u64) {
    for symbol in list {
        let state = state.clone();
        let symbol = symbol.clone();
        tokio::spawn(async move {
            let client = DeribitClient::new();
            let key = InstrumentKey {
                symbol: symbol.trim().to_lowercase(),
                exchange_id,
                market_type: MarketType::Perpetual,
            };
            match client.get_price_at_utc_midnight(&symbol).await {
                Ok(price) => {
                    state.set_utc_midnight_price_for(key.clone(), price).await;
                    super::logging::utc_midnight_price_stored("Deribit", &symbol, price);
                }
                Err(error) => {
                    super::logging::utc_midnight_price_failed("Deribit", &symbol, &error);
                }
            }
            match client.get_rolling_24h_open(&symbol).await {
                Ok(rolling_open) => {
                    state.set_rolling_24h_open_for(key, rolling_open).await;
                }
                Err(error) => {
                    tracing::warn!(
                        symbol = %symbol,
                        error = %error,
                        exchange = "Deribit",
                        "Deribit: rolling 24h open snapshot failed"
                    );
                }
            }
        });
    }
}

async fn do_deribit_subscribe(list: &[String], exchange_id: u64) -> Vec<String> {
    let client = DeribitClient::new();
    let mut channels = Vec::new();
    for symbol in list {
        let Ok(instrument) = client.wire_instrument_for_symbol(symbol).await else {
            continue;
        };
        channels.push(format!("ticker.{instrument}.100ms"));
        channels.push(format!("book.{instrument}.none.10.100ms"));
    }
    if channels.is_empty() {
        return Vec::new();
    }
    super::logging::websocket_ready("Deribit", exchange_id, list.len(), "ticker + book");
    vec![
        serde_json::json!({
            "jsonrpc": "2.0",
            "id": 1,
            "method": "public/subscribe",
            "params": { "channels": channels }
        })
        .to_string(),
    ]
}

/// Deribit `public/test` JSON when the server sends a heartbeat `test_request`.
fn deribit_test_reply() -> String {
    serde_json::json!({
        "jsonrpc": "2.0",
        "id": 9191,
        "method": "public/test",
        "params": {}
    })
    .to_string()
}

/// Returns `true` when the frame is Deribit heartbeat control traffic (not market data).
fn is_deribit_heartbeat(text: &str) -> bool {
    let Ok(msg) = serde_json::from_str::<WsMessage>(text) else {
        return false;
    };
    msg.method.as_deref() == Some("heartbeat")
}

/// Returns `true` when Deribit expects a `public/test` reply before closing the socket.
fn deribit_needs_test_reply(text: &str) -> bool {
    let Ok(msg) = serde_json::from_str::<WsMessage>(text) else {
        return false;
    };
    if msg.method.as_deref() != Some("heartbeat") {
        return false;
    }
    msg.params
        .as_ref()
        .and_then(|params| params.kind.as_deref())
        == Some("test_request")
}

async fn persist_deribit_book(
    order_book_state: &OrderBookState,
    exchange_id: u64,
    book: &WsBook,
) -> Option<String> {
    let canonical = instrument_to_canonical(&book.instrument_name).ok()?;
    let bids: Vec<(f64, f64)> = book
        .bids
        .iter()
        .filter_map(|level| {
            let price = level.first().copied().filter(|value| value.is_finite())?;
            let quantity = level
                .get(1)
                .copied()
                .filter(|value| value.is_finite() && *value > 0.0)?;
            Some((price, quantity))
        })
        .collect();
    let asks: Vec<(f64, f64)> = book
        .asks
        .iter()
        .filter_map(|level| {
            let price = level.first().copied().filter(|value| value.is_finite())?;
            let quantity = level
                .get(1)
                .copied()
                .filter(|value| value.is_finite() && *value > 0.0)?;
            Some((price, quantity))
        })
        .collect();
    let snapshot = from_sorted_sides(
        &bids,
        &asks,
        FEED_ORDERBOOK_MAX_DEPTH,
        Some(utc_midnight::now_epoch_ms()),
    );
    let key = InstrumentKey {
        symbol: canonical.to_lowercase(),
        exchange_id,
        market_type: MarketType::Perpetual,
    };
    order_book_state.set_for(key, snapshot).await;
    Some(canonical)
}

async fn handle_deribit_text(
    text: &str,
    state: &TickerState,
    order_book_state: &OrderBookState,
    exchange_id: u64,
    tick_tx: &tokio::sync::broadcast::Sender<(String, u64)>,
    bbo_by_instrument: &mut std::collections::HashMap<String, (Option<f64>, Option<f64>)>,
) -> bool {
    let Ok(msg) = serde_json::from_str::<WsMessage>(text) else {
        return true;
    };
    if msg.method.as_deref() == Some("heartbeat") {
        return true;
    }
    let Some(params) = msg.params else {
        return true;
    };
    let Some(channel) = params.channel else {
        return true;
    };
    let Some(data) = params.data else {
        return true;
    };
    if channel.starts_with("book.") {
        if let Ok(book) = serde_json::from_value::<WsBook>(data) {
            let bid = book.bids.first().and_then(|level| level.first().copied());
            let ask = book.asks.first().and_then(|level| level.first().copied());
            bbo_by_instrument.insert(book.instrument_name.clone(), (bid, ask));
            let _ = persist_deribit_book(order_book_state, exchange_id, &book).await;
            if let Ok(symbol) =
                apply_bbo_update(state, exchange_id, &book.instrument_name, bid, ask, tick_tx).await
            {
                let _ = tick_tx.send((symbol, exchange_id));
            }
        }
        return true;
    }
    if !channel.starts_with("ticker.") {
        return true;
    }
    let Ok(ticker) = serde_json::from_value::<WsTicker>(data) else {
        return true;
    };
    let Ok(canonical) = instrument_to_canonical(&ticker.instrument_name) else {
        return true;
    };
    let key = InstrumentKey {
        symbol: canonical.to_lowercase(),
        exchange_id,
        market_type: MarketType::Perpetual,
    };
    let (bid, ask) = bbo_by_instrument
        .get(&ticker.instrument_name)
        .copied()
        .unwrap_or((ticker.best_bid_price, ticker.best_ask_price));
    let last_price = ticker
        .last_price
        .or(ticker.mark_price)
        .filter(|value| value.is_finite())
        .unwrap_or(0.0);
    let volume = ticker
        .stats
        .as_ref()
        .and_then(|stats| stats.volume)
        .filter(|value| value.is_finite())
        .unwrap_or(0.0);
    let quote_volume = ticker
        .stats
        .as_ref()
        .and_then(|stats| stats.volume_usd)
        .filter(|value| value.is_finite());
    let price_at_utc_midnight = state.get_utc_midnight_price_for(&key).await;
    let rolling_24h_open = state.get_rolling_24h_open_for(&key).await;
    let ticker_out = Ticker24h {
        symbol: canonical.clone(),
        last_price,
        last_price_display: ticker.last_price.map(|value| value.to_string()),
        volume,
        price_at_utc_midnight,
        bid_price: bid,
        ask_price: ask,
        extended: Some(TickerExtended {
            high_24h: ticker.stats.as_ref().and_then(|stats| stats.high),
            low_24h: ticker.stats.as_ref().and_then(|stats| stats.low),
            weighted_avg_price: None,
            prev_day_close: None,
            quote_volume,
            num_trades: None,
            stats_open_time: None,
            stats_close_time: None,
            first_trade_id: None,
            last_trade_id: None,
            last_trade_qty: None,
            rolling_24h_open,
        }),
    };
    state.set_for(key, ticker_out).await;
    let _ = tick_tx.send((canonical, exchange_id));
    true
}

async fn apply_bbo_update(
    state: &TickerState,
    exchange_id: u64,
    instrument: &str,
    bid: Option<f64>,
    ask: Option<f64>,
    _tick_tx: &tokio::sync::broadcast::Sender<(String, u64)>,
) -> Result<String, ()> {
    let canonical = instrument_to_canonical(instrument).map_err(|_| ())?;
    let key = InstrumentKey {
        symbol: canonical.to_lowercase(),
        exchange_id,
        market_type: MarketType::Perpetual,
    };
    let Some(mut ticker) = state.get_for(&key).await else {
        return Err(());
    };
    ticker.bid_price = bid;
    ticker.ask_price = ask;
    state.set_for(key, ticker).await;
    Ok(canonical)
}

async fn connect_and_run(
    state: &TickerState,
    order_book_state: &OrderBookState,
    registry: &SubscriptionRegistry,
    order_book_registry: &OrderBookSubscriptionRegistry,
    exchange_id: u64,
    tick_tx: &tokio::sync::broadcast::Sender<(String, u64)>,
) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    wait_until_merged_symbols_for_market(
        registry,
        order_book_registry,
        exchange_id,
        MarketType::Perpetual,
    )
    .await;
    let (ws_stream, _) = connect_async(DERIBIT_WS_URL).await?;
    let (mut write, mut read) = ws_stream.split();
    let heartbeat = serde_json::json!({
        "jsonrpc": "2.0",
        "id": 2,
        "method": "public/set_heartbeat",
        "params": { "interval": 30 }
    })
    .to_string();
    let _ = write.send(text_message(heartbeat)).await;
    let mut subscribed: HashSet<String> = HashSet::new();
    let mut bbo_by_instrument: std::collections::HashMap<String, (Option<f64>, Option<f64>)> =
        std::collections::HashMap::new();

    loop {
        let wanted = merged_symbols_for_market(
            registry,
            order_book_registry,
            exchange_id,
            MarketType::Perpetual,
        )
        .await;
        if wanted != subscribed {
            let symbols: Vec<String> = wanted.iter().cloned().collect();
            super::logging::watchlist_updated("Deribit", exchange_id, &symbols);
            if !symbols.is_empty() {
                spawn_deribit_rest_snapshots(state, &symbols, exchange_id);
                for body in do_deribit_subscribe(&symbols, exchange_id).await {
                    if write.send(text_message(body)).await.is_err() {
                        break;
                    }
                }
            }
            subscribed = wanted;
        }

        tokio::select! {
            () = registry.wait_for_change() => {}
            () = order_book_registry.wait_for_change() => {}
            Some(msg) = read.next() => {
                let msg = msg?;
                let text = match msg {
                    Message::Text(t) => t.to_string(),
                    Message::Ping(data) => {
                        let _ = reply_protocol_ping(&mut write, data).await;
                        continue;
                    }
                    Message::Close(_) => break,
                    _ => continue,
                };
                if is_deribit_heartbeat(&text) {
                    if deribit_needs_test_reply(&text) {
                        let _ = write.send(text_message(deribit_test_reply())).await;
                    }
                    continue;
                }
                if !handle_deribit_text(
                    &text,
                    state,
                    order_book_state,
                    exchange_id,
                    tick_tx,
                    &mut bbo_by_instrument,
                )
                .await
                {
                    break;
                }
            }
        }
    }
    Ok(())
}
