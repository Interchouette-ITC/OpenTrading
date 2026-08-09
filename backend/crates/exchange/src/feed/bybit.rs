// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Bybit v5 spot public WebSocket feed (tickers + orderbook).

use super::order_book_persist::{
    apply_level_deltas, parse_json_string_pair_levels, parse_json_string_pair_levels_with_zero,
    persist_spot_order_book,
};
use super::orderbook_subscription::OrderBookSubscriptionRegistry;
use super::state::{OrderBookState, TickerState};
use super::subscription::SubscriptionRegistry;
use super::subscription_union::{merged_spot_symbols, wait_until_merged_spot_symbols};
use super::utc_midnight::spawn_spot_midnight_fetches;
use super::ws_keepalive::{
    bybit_ping_body, new_client_ping_ticker, reply_protocol_ping, text_message,
};
use crate::{BybitClient, Ticker24h};
use futures_util::{SinkExt, StreamExt};
use serde::Deserialize;
use std::collections::{HashMap, HashSet};
use std::sync::Arc;
use tokio_tungstenite::{connect_async, tungstenite::Message};

const BYBIT_WS_URL: &str = "wss://stream.bybit.com/v5/public/spot";

type LocalBookSide = Vec<(f64, f64)>;

#[derive(Debug, Deserialize)]
struct BybitWsMessage {
    topic: Option<String>,
    #[serde(rename = "type")]
    msg_type: Option<String>,
    ts: Option<i64>,
    data: Option<serde_json::Value>,
}

#[derive(Debug, Deserialize)]
struct BybitWsTicker {
    symbol: String,
    #[serde(rename = "lastPrice")]
    last_price: String,
    #[serde(rename = "volume24h")]
    volume_24h: String,
    #[serde(rename = "highPrice24h")]
    high_price_24h: Option<String>,
    #[serde(rename = "lowPrice24h")]
    low_price_24h: Option<String>,
    #[serde(rename = "prevPrice24h")]
    prev_price_24h: Option<String>,
    #[serde(rename = "bid1Price")]
    bid1_price: Option<String>,
    #[serde(rename = "ask1Price")]
    ask1_price: Option<String>,
}

#[derive(Debug, Deserialize)]
struct BybitWsKline {
    open: String,
}

pub async fn run_bybit_feed(
    state: TickerState,
    order_book_state: OrderBookState,
    registry: Arc<SubscriptionRegistry>,
    order_book_registry: Arc<OrderBookSubscriptionRegistry>,
    exchange_id: u64,
    tick_tx: tokio::sync::broadcast::Sender<(String, u64)>,
) {
    super::run_with_backoff::run_with_reconnect("Bybit", true, || {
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

fn do_bybit_subscribe(list: &[String], exchange_id: u64) -> String {
    let args: Vec<String> = list
        .iter()
        .flat_map(|s| {
            let sym = s.to_uppercase();
            vec![
                format!("tickers.{sym}"),
                format!("kline.D.{sym}"),
                format!("orderbook.50.{sym}"),
            ]
        })
        .collect();
    super::logging::websocket_ready(
        "Bybit",
        exchange_id,
        list.len(),
        "tickers + kline.D + orderbook.50",
    );
    serde_json::json!({"op": "subscribe", "args": args}).to_string()
}

async fn handle_bybit_kline(
    topic: &str,
    data: Option<serde_json::Value>,
    state: &TickerState,
    exchange_id: u64,
) {
    let symbol = topic.trim_start_matches("kline.D.").to_lowercase();
    let Some(data) = data else {
        return;
    };
    let rows: Vec<BybitWsKline> = if data.is_array() {
        serde_json::from_value(data).unwrap_or_default()
    } else if let Ok(row) = serde_json::from_value::<BybitWsKline>(data) {
        vec![row]
    } else {
        vec![]
    };
    if let Some(row) = rows.first() {
        let open = super::utc_midnight::parse_f64(&row.open);
        state
            .set_utc_midnight_price(symbol, exchange_id, open)
            .await;
    }
}

async fn handle_bybit_orderbook(
    topic: &str,
    msg_type: Option<&str>,
    data: serde_json::Value,
    order_book_state: &OrderBookState,
    exchange_id: u64,
    local_books: &mut HashMap<String, (LocalBookSide, LocalBookSide)>,
    updated_at_ms: Option<i64>,
) {
    let symbol = data
        .get("s")
        .and_then(|v| v.as_str())
        .unwrap_or_else(|| topic.rsplit('.').next().unwrap_or_default())
        .to_lowercase();
    let entry = local_books.entry(symbol.clone()).or_default();
    if msg_type == Some("snapshot") {
        entry.0 = parse_json_string_pair_levels(data.get("b"));
        entry.1 = parse_json_string_pair_levels(data.get("a"));
    } else {
        let bid_deltas = parse_json_string_pair_levels_with_zero(data.get("b"));
        let ask_deltas = parse_json_string_pair_levels_with_zero(data.get("a"));
        apply_level_deltas(&mut entry.0, &bid_deltas, true);
        apply_level_deltas(&mut entry.1, &ask_deltas, false);
    }
    persist_spot_order_book(
        order_book_state,
        &symbol,
        exchange_id,
        &entry.0,
        &entry.1,
        updated_at_ms,
    )
    .await;
}

async fn handle_bybit_ticker(
    data: serde_json::Value,
    state: &TickerState,
    exchange_id: u64,
    tick_tx: &tokio::sync::broadcast::Sender<(String, u64)>,
) {
    let Ok(t) = serde_json::from_value::<BybitWsTicker>(data) else {
        return;
    };
    let symbol = t.symbol.to_lowercase();
    let last_price = super::utc_midnight::parse_f64(&t.last_price);
    let volume = super::utc_midnight::parse_f64(&t.volume_24h);
    let rolling_24h_open = t
        .prev_price_24h
        .as_deref()
        .and_then(|v| v.parse::<f64>().ok())
        .filter(|v| v.is_finite() && *v > 0.0);
    let price_24h_at_midnight = state
        .get_utc_midnight_price(&symbol, exchange_id)
        .await
        .unwrap_or_else(|| rolling_24h_open.unwrap_or(last_price));
    let bid_price = t
        .bid1_price
        .as_ref()
        .map(|s| super::utc_midnight::parse_f64(s));
    let ask_price = t
        .ask1_price
        .as_ref()
        .map(|s| super::utc_midnight::parse_f64(s));
    let ticker = Ticker24h {
        symbol: symbol.clone(),
        last_price,
        last_price_display: Some(t.last_price.clone()),
        volume,
        price_at_utc_midnight: Some(price_24h_at_midnight),
        bid_price,
        ask_price,
        extended: Some(crate::TickerExtended {
            high_24h: t
                .high_price_24h
                .as_deref()
                .map(super::utc_midnight::parse_f64),
            low_24h: t
                .low_price_24h
                .as_deref()
                .map(super::utc_midnight::parse_f64),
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

async fn handle_bybit_text(
    text: &str,
    state: &TickerState,
    order_book_state: &OrderBookState,
    exchange_id: u64,
    tick_tx: &tokio::sync::broadcast::Sender<(String, u64)>,
    local_books: &mut HashMap<String, (LocalBookSide, LocalBookSide)>,
) -> bool {
    let Ok(msg) = serde_json::from_str::<BybitWsMessage>(text) else {
        return true;
    };
    let Some(topic) = msg.topic else {
        return true;
    };
    if topic.starts_with("kline.D.") {
        handle_bybit_kline(&topic, msg.data, state, exchange_id).await;
        return true;
    }
    if topic.starts_with("orderbook.") {
        if let Some(data) = msg.data {
            handle_bybit_orderbook(
                &topic,
                msg.msg_type.as_deref(),
                data,
                order_book_state,
                exchange_id,
                local_books,
                msg.ts,
            )
            .await;
        }
        return true;
    }
    if !topic.starts_with("tickers.") {
        return true;
    }
    if let Some(data) = msg.data {
        handle_bybit_ticker(data, state, exchange_id, tick_tx).await;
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
    let (ws_stream, _) = connect_async(BYBIT_WS_URL).await?;
    let (mut write, mut read) = ws_stream.split();
    let mut subscribed: HashSet<String> = HashSet::new();
    let mut local_books: HashMap<String, (LocalBookSide, LocalBookSide)> = HashMap::new();
    let mut ping_tick = new_client_ping_ticker();
    ping_tick.tick().await;

    loop {
        let wanted = merged_spot_symbols(registry, order_book_registry, exchange_id).await;
        if wanted != subscribed {
            let symbols: Vec<String> = wanted.iter().cloned().collect();
            super::logging::watchlist_updated("Bybit", exchange_id, &symbols);
            if !symbols.is_empty() {
                spawn_spot_midnight_fetches(
                    state.clone(),
                    exchange_id,
                    "Bybit",
                    symbols.clone(),
                    |symbol| {
                        let client = BybitClient::new();
                        async move { client.get_price_at_utc_midnight(&symbol).await }
                    },
                );
                let body = do_bybit_subscribe(&symbols, exchange_id);
                if write.send(text_message(body)).await.is_err() {
                    break;
                }
            }
            local_books.retain(|symbol, _| wanted.contains(symbol));
            subscribed = wanted;
        }

        tokio::select! {
            () = registry.wait_for_change() => {}
            () = order_book_registry.wait_for_change() => {}
            _ = ping_tick.tick() => {
                if write.send(text_message(bybit_ping_body())).await.is_err() {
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
                if !handle_bybit_text(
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

#[cfg(test)]
mod tests {
    use super::BybitWsMessage;

    #[test]
    fn orderbook_message_parses_snapshot_type_and_ts() {
        let text = r#"{
            "topic": "orderbook.50.BTCUSDT",
            "type": "snapshot",
            "ts": 1672304484978,
            "data": {
                "s": "BTCUSDT",
                "b": [["100.0", "1.0"]],
                "a": [["101.0", "2.0"]]
            }
        }"#;
        let msg: BybitWsMessage = serde_json::from_str(text).expect("json");
        assert_eq!(msg.msg_type.as_deref(), Some("snapshot"));
        assert_eq!(msg.ts, Some(1_672_304_484_978));
    }
}
