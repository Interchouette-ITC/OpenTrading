// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! `KuCoin` WebSocket ticker feed. Fetches token from bullet-public, connects, subscribes to registry
//! symbols (format BTC-USDT), parses messages, updates state. Reconnects with new token on disconnect.

use super::order_book_persist::{parse_json_string_pair_levels, persist_spot_order_book};
use super::orderbook_subscription::OrderBookSubscriptionRegistry;
use super::state::{OrderBookState, TickerState};
use super::subscription::SubscriptionRegistry;
use super::subscription_union::{merged_spot_symbols, wait_until_merged_spot_symbols};
use super::utc_midnight;
use super::ws_keepalive::text_message;
use crate::util::body_preview_str;
use crate::{KucoinClient, Ticker24h};
use futures_util::{SinkExt, StreamExt};
use serde::Deserialize;
use std::collections::HashSet;
use std::sync::Arc;
use std::time::Duration;
use tokio_tungstenite::{
    connect_async, tungstenite::Message, tungstenite::protocol::frame::CloseFrame,
};

const BULLET_PUBLIC_URL: &str = "https://api.kucoin.com/api/v1/bullet-public";
const MIN_PING_PERIOD_SECS: u64 = 5;
const TOPIC_PREFIX_CANDLES: &str = "/market/candles:";
const TOPIC_PREFIX_SNAPSHOT: &str = "/market/snapshot:";

#[derive(Debug, Deserialize)]
struct BulletResponse {
    data: BulletData,
}

#[derive(Debug, Deserialize)]
struct BulletData {
    token: String,
    #[serde(rename = "instanceServers")]
    instance_servers: Vec<InstanceServer>,
}

#[derive(Clone, Debug, Deserialize)]
struct InstanceServer {
    endpoint: String,
    #[serde(default)]
    _encrypt: bool,
    #[serde(default)]
    protocol: String,
    /// Server ping interval in ms; client should send ping within this. Default `KUCOIN_DEFAULT_PING_INTERVAL_MS`.
    #[serde(rename = "pingInterval", default = "default_ping_interval")]
    ping_interval: u64,
}

const KUCOIN_DEFAULT_PING_INTERVAL_MS: u64 = 18_000;

const fn default_ping_interval() -> u64 {
    KUCOIN_DEFAULT_PING_INTERVAL_MS
}

/// Application-level ping; reply with {"type":"pong","id":<id>} to keep connection alive.
#[derive(Debug, Deserialize)]
struct KucoinPing {
    #[serde(rename = "type")]
    msg_type: Option<String>,
    id: Option<String>,
}

#[derive(Debug, Deserialize)]
struct KucoinWsMessage {
    #[serde(rename = "type")]
    msg_type: Option<String>,
    #[serde(rename = "topic")]
    topic: Option<String>,
    data: Option<KucoinTickerData>,
}

/// `KuCoin` ticker push data: price, size, and optionally changePrice (`rolling_24h_open` = price - changePrice).
#[derive(Debug, Deserialize)]
struct KucoinTickerData {
    #[serde(default)]
    price: String,
    #[serde(default)]
    size: String,
    #[serde(rename = "changePrice", default)]
    change_price: Option<String>,
}

/// Registry symbol (BASE+QUOTE, e.g. btcusdt, ethusdc) -> `KuCoin` topic symbol "BASE-QUOTE".
fn to_kucoin_symbol(s: &str) -> String {
    crate::symbol_to_product_id(s).unwrap_or_else(|| s.trim().to_uppercase())
}

/// `KuCoin` symbol "BASE-QUOTE" -> state symbol "basequote" (lowercase).
fn from_kucoin_symbol(s: &str) -> String {
    crate::symbol_from_product_id(s).to_lowercase()
}

/// Topic "/market/ticker:BTC-USDT" (single) or "/market/ticker:BTC-USDT,ETH-USDT" (multi). Push has one symbol per message in topic.
fn symbol_from_topic(topic: &str) -> Option<String> {
    const PREFIX: &str = "/market/ticker:";
    let rest = topic.strip_prefix(PREFIX)?.trim();
    let first = rest.split(',').next()?;
    Some(from_kucoin_symbol(first)).filter(|s| !s.is_empty())
}

/// Fetch initial UTC midnight price from REST API (1h candles + `find_utc_midnight_price`, same as REST).
async fn fetch_initial_midnight_price(symbol_kucoin: &str) -> Option<f64> {
    let client = KucoinClient::new();
    let symbol_state = from_kucoin_symbol(symbol_kucoin);
    tracing::debug!(
        symbol = %symbol_kucoin,
        "KuCoin: fetching initial UTC midnight price from REST snapshot"
    );
    match client.get_price_at_utc_midnight(&symbol_state).await {
        Ok(price) if price > 0.0 => {
            super::logging::utc_midnight_price_stored("KuCoin", symbol_kucoin, price);
            Some(price)
        }
        Ok(price) => {
            tracing::warn!(
                symbol = %symbol_kucoin,
                price = price,
                exchange = "KuCoin",
                "KuCoin: REST snapshot returned invalid price (<= 0)"
            );
            None
        }
        Err(error) => {
            super::logging::utc_midnight_price_failed("KuCoin", symbol_kucoin, &error);
            None
        }
    }
}

/// Run the `KuCoin` ticker feed: fetch token, connect, subscribe to registry symbols for `exchange_id`,
/// process messages, resubscribe when registry changes, reconnect on disconnect.
pub async fn run_kucoin_feed(
    state: TickerState,
    order_book_state: OrderBookState,
    registry: Arc<SubscriptionRegistry>,
    order_book_registry: Arc<OrderBookSubscriptionRegistry>,
    exchange_id: u64,
    tick_tx: tokio::sync::broadcast::Sender<(String, u64)>,
) {
    super::run_with_backoff::run_with_reconnect("KuCoin", false, || {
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

async fn fetch_token_and_endpoint()
-> Result<(String, u64), Box<dyn std::error::Error + Send + Sync>> {
    let client = reqwest::Client::new();
    let res = client
        .post(BULLET_PUBLIC_URL)
        .json(&serde_json::json!({}))
        .send()
        .await?;
    let body: BulletResponse = res.json().await?;
    let servers = body.data.instance_servers;
    let server = servers
        .iter()
        .find(|s| s.protocol == "websocket" || s.endpoint.starts_with("wss://"))
        .or_else(|| servers.first())
        .ok_or_else(|| std::io::Error::new(std::io::ErrorKind::InvalidData, "no instance server"))?
        .clone();
    let endpoint = if server.endpoint.contains('?') {
        format!("{}&token={}", server.endpoint, body.data.token)
    } else {
        format!("{}?token={}", server.endpoint, body.data.token)
    };
    let ping_interval_ms = server.ping_interval;
    tracing::debug!(
        ping_interval_ms,
        "KuCoin feed: bullet token and endpoint fetched"
    );
    Ok((endpoint, ping_interval_ms))
}

fn log_close_frame(frame: Option<&CloseFrame>) {
    if let Some(f) = frame {
        let code: u16 = f.code.into();
        let reason: &str = f.reason.as_ref();
        tracing::warn!(
            code,
            reason = %reason,
            "KuCoin feed: server sent close frame"
        );
    } else {
        tracing::warn!("KuCoin feed: server sent close frame (no code/reason)");
    }
}

async fn do_kucoin_rest_snapshot(state: &TickerState, list: &[String], exchange_id: u64) {
    for symbol_kucoin in list {
        let symbol_state = from_kucoin_symbol(symbol_kucoin);
        if let Some(price) = fetch_initial_midnight_price(symbol_kucoin).await {
            state
                .set_utc_midnight_price(symbol_state.clone(), exchange_id, price)
                .await;
        }
    }
}

/// Returns subscription message bodies (ticker first, then per-symbol candle, snapshot, level2). Caller sends each.
fn kucoin_subscription_bodies(list: &[String]) -> Vec<String> {
    let now_ms = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .expect("time before UNIX_EPOCH")
        .as_millis();
    let ticker_topic = format!("/market/ticker:{}", list.join(","));
    let mut out = vec![
        serde_json::json!({
            "id": now_ms,
            "type": "subscribe",
            "topic": ticker_topic,
            "response": true
        })
        .to_string(),
    ];
    for symbol_kucoin in list {
        let candle_topic = format!("{TOPIC_PREFIX_CANDLES}{symbol_kucoin}_1day");
        let id = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .expect("time before UNIX_EPOCH")
            .as_millis();
        out.push(
            serde_json::json!({
                "id": id,
                "type": "subscribe",
                "topic": candle_topic,
                "response": true
            })
            .to_string(),
        );
        let snapshot_topic = format!("{TOPIC_PREFIX_SNAPSHOT}{symbol_kucoin}");
        let id2 = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .expect("time before UNIX_EPOCH")
            .as_millis();
        out.push(
            serde_json::json!({
                "id": id2,
                "type": "subscribe",
                "topic": snapshot_topic,
                "response": true
            })
            .to_string(),
        );
        let level2_topic = format!("/spotMarket/level2Depth5:{symbol_kucoin}");
        let id3 = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .expect("time before UNIX_EPOCH")
            .as_millis();
        out.push(
            serde_json::json!({
                "id": id3,
                "type": "subscribe",
                "topic": level2_topic,
                "response": true
            })
            .to_string(),
        );
    }
    out
}

async fn handle_kucoin_message_value(
    ws: &serde_json::Value,
    state: &TickerState,
    order_book_state: &OrderBookState,
    exchange_id: u64,
    tick_tx: &tokio::sync::broadcast::Sender<(String, u64)>,
) {
    let msg_type = ws.get("type").and_then(|v| v.as_str());
    let topic_str = ws.get("topic").and_then(|v| v.as_str());
    if msg_type == Some("ack") {
        return;
    }
    if msg_type == Some("error") {
        tracing::warn!("KuCoin: error message received");
        return;
    }
    if msg_type != Some("message") {
        return;
    }
    let Some(topic) = topic_str else { return };
    if topic.starts_with(TOPIC_PREFIX_CANDLES) {
        if let Some(symbol_kucoin) = topic
            .strip_prefix(TOPIC_PREFIX_CANDLES)
            .and_then(|s| s.split('_').next())
        {
            let symbol = from_kucoin_symbol(symbol_kucoin);
            if let Some(data_val) = ws.get("data")
                && let Some(candles_arr) = data_val.get("candles").and_then(|v| v.as_array())
                && let Some(candle_str) = candles_arr.get(1).and_then(|v| v.as_str())
            {
                let open_price_midnight = utc_midnight::parse_f64(candle_str);
                if open_price_midnight > 0.0 {
                    state
                        .set_utc_midnight_price(symbol.clone(), exchange_id, open_price_midnight)
                        .await;
                }
            }
        }
        return;
    }
    if topic.starts_with(TOPIC_PREFIX_SNAPSHOT) {
        if let Some(symbol_kucoin) = topic.strip_prefix(TOPIC_PREFIX_SNAPSHOT) {
            let symbol = from_kucoin_symbol(symbol_kucoin);
            if let Some(outer) = ws.get("data").and_then(|v| v.get("data")) {
                let open_24h = outer
                    .get("marketChange24h")
                    .and_then(|m| m.get("open"))
                    .and_then(|v| {
                        v.as_f64()
                            .or_else(|| v.as_str().map(utc_midnight::parse_f64))
                    })
                    .filter(|&v| v > 0.0);
                let open_24h = open_24h.or_else(|| {
                    let last = outer.get("lastTradedPrice").and_then(|v| {
                        v.as_f64()
                            .or_else(|| v.as_str().map(utc_midnight::parse_f64))
                    })?;
                    let chg = outer.get("changePrice").and_then(|v| {
                        v.as_f64()
                            .or_else(|| v.as_str().map(utc_midnight::parse_f64))
                    })?;
                    let v = last - chg;
                    if v > 0.0 && v.is_finite() {
                        Some(v)
                    } else {
                        None
                    }
                });
                if let Some(v) = open_24h {
                    state
                        .set_rolling_24h_open(symbol.clone(), exchange_id, v)
                        .await;
                }
            }
        }
        return;
    }
    if topic.starts_with("/spotMarket/level2Depth5:") {
        handle_kucoin_level2_message(ws, state, order_book_state, exchange_id, tick_tx, topic)
            .await;
    }
}

async fn handle_kucoin_level2_message(
    ws: &serde_json::Value,
    state: &TickerState,
    order_book_state: &OrderBookState,
    exchange_id: u64,
    tick_tx: &tokio::sync::broadcast::Sender<(String, u64)>,
    topic: &str,
) {
    let Some(symbol_list) = topic.strip_prefix("/spotMarket/level2Depth5:") else {
        return;
    };
    let symbol_kucoin = symbol_list.split(',').next().unwrap_or(symbol_list);
    let symbol = from_kucoin_symbol(symbol_kucoin);
    let Some(data) = ws.get("data") else {
        return;
    };
    let bids = parse_json_string_pair_levels(data.get("bids"));
    let asks = parse_json_string_pair_levels(data.get("asks"));
    persist_spot_order_book(order_book_state, &symbol, exchange_id, &bids, &asks, None).await;
    let bid = bids.first().map(|level| level.0);
    let ask = asks.first().map(|level| level.0);
    if let Some(mut ticker) = state.get(&symbol, exchange_id).await {
        ticker.bid_price = bid;
        ticker.ask_price = ask;
        state.set(symbol.clone(), exchange_id, ticker).await;
        let _ = tick_tx.send((symbol, exchange_id));
    }
}

async fn handle_kucoin_ticker_message(
    ws: KucoinWsMessage,
    state: &TickerState,
    exchange_id: u64,
    tick_tx: &tokio::sync::broadcast::Sender<(String, u64)>,
) {
    if ws.msg_type.as_deref() != Some("message") {
        return;
    }
    let Some(ref topic) = ws.topic else { return };
    if topic.starts_with(TOPIC_PREFIX_CANDLES)
        || topic.starts_with(TOPIC_PREFIX_SNAPSHOT)
        || topic.starts_with("/spotMarket/level2Depth5:")
    {
        return;
    }
    let Some(symbol) = symbol_from_topic(topic) else {
        return;
    };
    let Some(data) = ws.data else { return };
    let last_price = utc_midnight::parse_f64(&data.price);
    let vol = utc_midnight::parse_f64(&data.size);
    let price_24h_at_midnight = state.get_utc_midnight_price(&symbol, exchange_id).await;
    let from_ticker = data
        .change_price
        .as_deref()
        .map(utc_midnight::parse_f64)
        .filter(|cp| cp.is_finite())
        .map(|change_price| last_price - change_price)
        .filter(|v| *v > 0.0);
    let from_cache = state.get_rolling_24h_open(&symbol, exchange_id).await;
    let rolling_24h_open = from_ticker.or(from_cache);
    let existing = state.get(&symbol, exchange_id).await;
    let (bid_price, ask_price) = existing.map_or((None, None), |t| (t.bid_price, t.ask_price));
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
        last_price_display: Some(data.price.clone()),
        volume: vol,
        price_at_utc_midnight: price_24h_at_midnight,
        bid_price,
        ask_price,
        extended: Some(extended),
    };
    state.set(symbol.clone(), exchange_id, ticker).await;
    let _ = tick_tx.send((symbol, exchange_id));
}

async fn handle_kucoin_text(
    text: &str,
    state: &TickerState,
    order_book_state: &OrderBookState,
    exchange_id: u64,
    tick_tx: &tokio::sync::broadcast::Sender<(String, u64)>,
) {
    if let Ok(ws) = serde_json::from_str::<serde_json::Value>(text) {
        let msg_type = ws.get("type").and_then(|v| v.as_str());
        let topic_str = ws.get("topic").and_then(|v| v.as_str());
        let subject = ws.get("subject").and_then(|v| v.as_str());
        if msg_type != Some("ack")
            && msg_type != Some("ping")
            && msg_type != Some("pong")
            && msg_type != Some("message")
        {
            tracing::info!(
                msg_type = ?msg_type,
                topic = ?topic_str,
                subject = ?subject,
                raw_msg = %body_preview_str(text),
                "KuCoin: unexpected message type"
            );
        }
        handle_kucoin_message_value(&ws, state, order_book_state, exchange_id, tick_tx).await;
    }
    if let Ok(ws) = serde_json::from_str::<KucoinWsMessage>(text) {
        handle_kucoin_ticker_message(ws, state, exchange_id, tick_tx).await;
    }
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
    let (endpoint, ping_interval_ms) = fetch_token_and_endpoint().await?;
    let (ws_stream, _) = connect_async(&endpoint).await?;
    let (mut write, mut read) = ws_stream.split();

    loop {
        let Some(msg) = read.next().await else {
            return Err(std::io::Error::new(
                std::io::ErrorKind::UnexpectedEof,
                "stream ended before welcome",
            )
            .into());
        };
        let msg = msg?;
        let text = match msg {
            Message::Text(t) => t.to_string(),
            Message::Ping(data) => {
                let _ = write.send(Message::Pong(data)).await;
                continue;
            }
            Message::Close(frame) => {
                log_close_frame(frame.as_ref());
                return Err(std::io::Error::new(
                    std::io::ErrorKind::ConnectionReset,
                    "closed before welcome",
                )
                .into());
            }
            _ => continue,
        };
        if let Ok(ws) = serde_json::from_str::<KucoinWsMessage>(&text)
            && ws.msg_type.as_deref() == Some("welcome")
        {
            tracing::debug!("KuCoin feed: welcome received");
            break;
        }
    }

    run_kucoin_main_loop(KuCoinMainLoop {
        state,
        order_book_state,
        registry,
        order_book_registry,
        exchange_id,
        tick_tx,
        ping_interval_ms,
        write: &mut write,
        read: &mut read,
    })
    .await
}

struct KuCoinMainLoop<'a> {
    state: &'a TickerState,
    order_book_state: &'a OrderBookState,
    registry: &'a SubscriptionRegistry,
    order_book_registry: &'a OrderBookSubscriptionRegistry,
    exchange_id: u64,
    tick_tx: &'a tokio::sync::broadcast::Sender<(String, u64)>,
    ping_interval_ms: u64,
    write: &'a mut futures_util::stream::SplitSink<
        tokio_tungstenite::WebSocketStream<
            tokio_tungstenite::MaybeTlsStream<tokio::net::TcpStream>,
        >,
        tokio_tungstenite::tungstenite::Message,
    >,
    read: &'a mut futures_util::stream::SplitStream<
        tokio_tungstenite::WebSocketStream<
            tokio_tungstenite::MaybeTlsStream<tokio::net::TcpStream>,
        >,
    >,
}

async fn run_kucoin_main_loop(
    ctx: KuCoinMainLoop<'_>,
) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    let KuCoinMainLoop {
        state,
        order_book_state,
        registry,
        order_book_registry,
        exchange_id,
        tick_tx,
        ping_interval_ms,
        write,
        read,
    } = ctx;
    let mut subscribed: HashSet<String> = HashSet::new();
    let ping_period =
        Duration::from_millis(ping_interval_ms / 2).max(Duration::from_secs(MIN_PING_PERIOD_SECS));
    let mut ping_tick = tokio::time::interval(ping_period);
    ping_tick.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
    ping_tick.tick().await;

    let mut disconnect_reason: Option<String> = None;

    loop {
        let wanted = merged_spot_symbols(registry, order_book_registry, exchange_id).await;
        if wanted != subscribed {
            let symbols: Vec<String> = wanted.iter().cloned().collect();
            super::logging::watchlist_updated("KuCoin", exchange_id, &symbols);
            if !symbols.is_empty() {
                let wire_symbols: Vec<String> =
                    symbols.iter().map(|s| to_kucoin_symbol(s)).collect();
                do_kucoin_rest_snapshot(state, &wire_symbols, exchange_id).await;
                let bodies = kucoin_subscription_bodies(&wire_symbols);
                let mut send_ok = true;
                for body in bodies {
                    if write.send(text_message(body)).await.is_err() {
                        send_ok = false;
                        break;
                    }
                }
                if !send_ok {
                    disconnect_reason = Some("subscribe send failed".to_string());
                    break;
                }
                super::logging::websocket_ready(
                    "KuCoin",
                    exchange_id,
                    symbols.len(),
                    "candles + ticker + snapshot + level2",
                );
            }
            subscribed = wanted;
        }

        tokio::select! {
            () = registry.wait_for_change() => {}
            () = order_book_registry.wait_for_change() => {}
            _ = ping_tick.tick() => {
                let id = std::time::SystemTime::now()
                    .duration_since(std::time::UNIX_EPOCH)
                    .expect("time before UNIX_EPOCH")
                    .as_millis();
                let ping = serde_json::json!({ "type": "ping", "id": id.to_string() });
                if let Err(e) = write.send(text_message(ping.to_string())).await {
                    disconnect_reason = Some(format!("client ping send failed: {e}"));
                    break;
                }
            }
            Some(msg) = read.next() => {
                let msg = msg?;
                let text = match msg {
                    Message::Text(t) => t.to_string(),
                    Message::Ping(data) => {
                        let _ = write.send(Message::Pong(data)).await;
                        continue;
                    }
                    Message::Close(frame) => {
                        log_close_frame(frame.as_ref());
                          let reason = frame.as_ref().map_or_else(
                            || "no frame".to_string(),
                            |f| format!("code={} reason={}", u16::from(f.code), f.reason),
                          );
                        disconnect_reason = Some(format!("server closed: {reason}"));
                        break;
                    }
                    _ => continue,
                };

                if let Ok(ping) = serde_json::from_str::<KucoinPing>(&text)
                    && ping.msg_type.as_deref() == Some("ping") {
                        let pong = serde_json::json!({ "type": "pong", "id": ping.id });
                        let _ = write.send(text_message(pong.to_string())).await;
                        continue;
                    }

                handle_kucoin_text(&text, state, order_book_state, exchange_id, tick_tx).await;
            }
        }

        if disconnect_reason.is_some() {
            break;
        }
    }

    let reason = disconnect_reason.unwrap_or_else(|| "loop exited without reason".to_string());
    Err(reason.into())
}
