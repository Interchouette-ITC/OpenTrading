// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Coinbase Exchange WebSocket ticker feed. Connects to ws-feed, subscribes to registry symbols
//! (`product_id` format BTC-USDT), parses ticker and `level2_batch` order book messages, updates state.

use super::orderbook_subscription::OrderBookSubscriptionRegistry;
use super::state::{OrderBookState, TickerState};
use super::subscription::SubscriptionRegistry;
use super::subscription_union::{merged_spot_symbols, wait_until_merged_spot_symbols};
use super::utc_midnight;
use super::ws_keepalive::text_message;
use crate::common::order_book::{FEED_ORDERBOOK_MAX_DEPTH, from_sorted_sides};
use crate::instrument::InstrumentKey;
use crate::{CoinbaseClient, Ticker24h};
use futures_util::{SinkExt, StreamExt};
use serde::Deserialize;
use std::collections::HashMap;
use std::collections::HashSet;
use std::sync::Arc;
use tokio_tungstenite::{connect_async, tungstenite::Message};

const COINBASE_WS_URL: &str = "wss://ws-feed.exchange.coinbase.com";

/// Per-product order book: (bids desc by price, asks asc by price).
type OrderBookSide = Vec<(f64, f64)>;

/// Registry symbol (BASE+QUOTE, e.g. btcusdt, ethusdc) -> Coinbase `product_id` "BASE-QUOTE".
fn coinbase_product_ids(symbols: &[String]) -> Vec<String> {
    symbols
        .iter()
        .filter_map(|symbol| crate::symbol_to_product_id(symbol))
        .filter(|product_id| !product_id.is_empty())
        .collect()
}

/// Coinbase `product_id` "BASE-QUOTE" -> state symbol "BASEQUOTE".
fn from_coinbase_product_id(s: &str) -> String {
    crate::symbol_from_product_id(s)
}

/// Fetch initial UTC midnight price from REST API (1h candles 48 + `find_utc_midnight_price`, same as REST).
async fn fetch_initial_midnight_price(product_id: &str) -> Option<f64> {
    let client = CoinbaseClient::new();
    let symbol_state = from_coinbase_product_id(product_id).to_lowercase();
    match client.get_price_at_utc_midnight(&symbol_state).await {
        Ok(price) => {
            if price > 0.0 {
                tracing::debug!(
                    product_id = %product_id,
                    symbol_state = %symbol_state,
                    price = price,
                    "Coinbase: fetched initial UTC midnight price from REST"
                );
                return Some(price);
            }
            tracing::warn!(
                product_id = %product_id,
                "Coinbase: REST API returned invalid price (<= 0)"
            );
        }
        Err(e) => {
            tracing::warn!(
                product_id = %product_id,
                error = %e,
                "Coinbase: REST API request failed"
            );
        }
    }
    None
}

#[derive(Debug, Deserialize)]
struct CoinbaseTickerMessage {
    #[serde(rename = "type")]
    msg_type: Option<String>,
    product_id: Option<String>,
    price: Option<String>,
    last_size: Option<String>,
    #[serde(rename = "open_24h", default)]
    open_24h: Option<String>,
}

/// Apply l2update changes to (bids, asks) vecs; returns new top-of-book (bid, ask).
fn apply_l2update(
    changes: Option<&Vec<serde_json::Value>>,
    bids: &mut Vec<(f64, f64)>,
    asks: &mut Vec<(f64, f64)>,
) -> (Option<f64>, Option<f64>) {
    let Some(changes) = changes else {
        return (bids.first().map(|(p, _)| *p), asks.first().map(|(p, _)| *p));
    };
    for c in changes {
        let arr = match c.as_array() {
            Some(a) if a.len() >= 3 => a,
            _ => continue,
        };
        let side = arr[0].as_str();
        let price = arr[1]
            .as_str()
            .and_then(|s| s.parse::<f64>().ok())
            .filter(|&v| v.is_finite());
        let qty = arr[2]
            .as_str()
            .and_then(|s| s.parse::<f64>().ok())
            .unwrap_or(0.0);
        let Some(price) = price else { continue };
        match side {
            Some("buy") => {
                bids.retain(|(p, _)| (*p - price).abs() > 1e-12);
                if qty > 0.0 {
                    bids.push((price, qty));
                }
                bids.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));
            }
            Some("sell") => {
                asks.retain(|(p, _)| (*p - price).abs() > 1e-12);
                if qty > 0.0 {
                    asks.push((price, qty));
                }
                asks.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(std::cmp::Ordering::Equal));
            }
            _ => {}
        }
    }
    (bids.first().map(|(p, _)| *p), asks.first().map(|(p, _)| *p))
}

pub async fn run_coinbase_feed(
    state: TickerState,
    order_book_state: OrderBookState,
    registry: Arc<SubscriptionRegistry>,
    order_book_registry: Arc<OrderBookSubscriptionRegistry>,
    exchange_id: u64,
    tick_tx: tokio::sync::broadcast::Sender<(String, u64)>,
) {
    super::run_with_backoff::run_with_reconnect("Coinbase", true, || {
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

async fn persist_order_book(
    order_book_state: &OrderBookState,
    symbol: &str,
    exchange_id: u64,
    bids: &OrderBookSide,
    asks: &OrderBookSide,
) {
    let book = from_sorted_sides(
        bids,
        asks,
        FEED_ORDERBOOK_MAX_DEPTH,
        Some(utc_midnight::now_epoch_ms()),
    );
    order_book_state
        .set_for(InstrumentKey::spot(symbol, exchange_id), book)
        .await;
}

const fn default_ticker_extended() -> crate::TickerExtended {
    crate::TickerExtended {
        high_24h: None,
        low_24h: None,
        weighted_avg_price: None,
        prev_day_close: None,
        quote_volume: None,
        num_trades: None,
        stats_open_time: None,
        stats_close_time: None,
        first_trade_id: None,
        last_trade_id: None,
        last_trade_qty: None,
        rolling_24h_open: None,
    }
}

/// Builds subscribe JSON for ticker, `level2_batch`, and heartbeat channels.
fn build_coinbase_subscribe_messages(product_ids: &[String]) -> Vec<String> {
    if product_ids.is_empty() {
        return Vec::new();
    }
    vec![
        serde_json::json!({
            "type": "subscribe",
            "channels": [
                { "name": "ticker", "product_ids": product_ids },
                { "name": "level2_batch", "product_ids": product_ids },
                { "name": "heartbeat", "product_ids": product_ids }
            ]
        })
        .to_string(),
    ]
}

fn spawn_coinbase_midnight_fetches(state: &TickerState, exchange_id: u64, product_ids: &[String]) {
    for product_id in product_ids {
        let state = state.clone();
        let product_id = product_id.clone();
        tokio::spawn(async move {
            if let Some(price) = fetch_initial_midnight_price(&product_id).await {
                let symbol = from_coinbase_product_id(&product_id).to_lowercase();
                state
                    .set_utc_midnight_price(symbol, exchange_id, price)
                    .await;
                super::logging::utc_midnight_price_stored("Coinbase", &product_id, price);
            } else {
                super::logging::utc_midnight_price_failed(
                    "Coinbase",
                    &product_id,
                    &"no price returned",
                );
            }
        });
    }
}

async fn handle_coinbase_snapshot(
    product_id_str: &str,
    json_val: &serde_json::Value,
    state: &TickerState,
    order_book_state: &OrderBookState,
    exchange_id: u64,
    tick_tx: &tokio::sync::broadcast::Sender<(String, u64)>,
    order_book: &mut HashMap<String, (OrderBookSide, OrderBookSide)>,
) {
    let bids_arr = json_val.get("bids").and_then(|v| v.as_array());
    let asks_arr = json_val.get("asks").and_then(|v| v.as_array());
    let mut bids: OrderBookSide = bids_arr
        .map_or_else(|| [].iter(), |a| a.iter())
        .filter_map(|v| {
            let a = v.as_array()?;
            let p = a.first()?.as_str()?.parse::<f64>().ok()?;
            let s = a.get(1)?.as_str()?.parse::<f64>().ok()?;
            if p.is_finite() && s >= 0.0 {
                Some((p, s))
            } else {
                None
            }
        })
        .collect();
    let mut asks: OrderBookSide = asks_arr
        .map_or_else(|| [].iter(), |a| a.iter())
        .filter_map(|v| {
            let a = v.as_array()?;
            let p = a.first()?.as_str()?.parse::<f64>().ok()?;
            let s = a.get(1)?.as_str()?.parse::<f64>().ok()?;
            if p.is_finite() && s >= 0.0 {
                Some((p, s))
            } else {
                None
            }
        })
        .collect();
    bids.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));
    asks.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(std::cmp::Ordering::Equal));
    order_book.insert(product_id_str.to_string(), (bids.clone(), asks.clone()));
    let symbol = from_coinbase_product_id(product_id_str).to_lowercase();
    persist_order_book(order_book_state, &symbol, exchange_id, &bids, &asks).await;
    let (bid, ask) = (
        order_book
            .get(product_id_str)
            .and_then(|(b, _)| b.first().map(|(p, _)| *p)),
        order_book
            .get(product_id_str)
            .and_then(|(_, a)| a.first().map(|(p, _)| *p)),
    );
    if let Some(mut ticker) = state.get(&symbol, exchange_id).await {
        ticker.bid_price = bid;
        ticker.ask_price = ask;
        if ticker.extended.is_none() {
            ticker.extended = Some(default_ticker_extended());
        }
        state.set(symbol.clone(), exchange_id, ticker).await;
        let _ = tick_tx.send((symbol, exchange_id));
    }
}

async fn handle_coinbase_text(
    text: &str,
    state: &TickerState,
    order_book_state: &OrderBookState,
    exchange_id: u64,
    tick_tx: &tokio::sync::broadcast::Sender<(String, u64)>,
    order_book: &mut HashMap<String, (OrderBookSide, OrderBookSide)>,
) {
    if let Ok(json_val) = serde_json::from_str::<serde_json::Value>(text) {
        let product_id = json_val.get("product_id").and_then(|v| v.as_str());
        let msg_type = json_val.get("type").and_then(|v| v.as_str());

        if msg_type == Some("error") {
            tracing::error!(
                message = json_val
                    .get("message")
                    .and_then(|v| v.as_str())
                    .unwrap_or(""),
                reason = json_val
                    .get("reason")
                    .and_then(|v| v.as_str())
                    .unwrap_or(""),
                "Coinbase WebSocket error"
            );
            return;
        }

        if msg_type == Some("snapshot") {
            if let Some(product_id_str) = product_id {
                handle_coinbase_snapshot(
                    product_id_str,
                    &json_val,
                    state,
                    order_book_state,
                    exchange_id,
                    tick_tx,
                    order_book,
                )
                .await;
            }
            return;
        }

        if msg_type == Some("l2update") {
            if let Some(product_id_str) = product_id {
                let changes = json_val.get("changes").and_then(|v| v.as_array());
                let entry = order_book.entry(product_id_str.to_string()).or_default();
                let (bid, ask) = apply_l2update(changes, &mut entry.0, &mut entry.1);
                let symbol = from_coinbase_product_id(product_id_str).to_lowercase();
                persist_order_book(order_book_state, &symbol, exchange_id, &entry.0, &entry.1)
                    .await;
                if let Some(mut ticker) = state.get(&symbol, exchange_id).await {
                    ticker.bid_price = bid;
                    ticker.ask_price = ask;
                    if ticker.extended.is_none() {
                        ticker.extended = Some(default_ticker_extended());
                    }
                    state.set(symbol.clone(), exchange_id, ticker).await;
                    let _ = tick_tx.send((symbol, exchange_id));
                }
            }
            return;
        }

        if let Some(product_id_str) = product_id {
            let symbol = from_coinbase_product_id(product_id_str).to_lowercase();
            if let Some(candles_arr) = json_val.get("candles").and_then(|v| v.as_array()) {
                if let Some(candle) = candles_arr.first()
                    && let Some(open_str) = candle.get("open").and_then(|v| v.as_str())
                {
                    let open_price = utc_midnight::parse_f64(open_str);
                    if open_price > 0.0 {
                        state
                            .set_utc_midnight_price(symbol.clone(), exchange_id, open_price)
                            .await;
                    }
                    return;
                }
            } else if let Some(open_str) = json_val.get("open").and_then(|v| v.as_str()) {
                let open_price = utc_midnight::parse_f64(open_str);
                if open_price > 0.0 {
                    state
                        .set_utc_midnight_price(symbol.clone(), exchange_id, open_price)
                        .await;
                }
                return;
            }
        }
    }

    if let Ok(ws) = serde_json::from_str::<CoinbaseTickerMessage>(text) {
        handle_coinbase_ticker_message(ws, state, exchange_id, tick_tx, order_book).await;
    }
}

async fn handle_coinbase_ticker_message(
    ws: CoinbaseTickerMessage,
    state: &TickerState,
    exchange_id: u64,
    tick_tx: &tokio::sync::broadcast::Sender<(String, u64)>,
    order_book: &HashMap<String, (OrderBookSide, OrderBookSide)>,
) {
    if ws.msg_type.as_deref() != Some("ticker") {
        return;
    }
    let Some(product_id) = ws.product_id else {
        return;
    };
    let Some(price_str) = ws.price else { return };
    let symbol = from_coinbase_product_id(&product_id).to_lowercase();
    let last_price = utc_midnight::parse_f64(&price_str);
    let volume = ws.last_size.as_deref().map_or(0.0, utc_midnight::parse_f64);
    let price_24h_at_midnight = state.get_utc_midnight_price(&symbol, exchange_id).await;
    let rolling_24h_open = ws
        .open_24h
        .as_deref()
        .map(utc_midnight::parse_f64)
        .filter(|v| *v > 0.0);
    let existing = state.get(&symbol, exchange_id).await;
    let (bid_price, ask_price) = match order_book.get(&product_id) {
        Some((bids, asks)) => (bids.first().map(|(p, _)| *p), asks.first().map(|(p, _)| *p)),
        None => (
            existing.as_ref().and_then(|t| t.bid_price),
            existing.as_ref().and_then(|t| t.ask_price),
        ),
    };
    let extended = crate::TickerExtended {
        high_24h: None,
        low_24h: None,
        weighted_avg_price: None,
        prev_day_close: None,
        quote_volume: None,
        num_trades: None,
        stats_open_time: None,
        stats_close_time: None,
        first_trade_id: None,
        last_trade_id: None,
        last_trade_qty: None,
        rolling_24h_open,
    };
    let ticker = Ticker24h {
        symbol: symbol.clone(),
        last_price,
        last_price_display: Some(price_str.clone()),
        volume,
        price_at_utc_midnight: price_24h_at_midnight,
        bid_price,
        ask_price,
        extended: Some(extended),
    };
    state.set(symbol.clone(), exchange_id, ticker).await;
    let _ = tick_tx.send((symbol, exchange_id));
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
    let (ws_stream, _) = connect_async(COINBASE_WS_URL).await?;
    let (mut write, mut read) = ws_stream.split();
    let mut subscribed: HashSet<String> = HashSet::new();
    let mut order_book: HashMap<String, (OrderBookSide, OrderBookSide)> = HashMap::new();

    loop {
        let wanted = merged_spot_symbols(registry, order_book_registry, exchange_id).await;
        if wanted != subscribed {
            let symbols: Vec<String> = wanted.iter().cloned().collect();
            super::logging::watchlist_updated("Coinbase", exchange_id, &symbols);
            if !symbols.is_empty() {
                let product_ids = coinbase_product_ids(&symbols);
                if !product_ids.is_empty() {
                    spawn_coinbase_midnight_fetches(state, exchange_id, &product_ids);
                    super::logging::websocket_ready(
                        "Coinbase",
                        exchange_id,
                        product_ids.len(),
                        "ticker + level2_batch + heartbeat",
                    );
                    for body in build_coinbase_subscribe_messages(&product_ids) {
                        if write.send(text_message(body)).await.is_err() {
                            break;
                        }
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
                        let _ = super::ws_keepalive::reply_protocol_ping(&mut write, data).await;
                        continue;
                    }
                    Message::Close(_) => break,
                    _ => continue,
                };
                handle_coinbase_text(
                    &text,
                    state,
                    order_book_state,
                    exchange_id,
                    tick_tx,
                    &mut order_book,
                )
                .await;
            }
        }
    }

    Ok(())
}
