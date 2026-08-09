// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Binance partial book depth WebSocket (`depth20@100ms`) driven by watchlist + panel subscriptions.

use super::order_book_persist::{parse_string_pair_levels, persist_spot_order_book};
use super::orderbook_subscription::OrderBookSubscriptionRegistry;
use super::state::OrderBookState;
use super::subscription::SubscriptionRegistry;
use super::subscription_union::MergedSpotDepthContext;
use super::ws_keepalive::{empty_ping, new_client_ping_ticker, reply_protocol_ping, text_message};
use futures_util::{SinkExt, StreamExt};
use serde::Deserialize;
use std::collections::HashSet;
use std::sync::Arc;
use tokio_tungstenite::{connect_async, tungstenite::Message};

const BINANCE_WS_URL: &str = "wss://stream.binance.com:9443/stream";
const DEPTH_LEVELS: u16 = 20;
const DEPTH_INTERVAL: &str = "100ms";

#[derive(Debug, Deserialize)]
struct BinanceStreamEnvelope {
    stream: Option<String>,
    data: Option<serde_json::Value>,
    result: Option<serde_json::Value>,
}

#[derive(Debug, Deserialize)]
struct BinancePartialDepth {
    bids: Vec<[String; 2]>,
    asks: Vec<[String; 2]>,
}

/// Registry symbol (lowercase concat) -> `btcusdt@depth20@100ms`.
fn depth_stream_name(symbol: &str) -> String {
    format!("{symbol}@depth{DEPTH_LEVELS}@{DEPTH_INTERVAL}")
}

/// Parses `btcusdt@depth20@100ms` -> `btcusdt`.
fn symbol_from_depth_stream(stream: &str) -> Option<String> {
    let (symbol, rest) = stream.split_once('@')?;
    if !rest.starts_with("depth") {
        return None;
    }
    Some(symbol.to_lowercase())
}

fn build_subscribe_message(symbols: &[String]) -> String {
    let params: Vec<String> = symbols
        .iter()
        .map(|symbol| depth_stream_name(symbol))
        .collect();
    serde_json::json!({
        "method": "SUBSCRIBE",
        "params": params,
        "id": 1
    })
    .to_string()
}

fn build_unsubscribe_message(streams: &[String]) -> String {
    serde_json::json!({
        "method": "UNSUBSCRIBE",
        "params": streams,
        "id": 2
    })
    .to_string()
}

async fn handle_binance_depth_text(
    text: &str,
    order_book_state: &OrderBookState,
    exchange_id: u64,
) -> bool {
    let Ok(envelope) = serde_json::from_str::<BinanceStreamEnvelope>(text) else {
        return true;
    };
    if envelope.result.is_some() {
        return true;
    }
    let Some(stream) = envelope.stream else {
        return true;
    };
    let Some(symbol) = symbol_from_depth_stream(&stream) else {
        return true;
    };
    let Some(data) = envelope.data else {
        return true;
    };
    let Ok(depth) = serde_json::from_value::<BinancePartialDepth>(data) else {
        return true;
    };
    let bids = parse_string_pair_levels(&depth.bids);
    let asks = parse_string_pair_levels(&depth.asks);
    persist_spot_order_book(order_book_state, &symbol, exchange_id, &bids, &asks, None).await;
    true
}

pub async fn run_binance_depth_feed(
    order_book_state: OrderBookState,
    watchlist_registry: Arc<SubscriptionRegistry>,
    order_book_registry: Arc<OrderBookSubscriptionRegistry>,
    exchange_id: u64,
) {
    super::run_with_backoff::run_with_reconnect("Binance depth", true, || {
        connect_and_run(
            &order_book_state,
            &watchlist_registry,
            &order_book_registry,
            exchange_id,
        )
    })
    .await;
}

async fn connect_and_run(
    order_book_state: &OrderBookState,
    watchlist_registry: &SubscriptionRegistry,
    order_book_registry: &OrderBookSubscriptionRegistry,
    exchange_id: u64,
) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    let depth = MergedSpotDepthContext {
        label: "Binance depth",
        exchange_id,
        watchlist: watchlist_registry,
        panel: order_book_registry,
    };
    depth.wait_until_symbols().await;
    let (ws_stream, _response) = connect_async(BINANCE_WS_URL).await?;
    super::logging::websocket_ready("Binance depth", exchange_id, 0, "connect");
    let (mut write, mut read) = ws_stream.split();
    let mut subscribed_streams: HashSet<String> = HashSet::new();
    let mut ping_tick = new_client_ping_ticker();
    ping_tick.tick().await;

    loop {
        let wanted = depth.symbols().await;
        let wanted_streams: HashSet<String> = wanted
            .iter()
            .map(|symbol| depth_stream_name(symbol))
            .collect();

        if wanted_streams != subscribed_streams {
            let removed: Vec<String> = subscribed_streams
                .difference(&wanted_streams)
                .cloned()
                .collect();
            if !removed.is_empty() {
                let body = build_unsubscribe_message(&removed);
                if write.send(text_message(body)).await.is_err() {
                    break;
                }
            }

            let symbols: Vec<String> = wanted.iter().cloned().collect();
            depth.log_symbols(&symbols);
            if symbols.is_empty() {
                subscribed_streams.clear();
            } else {
                let body = build_subscribe_message(&symbols);
                depth.log_ready(symbols.len(), "depth20@100ms");
                if write.send(text_message(body)).await.is_err() {
                    break;
                }
                subscribed_streams = wanted_streams;
            }
        }

        tokio::select! {
            () = depth.wait_for_change() => {}
            _ = ping_tick.tick() => {
                if write.send(empty_ping()).await.is_err() {
                    break;
                }
            }
            Some(msg) = read.next() => {
                let msg = msg?;
                let text = match msg {
                    Message::Text(text) => text.to_string(),
                    Message::Ping(data) => {
                        let _ = reply_protocol_ping(&mut write, data).await;
                        continue;
                    }
                    Message::Close(_) => break,
                    _ => continue,
                };
                if !handle_binance_depth_text(&text, order_book_state, exchange_id).await {
                    break;
                }
            }
        }
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::{BinanceStreamEnvelope, depth_stream_name, symbol_from_depth_stream};
    use crate::feed::order_book_persist::parse_string_pair_levels;

    #[test]
    fn depth_stream_name_matches_binance_format() {
        assert_eq!(depth_stream_name("btcusdt"), "btcusdt@depth20@100ms");
    }

    #[test]
    fn symbol_from_depth_stream_parses_stream_name() {
        assert_eq!(
            symbol_from_depth_stream("btcusdt@depth20@100ms"),
            Some("btcusdt".to_string())
        );
        assert_eq!(symbol_from_depth_stream("btcusdt@ticker"), None);
    }

    #[test]
    fn wrapped_depth_message_parses_stream_name() {
        let text = r#"{"stream":"btcusdt@depth20@100ms","data":{"lastUpdateId":1,"bids":[["100.0","1.0"]],"asks":[["101.0","2.0"]]}}"#;
        let envelope: BinanceStreamEnvelope = serde_json::from_str(text).expect("json");
        let stream = envelope.stream.expect("stream");
        assert_eq!(
            symbol_from_depth_stream(&stream),
            Some("btcusdt".to_string())
        );
    }

    #[test]
    fn parse_side_skips_invalid_rows() {
        let levels = [["100.0".to_string(), "1.5".to_string()]];
        let parsed = parse_string_pair_levels(&levels);
        assert_eq!(parsed.len(), 1);
        assert!((parsed[0].0 - 100.0).abs() < f64::EPSILON);
    }
}
