// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Bitstamp public WebSocket feed (live trades + order book).

use super::orderbook_subscription::OrderBookSubscriptionRegistry;
use super::state::{OrderBookState, TickerState};
use super::subscription::SubscriptionRegistry;
use super::subscription_union::{merged_spot_symbols, wait_until_merged_spot_symbols};
use super::utc_midnight;
use super::ws_keepalive::{empty_ping, new_client_ping_ticker, reply_protocol_ping, text_message};
use crate::bitstamp::{canonical_to_wire, wire_to_canonical};
use crate::common::order_book::{FEED_ORDERBOOK_MAX_DEPTH, from_sorted_sides};
use crate::instrument::InstrumentKey;
use crate::{BitstampClient, Ticker24h, TickerBySymbol};
use futures_util::{SinkExt, StreamExt};
use serde::Deserialize;
use std::collections::HashMap;
use std::sync::Arc;
use tokio_tungstenite::{connect_async, tungstenite::Message};

const BITSTAMP_WS_URL: &str = "wss://ws.bitstamp.net";

#[derive(Debug, Deserialize)]
struct BitstampWsEnvelope {
    event: Option<String>,
    channel: Option<String>,
    data: Option<serde_json::Value>,
}

#[derive(Debug, Deserialize)]
struct BitstampTrade {
    price: f64,
}

#[derive(Debug, Deserialize)]
struct BitstampOrderBook {
    bids: Vec<Vec<String>>,
    asks: Vec<Vec<String>>,
}

pub async fn run_bitstamp_feed(
    state: TickerState,
    order_book_state: OrderBookState,
    registry: Arc<SubscriptionRegistry>,
    order_book_registry: Arc<OrderBookSubscriptionRegistry>,
    exchange_id: u64,
    tick_tx: tokio::sync::broadcast::Sender<(String, u64)>,
) {
    super::run_with_backoff::run_with_reconnect("Bitstamp", true, || {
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

fn do_bitstamp_subscribe(list: &[String], exchange_id: u64) -> Vec<String> {
    super::logging::websocket_ready(
        "Bitstamp",
        exchange_id,
        list.len(),
        "live_trades + diff_order_book",
    );
    list.iter()
        .flat_map(|s| {
            let wire = canonical_to_wire(s);
            vec![
                serde_json::json!({
                    "event": "bts:subscribe",
                    "data": {"channel": format!("live_trades_{wire}")}
                })
                .to_string(),
                serde_json::json!({
                    "event": "bts:subscribe",
                    "data": {"channel": format!("diff_order_book_{wire}")}
                })
                .to_string(),
            ]
        })
        .collect()
}

fn spawn_bitstamp_rest_snapshots(state: &TickerState, list: &[String], exchange_id: u64) {
    for symbol in list {
        let state = state.clone();
        let symbol = symbol.clone();
        tokio::spawn(async move {
            let client = BitstampClient::new();
            match client.ticker_for_symbol(&symbol).await {
                Ok(ticker) => {
                    if let Some(midnight) = ticker.price_at_utc_midnight {
                        state
                            .set_utc_midnight_price(symbol.clone(), exchange_id, midnight)
                            .await;
                    }
                    state.set(symbol.clone(), exchange_id, ticker.clone()).await;
                    super::logging::utc_midnight_price_stored(
                        "Bitstamp",
                        &symbol,
                        ticker.last_price,
                    );
                }
                Err(error) => {
                    super::logging::utc_midnight_price_failed("Bitstamp", &symbol, &error);
                }
            }
        });
    }
}

fn symbol_from_channel(channel: &str) -> Option<String> {
    let wire = channel
        .strip_prefix("live_trades_")
        .or_else(|| channel.strip_prefix("diff_order_book_"))?;
    Some(wire_to_canonical(wire).to_lowercase())
}

async fn handle_bitstamp_text(
    text: &str,
    state: &TickerState,
    order_book_state: &OrderBookState,
    exchange_id: u64,
    tick_tx: &tokio::sync::broadcast::Sender<(String, u64)>,
    books: &mut HashMap<String, (Option<f64>, Option<f64>)>,
) -> bool {
    let Ok(env) = serde_json::from_str::<BitstampWsEnvelope>(text) else {
        return true;
    };
    if env.event.as_deref() == Some("bts:subscription_succeeded") {
        return true;
    }
    let Some(channel) = env.channel else {
        return true;
    };
    let Some(symbol) = symbol_from_channel(&channel) else {
        return true;
    };
    let Some(data) = env.data else {
        return true;
    };

    if channel.starts_with("diff_order_book_") {
        if let Ok(book) = serde_json::from_value::<BitstampOrderBook>(data) {
            let bid = book
                .bids
                .first()
                .and_then(|row| row.first())
                .and_then(|s| s.parse::<f64>().ok());
            let ask = book
                .asks
                .first()
                .and_then(|row| row.first())
                .and_then(|s| s.parse::<f64>().ok());
            books.insert(symbol.clone(), (bid, ask));
            let bids: Vec<(f64, f64)> = book
                .bids
                .iter()
                .filter_map(|row| {
                    let price = row.first()?.parse::<f64>().ok()?;
                    let quantity = row.get(1)?.parse::<f64>().ok()?;
                    (price.is_finite() && quantity.is_finite() && quantity > 0.0)
                        .then_some((price, quantity))
                })
                .collect();
            let asks: Vec<(f64, f64)> = book
                .asks
                .iter()
                .filter_map(|row| {
                    let price = row.first()?.parse::<f64>().ok()?;
                    let quantity = row.get(1)?.parse::<f64>().ok()?;
                    (price.is_finite() && quantity.is_finite() && quantity > 0.0)
                        .then_some((price, quantity))
                })
                .collect();
            let snapshot = from_sorted_sides(
                &bids,
                &asks,
                FEED_ORDERBOOK_MAX_DEPTH,
                Some(utc_midnight::now_epoch_ms()),
            );
            order_book_state
                .set_for(InstrumentKey::spot(&symbol, exchange_id), snapshot)
                .await;
            if let Some(mut ticker) = state.get(&symbol, exchange_id).await {
                ticker.bid_price = bid;
                ticker.ask_price = ask;
                state.set(symbol.clone(), exchange_id, ticker).await;
                let _ = tick_tx.send((symbol, exchange_id));
            }
        }
        return true;
    }

    if !channel.starts_with("live_trades_") {
        return true;
    }
    let Ok(trade) = serde_json::from_value::<BitstampTrade>(data) else {
        return true;
    };
    let last_price = trade.price;
    let (bid_price, ask_price) = books.get(&symbol).copied().unwrap_or((None, None));
    let existing = state.get(&symbol, exchange_id).await;
    let volume = existing.as_ref().map_or(0.0, |t| t.volume);
    let rolling_24h_open = existing
        .as_ref()
        .and_then(|t| t.extended.as_ref())
        .and_then(|e| e.rolling_24h_open);
    let price_24h_at_midnight = state
        .get_utc_midnight_price(&symbol, exchange_id)
        .await
        .unwrap_or_else(|| rolling_24h_open.unwrap_or(last_price));
    let ticker = Ticker24h {
        symbol: symbol.clone(),
        last_price,
        last_price_display: Some(trade.price.to_string()),
        volume,
        price_at_utc_midnight: Some(price_24h_at_midnight),
        bid_price: bid_price.or_else(|| existing.as_ref().and_then(|t| t.bid_price)),
        ask_price: ask_price.or_else(|| existing.as_ref().and_then(|t| t.ask_price)),
        extended: existing.and_then(|t| t.extended),
    };
    state.set(symbol.clone(), exchange_id, ticker).await;
    let _ = tick_tx.send((symbol, exchange_id));
    true
}

async fn connect_and_run(
    state: &TickerState,
    order_book_state: &OrderBookState,
    registry: &SubscriptionRegistry,
    order_book_registry: &OrderBookSubscriptionRegistry,
    exchange_id: u64,
    tick_tx: &tokio::sync::broadcast::Sender<(String, u64)>,
) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    wait_until_merged_spot_symbols(registry, order_book_registry, exchange_id).await;
    let (ws_stream, _) = connect_async(BITSTAMP_WS_URL).await?;
    let (mut write, mut read) = ws_stream.split();
    let mut subscribed: std::collections::HashSet<String> = std::collections::HashSet::new();
    let mut books: HashMap<String, (Option<f64>, Option<f64>)> = HashMap::new();
    let mut ping_tick = new_client_ping_ticker();
    ping_tick.tick().await;

    loop {
        let wanted = merged_spot_symbols(registry, order_book_registry, exchange_id).await;
        if wanted != subscribed {
            let symbols: Vec<String> = wanted.iter().cloned().collect();
            super::logging::watchlist_updated("Bitstamp", exchange_id, &symbols);
            if !symbols.is_empty() {
                spawn_bitstamp_rest_snapshots(state, &symbols, exchange_id);
                for body in do_bitstamp_subscribe(&symbols, exchange_id) {
                    if write.send(text_message(body)).await.is_err() {
                        return Ok(());
                    }
                }
            }
            subscribed = wanted;
        }

        tokio::select! {
            () = registry.wait_for_change() => {}
            () = order_book_registry.wait_for_change() => {}
            _ = ping_tick.tick() => {
                if write.send(empty_ping()).await.is_err() {
                    break;
                }
            }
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
                if !handle_bitstamp_text(
                    &text,
                    state,
                    order_book_state,
                    exchange_id,
                    tick_tx,
                    &mut books,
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
