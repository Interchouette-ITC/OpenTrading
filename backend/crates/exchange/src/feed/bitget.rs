// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Bitget spot public WebSocket feed (ticker + books5).

use super::order_book_persist::{parse_string_pair_levels, persist_spot_order_book};
use super::orderbook_subscription::OrderBookSubscriptionRegistry;
use super::state::{OrderBookState, TickerState};
use super::subscription::SubscriptionRegistry;
use super::subscription_union::{merged_spot_symbols, wait_until_merged_spot_symbols};
use super::ws_keepalive::text_message;
use crate::{BitgetClient, Ticker24h};
use futures_util::{SinkExt, StreamExt};
use serde::Deserialize;
use std::collections::HashSet;
use std::sync::Arc;
use std::time::Duration;
use tokio_tungstenite::{connect_async, tungstenite::Message};

const BITGET_WS_URL: &str = "wss://ws.bitget.com/v2/ws/public";
/// Bitget disconnects after 2 minutes without a client `"ping"`; send every 30s per their docs.
const BITGET_PING_INTERVAL_SECS: u64 = 30;

#[derive(Debug, Deserialize)]
struct BitgetWsMessage {
    event: Option<String>,
    code: Option<String>,
    msg: Option<String>,
    arg: Option<BitgetWsArg>,
    data: Option<Vec<serde_json::Value>>,
}

#[derive(Debug, Deserialize)]
struct BitgetWsArg {
    channel: String,
    #[serde(rename = "instId")]
    inst_id: Option<String>,
}

#[derive(Debug, Deserialize)]
struct BitgetWsBooksRow {
    asks: Option<Vec<[String; 2]>>,
    bids: Option<Vec<[String; 2]>>,
    ts: Option<String>,
}

#[derive(Debug, Deserialize)]
struct BitgetWsTicker {
    #[serde(rename = "instId")]
    inst_id: String,
    #[serde(rename = "lastPr")]
    last_pr: String,
    #[serde(rename = "baseVolume")]
    base_volume: String,
    #[serde(rename = "high24h")]
    high_24h: Option<String>,
    #[serde(rename = "low24h")]
    low_24h: Option<String>,
    #[serde(rename = "open24h")]
    open_24h: Option<String>,
    #[serde(rename = "bidPr")]
    bid_pr: Option<String>,
    #[serde(rename = "askPr")]
    ask_pr: Option<String>,
}

pub async fn run_bitget_feed(
    state: TickerState,
    order_book_state: OrderBookState,
    registry: Arc<SubscriptionRegistry>,
    order_book_registry: Arc<OrderBookSubscriptionRegistry>,
    exchange_id: u64,
    tick_tx: tokio::sync::broadcast::Sender<(String, u64)>,
) {
    super::run_with_backoff::run_with_reconnect("Bitget", false, || {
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

fn bitget_ticker_sub_args(symbols: &[String]) -> Vec<serde_json::Value> {
    symbols
        .iter()
        .map(|symbol| {
            serde_json::json!({
                "instType": "SPOT",
                "channel": "ticker",
                "instId": symbol.to_uppercase(),
            })
        })
        .collect()
}

fn bitget_books_sub_args(symbols: &[String]) -> Vec<serde_json::Value> {
    symbols
        .iter()
        .map(|symbol| {
            serde_json::json!({
                "instType": "SPOT",
                "channel": "books5",
                "instId": symbol.to_uppercase(),
            })
        })
        .collect()
}

fn bitget_subscribe_args(symbols: &[String]) -> Vec<serde_json::Value> {
    let mut args = bitget_ticker_sub_args(symbols);
    args.extend(bitget_books_sub_args(symbols));
    args
}

async fn bitget_rest_snapshot(state: &TickerState, symbols: &[String], exchange_id: u64) {
    let client = BitgetClient::new();
    for symbol in symbols {
        match client.get_price_at_utc_midnight(symbol).await {
            Ok(price) => {
                state
                    .set_utc_midnight_price(symbol.clone(), exchange_id, price)
                    .await;
                super::logging::utc_midnight_price_stored("Bitget", symbol, price);
            }
            Err(error) => {
                super::logging::utc_midnight_price_failed("Bitget", symbol, &error);
            }
        }
    }
}

fn bitget_subscribe_message(symbols: &[String]) -> String {
    serde_json::json!({
        "op": "subscribe",
        "args": bitget_subscribe_args(symbols),
    })
    .to_string()
}

fn bitget_unsubscribe_message(symbols: &[String]) -> String {
    serde_json::json!({
        "op": "unsubscribe",
        "args": bitget_subscribe_args(symbols),
    })
    .to_string()
}

/// Returns `true` when the frame was handled as heartbeat control traffic.
async fn handle_bitget_heartbeat(
    text: &str,
    write: &mut futures_util::stream::SplitSink<
        tokio_tungstenite::WebSocketStream<
            tokio_tungstenite::MaybeTlsStream<tokio::net::TcpStream>,
        >,
        Message,
    >,
) -> bool {
    if text == "pong" {
        return true;
    }
    if text == "ping" {
        let _ = write.send(text_message("pong")).await;
        return true;
    }
    false
}

async fn handle_bitget_books(
    arg: &BitgetWsArg,
    rows: Vec<serde_json::Value>,
    order_book_state: &OrderBookState,
    exchange_id: u64,
) {
    for row_value in rows {
        let Ok(row) = serde_json::from_value::<BitgetWsBooksRow>(row_value) else {
            tracing::warn!(inst_id = ?arg.inst_id, "Bitget books row parse failed");
            continue;
        };
        let symbol = arg.inst_id.as_deref().unwrap_or_default().to_lowercase();
        if symbol.is_empty() {
            continue;
        }
        let bids = parse_string_pair_levels(&row.bids.unwrap_or_default());
        let asks = parse_string_pair_levels(&row.asks.unwrap_or_default());
        let updated_at_ms = row.ts.and_then(|v| v.parse::<i64>().ok());
        persist_spot_order_book(
            order_book_state,
            &symbol,
            exchange_id,
            &bids,
            &asks,
            updated_at_ms,
        )
        .await;
    }
}

async fn handle_bitget_ticker_row(
    ticker_row: BitgetWsTicker,
    state: &TickerState,
    exchange_id: u64,
    tick_tx: &tokio::sync::broadcast::Sender<(String, u64)>,
) {
    let symbol = ticker_row.inst_id.to_lowercase();
    let last_price = super::utc_midnight::parse_f64(&ticker_row.last_pr);
    let volume = super::utc_midnight::parse_f64(&ticker_row.base_volume);
    let rolling_24h_open = ticker_row
        .open_24h
        .as_deref()
        .and_then(|value| value.parse::<f64>().ok())
        .filter(|value| value.is_finite() && *value > 0.0);
    let price_24h_at_midnight = state
        .get_utc_midnight_price(&symbol, exchange_id)
        .await
        .unwrap_or_else(|| rolling_24h_open.unwrap_or(last_price));
    let ticker = Ticker24h {
        symbol: symbol.clone(),
        last_price,
        last_price_display: Some(ticker_row.last_pr.clone()),
        volume,
        price_at_utc_midnight: Some(price_24h_at_midnight),
        bid_price: ticker_row
            .bid_pr
            .as_ref()
            .map(|value| super::utc_midnight::parse_f64(value)),
        ask_price: ticker_row
            .ask_pr
            .as_ref()
            .map(|value| super::utc_midnight::parse_f64(value)),
        extended: Some(crate::TickerExtended {
            high_24h: ticker_row
                .high_24h
                .as_deref()
                .map(super::utc_midnight::parse_f64),
            low_24h: ticker_row
                .low_24h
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

async fn handle_bitget_text(
    text: &str,
    state: &TickerState,
    order_book_state: &OrderBookState,
    exchange_id: u64,
    tick_tx: &tokio::sync::broadcast::Sender<(String, u64)>,
) -> bool {
    let Ok(msg) = serde_json::from_str::<BitgetWsMessage>(text) else {
        return true;
    };
    if msg.event.as_deref() == Some("error") {
        tracing::warn!(
            code = msg.code.as_deref().unwrap_or(""),
            message = msg.msg.as_deref().unwrap_or(""),
            "Bitget WebSocket error"
        );
        return true;
    }
    let Some(arg) = msg.arg.as_ref() else {
        return true;
    };
    if arg.channel == "books5" {
        if let Some(rows) = msg.data {
            handle_bitget_books(arg, rows, order_book_state, exchange_id).await;
        }
        return true;
    }
    if arg.channel != "ticker" {
        return true;
    }
    let Some(rows) = msg.data else {
        return true;
    };
    for ticker_value in rows {
        let Ok(ticker_row) = serde_json::from_value::<BitgetWsTicker>(ticker_value) else {
            continue;
        };
        handle_bitget_ticker_row(ticker_row, state, exchange_id, tick_tx).await;
    }
    true
}

async fn apply_bitget_subscription_diff(
    state: &TickerState,
    exchange_id: u64,
    subscribed: &HashSet<String>,
    wanted: &HashSet<String>,
    write: &mut futures_util::stream::SplitSink<
        tokio_tungstenite::WebSocketStream<
            tokio_tungstenite::MaybeTlsStream<tokio::net::TcpStream>,
        >,
        Message,
    >,
) -> Result<(), ()> {
    let removed: Vec<String> = subscribed.difference(wanted).cloned().collect();
    let added: Vec<String> = wanted.difference(subscribed).cloned().collect();
    if removed.is_empty() && added.is_empty() {
        return Ok(());
    }
    if !removed.is_empty() {
        let body = bitget_unsubscribe_message(&removed);
        write.send(text_message(body)).await.map_err(|_| ())?;
    }
    if !added.is_empty() {
        bitget_rest_snapshot(state, &added, exchange_id).await;
        let body = bitget_subscribe_message(&added);
        write.send(text_message(body)).await.map_err(|_| ())?;
    }
    Ok(())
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
    let (ws_stream, _) = connect_async(BITGET_WS_URL).await?;
    let (mut write, mut read) = ws_stream.split();
    let mut subscribed: HashSet<String> = HashSet::new();
    let mut ping_tick = tokio::time::interval(Duration::from_secs(BITGET_PING_INTERVAL_SECS));
    ping_tick.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
    ping_tick.tick().await;

    loop {
        let wanted = merged_spot_symbols(registry, order_book_registry, exchange_id).await;
        if wanted != subscribed {
            let symbols: Vec<String> = wanted.iter().cloned().collect();
            super::logging::watchlist_updated("Bitget", exchange_id, &symbols);
            apply_bitget_subscription_diff(state, exchange_id, &subscribed, &wanted, &mut write)
                .await
                .map_err(|()| "Bitget subscribe send failed")?;
            subscribed = wanted;
            if !symbols.is_empty() {
                super::logging::websocket_ready(
                    "Bitget",
                    exchange_id,
                    symbols.len(),
                    "ticker + books5",
                );
            }
        }

        tokio::select! {
            () = registry.wait_for_change() => {}
            () = order_book_registry.wait_for_change() => {}
            _ = ping_tick.tick() => {
                write
                    .send(text_message("ping"))
                    .await
                    .map_err(|error| format!("Bitget client ping failed: {error}"))?;
            }
            Some(msg) = read.next() => {
                let msg = msg?;
                match msg {
                    Message::Text(text) => {
                        let text = text.as_str();
                        if handle_bitget_heartbeat(text, &mut write).await {
                            continue;
                        }
                        if !handle_bitget_text(text, state, order_book_state, exchange_id, tick_tx).await {
                            break;
                        }
                    }
                    Message::Ping(data) => {
                        let _ = write.send(Message::Pong(data)).await;
                    }
                    Message::Close(_) => break,
                    _ => {}
                }
            }
        }
    }

    let _ = write.send(Message::Close(None)).await;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::{bitget_subscribe_message, bitget_unsubscribe_message};

    #[test]
    fn books_row_parses_two_field_levels() {
        let json = r#"{"asks":[["62190","0.021243"],["62190.52","0.00018"]],"bids":[["62189.99","4.707834"]],"ts":"1783980209473"}"#;
        let row: super::BitgetWsBooksRow = serde_json::from_str(json).expect("parse");
        let asks = super::parse_string_pair_levels(&row.asks.unwrap_or_default());
        let bids = super::parse_string_pair_levels(&row.bids.unwrap_or_default());
        assert_eq!(asks.len(), 2);
        assert_eq!(bids.len(), 1);
        assert!((asks[0].0 - 62190.0).abs() < f64::EPSILON);
    }

    #[test]
    fn subscribe_message_uses_ticker_and_books_channels() {
        let body = bitget_subscribe_message(&["btcusdt".to_string()]);
        let value: serde_json::Value = serde_json::from_str(&body).expect("json");
        assert_eq!(value["op"], "subscribe");
        let args = value["args"].as_array().expect("args");
        assert_eq!(args.len(), 2);
        let channels: Vec<_> = args
            .iter()
            .filter_map(|arg| arg.get("channel").and_then(|v| v.as_str()))
            .collect();
        assert!(channels.contains(&"ticker"));
        assert!(channels.contains(&"books5"));
    }

    #[test]
    fn unsubscribe_message_matches_subscribe_shape() {
        let body = bitget_unsubscribe_message(&["ethusdt".to_string()]);
        let value: serde_json::Value = serde_json::from_str(&body).expect("json");
        assert_eq!(value["op"], "unsubscribe");
        assert_eq!(value["args"][0]["instId"], "ETHUSDT");
    }
}
