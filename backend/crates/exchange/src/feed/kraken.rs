// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Kraken WebSocket v2 ticker + book feed.

use super::order_book_persist::persist_spot_order_book;
use super::orderbook_subscription::OrderBookSubscriptionRegistry;
use super::state::{OrderBookState, TickerState};
use super::subscription::SubscriptionRegistry;
use super::subscription_union::{merged_spot_symbols, wait_until_merged_spot_symbols};
use super::utc_midnight::spawn_spot_midnight_fetches;
use super::ws_keepalive::{
    kraken_ping_body, new_client_ping_ticker, reply_protocol_ping, text_message,
};
use crate::kraken_symbol::{canonical_to_ws_symbol, ws_symbol_to_canonical};
use crate::{KrakenClient, Ticker24h};
use futures_util::{SinkExt, StreamExt};
use serde::Deserialize;
use std::collections::{HashMap, HashSet};
use std::sync::Arc;
use tokio_tungstenite::{connect_async, tungstenite::Message};

const KRAKEN_WS_URL: &str = "wss://ws.kraken.com/v2";
const KRAKEN_BOOK_DEPTH: u16 = 25;

#[derive(Debug, Deserialize)]
struct KrakenWsMessage {
    channel: Option<String>,
    #[serde(rename = "type")]
    msg_type: Option<String>,
    data: Option<Vec<serde_json::Value>>,
}

#[derive(Debug, Deserialize)]
struct KrakenWsTicker {
    symbol: String,
    bid: Option<f64>,
    ask: Option<f64>,
    last: Option<f64>,
    volume: Option<f64>,
    high: Option<f64>,
    low: Option<f64>,
    change: Option<f64>,
}

#[derive(Debug, Deserialize)]
struct KrakenBookLevel {
    price: f64,
    qty: f64,
}

type LocalBookSide = Vec<(f64, f64)>;

pub async fn run_kraken_feed(
    state: TickerState,
    order_book_state: OrderBookState,
    registry: Arc<SubscriptionRegistry>,
    order_book_registry: Arc<OrderBookSubscriptionRegistry>,
    exchange_id: u64,
    tick_tx: tokio::sync::broadcast::Sender<(String, u64)>,
) {
    super::run_with_backoff::run_with_reconnect("Kraken", true, || {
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

fn do_kraken_subscribe(list: &[String], exchange_id: u64) -> Vec<String> {
    let symbols: Vec<String> = list
        .iter()
        .filter_map(|s| canonical_to_ws_symbol(s))
        .collect();
    super::logging::websocket_ready("Kraken", exchange_id, list.len(), "ticker + book");
    vec![
        serde_json::json!({
            "method": "subscribe",
            "params": {
                "channel": "ticker",
                "symbol": &symbols
            }
        })
        .to_string(),
        serde_json::json!({
            "method": "subscribe",
            "params": {
                "channel": "book",
                "symbol": symbols,
                "depth": KRAKEN_BOOK_DEPTH,
                "snapshot": true
            }
        })
        .to_string(),
    ]
}

fn prices_equal(left: f64, right: f64) -> bool {
    (left - right).abs() < f64::EPSILON
}

fn apply_book_levels(side: &mut LocalBookSide, levels: &[KrakenBookLevel], is_bid: bool) {
    for level in levels {
        if !level.price.is_finite() {
            continue;
        }
        if level.qty <= 0.0 || !level.qty.is_finite() {
            side.retain(|(price, _)| !prices_equal(*price, level.price));
        } else if let Some(existing) = side
            .iter_mut()
            .find(|(price, _)| prices_equal(*price, level.price))
        {
            existing.1 = level.qty;
        } else {
            side.push((level.price, level.qty));
        }
    }
    if is_bid {
        side.sort_by(|left, right| {
            right
                .0
                .partial_cmp(&left.0)
                .unwrap_or(std::cmp::Ordering::Equal)
        });
    } else {
        side.sort_by(|left, right| {
            left.0
                .partial_cmp(&right.0)
                .unwrap_or(std::cmp::Ordering::Equal)
        });
    }
}

async fn handle_kraken_book_message(
    msg: &KrakenWsMessage,
    order_book_state: &OrderBookState,
    exchange_id: u64,
    local_books: &mut HashMap<String, (LocalBookSide, LocalBookSide)>,
) {
    let Some(rows) = msg.data.as_ref() else {
        return;
    };
    for row in rows {
        let Ok(book_row) = serde_json::from_value::<KrakenBookRow>(row.clone()) else {
            continue;
        };
        let symbol = ws_symbol_to_canonical(&book_row.symbol).to_lowercase();
        let entry = local_books.entry(symbol.clone()).or_default();
        if msg.msg_type.as_deref() == Some("snapshot") {
            entry.0 = book_row
                .bids
                .iter()
                .filter(|level| level.qty > 0.0)
                .map(|level| (level.price, level.qty))
                .collect();
            entry.1 = book_row
                .asks
                .iter()
                .filter(|level| level.qty > 0.0)
                .map(|level| (level.price, level.qty))
                .collect();
        } else {
            apply_book_levels(&mut entry.0, &book_row.bids, true);
            apply_book_levels(&mut entry.1, &book_row.asks, false);
        }
        persist_spot_order_book(
            order_book_state,
            &symbol,
            exchange_id,
            &entry.0,
            &entry.1,
            None,
        )
        .await;
    }
}

#[derive(Debug, Deserialize)]
struct KrakenBookRow {
    symbol: String,
    #[serde(default)]
    bids: Vec<KrakenBookLevel>,
    #[serde(default)]
    asks: Vec<KrakenBookLevel>,
}

async fn handle_kraken_text(
    text: &str,
    state: &TickerState,
    order_book_state: &OrderBookState,
    exchange_id: u64,
    tick_tx: &tokio::sync::broadcast::Sender<(String, u64)>,
    local_books: &mut HashMap<String, (LocalBookSide, LocalBookSide)>,
) -> bool {
    let Ok(msg) = serde_json::from_str::<KrakenWsMessage>(text) else {
        return true;
    };
    if msg.channel.as_deref() == Some("book") {
        handle_kraken_book_message(&msg, order_book_state, exchange_id, local_books).await;
        return true;
    }
    if msg.channel.as_deref().is_none_or(|c| c != "ticker") {
        return true;
    }
    let Some(rows) = msg.data else {
        return true;
    };
    for row in rows {
        let Ok(t) = serde_json::from_value::<KrakenWsTicker>(row) else {
            continue;
        };
        let symbol = ws_symbol_to_canonical(&t.symbol).to_lowercase();
        let last_price = t.last.unwrap_or(0.0);
        let volume = t.volume.unwrap_or(0.0);
        let rolling_24h_open = t.change.and_then(|chg| {
            if last_price > 0.0 {
                Some(last_price - chg)
            } else {
                None
            }
        });
        let price_24h_at_midnight = state
            .get_utc_midnight_price(&symbol, exchange_id)
            .await
            .unwrap_or_else(|| rolling_24h_open.unwrap_or(last_price));
        let ticker = Ticker24h {
            symbol: symbol.clone(),
            last_price,
            last_price_display: t.last.map(|p| p.to_string()),
            volume,
            price_at_utc_midnight: Some(price_24h_at_midnight),
            bid_price: t.bid,
            ask_price: t.ask,
            extended: Some(crate::TickerExtended {
                high_24h: t.high,
                low_24h: t.low,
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
            }),
        };
        state.set(symbol.clone(), exchange_id, ticker).await;
        let _ = tick_tx.send((symbol, exchange_id));
    }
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
    let (ws_stream, _) = connect_async(KRAKEN_WS_URL).await?;
    let (mut write, mut read) = ws_stream.split();
    let mut subscribed: HashSet<String> = HashSet::new();
    let mut local_books: HashMap<String, (LocalBookSide, LocalBookSide)> = HashMap::new();
    let mut ping_tick = new_client_ping_ticker();
    ping_tick.tick().await;
    let mut kraken_ping_id = 1_u64;

    loop {
        let wanted = merged_spot_symbols(registry, order_book_registry, exchange_id).await;
        if wanted != subscribed {
            let symbols: Vec<String> = wanted.iter().cloned().collect();
            super::logging::watchlist_updated("Kraken", exchange_id, &symbols);
            if !symbols.is_empty() {
                spawn_spot_midnight_fetches(
                    state.clone(),
                    exchange_id,
                    "Kraken",
                    symbols.clone(),
                    |symbol| {
                        let client = KrakenClient::new();
                        async move { client.get_price_at_utc_midnight(&symbol).await }
                    },
                );
                for body in do_kraken_subscribe(&symbols, exchange_id) {
                    if write.send(text_message(body)).await.is_err() {
                        break;
                    }
                }
            }
            subscribed = wanted;
            local_books.retain(|symbol, _| subscribed.contains(symbol));
        }

        tokio::select! {
            () = registry.wait_for_change() => {}
            () = order_book_registry.wait_for_change() => {}
            _ = ping_tick.tick() => {
                let body = kraken_ping_body(kraken_ping_id);
                kraken_ping_id = kraken_ping_id.wrapping_add(1);
                if write.send(text_message(body)).await.is_err() {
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
                if !handle_kraken_text(
                    &text,
                    state,
                    order_book_state,
                    exchange_id,
                    tick_tx,
                    &mut local_books,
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
