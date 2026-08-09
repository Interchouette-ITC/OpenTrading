// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! HTX (Huobi) spot public WebSocket feed (gzip-compressed messages).

use super::order_book_persist::persist_spot_order_book;
use super::orderbook_subscription::OrderBookSubscriptionRegistry;
use super::state::{OrderBookState, TickerState};
use super::subscription::SubscriptionRegistry;
use super::subscription_union::{merged_spot_symbols, wait_until_merged_spot_symbols};
use super::ws_keepalive::text_message;
use crate::{HtxClient, Ticker24h};
use flate2::read::GzDecoder;
use futures_util::{SinkExt, StreamExt};
use serde::Deserialize;
use std::collections::HashSet;
use std::io::Read;
use std::sync::Arc;
use tokio_tungstenite::{connect_async, tungstenite::Message};

const HTX_WS_URL: &str = "wss://api.huobi.pro/ws";

type WsWrite = futures_util::stream::SplitSink<
    tokio_tungstenite::WebSocketStream<tokio_tungstenite::MaybeTlsStream<tokio::net::TcpStream>>,
    Message,
>;
type WsRead = futures_util::stream::SplitStream<
    tokio_tungstenite::WebSocketStream<tokio_tungstenite::MaybeTlsStream<tokio::net::TcpStream>>,
>;

#[derive(Debug, Deserialize)]
struct HtxWsDepthMsg {
    ch: Option<String>,
    tick: Option<HtxWsDepthTick>,
}

#[derive(Debug, Deserialize)]
struct HtxWsDepthTick {
    bids: Vec<[f64; 2]>,
    asks: Vec<[f64; 2]>,
    ts: Option<i64>,
}

#[derive(Debug, Deserialize)]
struct HtxWsTickerMsg {
    ch: Option<String>,
    tick: Option<HtxWsTick>,
}

#[derive(Debug, Deserialize)]
struct HtxWsTick {
    open: f64,
    high: f64,
    low: f64,
    close: f64,
    amount: f64,
    vol: f64,
    count: i64,
    bid: f64,
    ask: f64,
}

#[derive(Debug, Deserialize)]
struct HtxWsKlineMsg {
    ch: Option<String>,
    tick: Option<HtxWsKlineTick>,
}

#[derive(Debug, Deserialize)]
struct HtxWsKlineTick {
    open: f64,
}

#[derive(Debug, Deserialize)]
struct HtxWsPing {
    ping: Option<i64>,
}

enum IncomingAction {
    Continue,
    Disconnect,
}

fn decode_ws_payload(data: &[u8]) -> Option<String> {
    let mut decoder = GzDecoder::new(data);
    let mut text = String::new();
    decoder.read_to_string(&mut text).ok()?;
    Some(text)
}

fn symbol_from_channel(ch: &str) -> Option<String> {
    let rest = ch.strip_prefix("market.")?;
    let symbol = rest.split('.').next()?;
    Some(symbol.to_lowercase())
}

fn build_htx_subscription_messages(list: &[String]) -> Vec<String> {
    let mut out = Vec::with_capacity(list.len().saturating_mul(3));
    let mut id = 1_i64;
    for symbol in list {
        let sym = symbol.to_lowercase();
        out.push(
            serde_json::json!({"sub": format!("market.{sym}.ticker"), "id": id.to_string()})
                .to_string(),
        );
        id += 1;
        out.push(
            serde_json::json!({"sub": format!("market.{sym}.kline.1day"), "id": id.to_string()})
                .to_string(),
        );
        id += 1;
        out.push(
            serde_json::json!({"sub": format!("market.{sym}.depth.step0"), "id": id.to_string()})
                .to_string(),
        );
        id += 1;
    }
    out
}

async fn fetch_htx_midnight_prices(state: &TickerState, list: &[String], exchange_id: u64) {
    let client = HtxClient::new();
    for symbol in list {
        match client.get_price_at_utc_midnight(symbol).await {
            Ok(price) => {
                state
                    .set_utc_midnight_price(symbol.clone(), exchange_id, price)
                    .await;
                super::logging::utc_midnight_price_stored("HTX", symbol, price);
            }
            Err(error) => {
                super::logging::utc_midnight_price_failed("HTX", symbol, &error);
            }
        }
    }
}

pub async fn run_htx_feed(
    state: TickerState,
    order_book_state: OrderBookState,
    registry: Arc<SubscriptionRegistry>,
    order_book_registry: Arc<OrderBookSubscriptionRegistry>,
    exchange_id: u64,
    tick_tx: tokio::sync::broadcast::Sender<(String, u64)>,
) {
    super::run_with_backoff::run_with_reconnect("HTX", true, || {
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

fn depth_levels_from_htx(rows: &[[f64; 2]]) -> Vec<(f64, f64)> {
    rows.iter()
        .filter_map(|row| {
            let price = row.first().copied().filter(|v| v.is_finite())?;
            let quantity = row.get(1).copied().filter(|v| v.is_finite() && *v > 0.0)?;
            Some((price, quantity))
        })
        .collect()
}

async fn handle_htx_depth(text: &str, order_book_state: &OrderBookState, exchange_id: u64) -> bool {
    let Ok(msg) = serde_json::from_str::<HtxWsDepthMsg>(text) else {
        return false;
    };
    let Some(ch) = msg.ch else {
        return false;
    };
    if !ch.contains(".depth.") {
        return false;
    }
    let Some(symbol) = symbol_from_channel(&ch) else {
        return false;
    };
    let Some(tick) = msg.tick else {
        return false;
    };
    let bids = depth_levels_from_htx(&tick.bids);
    let asks = depth_levels_from_htx(&tick.asks);
    persist_spot_order_book(
        order_book_state,
        &symbol,
        exchange_id,
        &bids,
        &asks,
        tick.ts,
    )
    .await;
    true
}

async fn handle_htx_text(
    text: &str,
    state: &TickerState,
    order_book_state: &OrderBookState,
    exchange_id: u64,
    tick_tx: &tokio::sync::broadcast::Sender<(String, u64)>,
) -> Option<String> {
    if let Ok(ping) = serde_json::from_str::<HtxWsPing>(text) {
        if let Some(ts) = ping.ping {
            return Some(serde_json::json!({"pong": ts}).to_string());
        }
        return None;
    }

    if handle_htx_depth(text, order_book_state, exchange_id).await {
        return None;
    }

    if let Ok(kline) = serde_json::from_str::<HtxWsKlineMsg>(text) {
        if kline
            .ch
            .as_deref()
            .is_some_and(|c| c.contains(".kline.1day"))
            && let (Some(ch), Some(tick)) = (kline.ch, kline.tick)
            && let Some(symbol) = symbol_from_channel(&ch)
            && tick.open > 0.0
        {
            state
                .set_utc_midnight_price(symbol, exchange_id, tick.open)
                .await;
        }
        return None;
    }

    let Ok(msg) = serde_json::from_str::<HtxWsTickerMsg>(text) else {
        return None;
    };
    let ch = msg.ch?;
    if !ch.contains(".ticker") {
        return None;
    }
    let symbol = symbol_from_channel(&ch)?;
    let tick = msg.tick?;
    let rolling_24h_open = if tick.open > 0.0 {
        Some(tick.open)
    } else {
        None
    };
    let price_24h_at_midnight = state
        .get_utc_midnight_price(&symbol, exchange_id)
        .await
        .unwrap_or_else(|| rolling_24h_open.unwrap_or(tick.close));
    let ticker = Ticker24h {
        symbol: symbol.clone(),
        last_price: tick.close,
        last_price_display: Some(tick.close.to_string()),
        volume: tick.amount,
        price_at_utc_midnight: Some(price_24h_at_midnight),
        bid_price: Some(tick.bid).filter(|v| v.is_finite() && *v > 0.0),
        ask_price: Some(tick.ask).filter(|v| v.is_finite() && *v > 0.0),
        extended: Some(crate::TickerExtended {
            high_24h: Some(tick.high),
            low_24h: Some(tick.low),
            weighted_avg_price: None,
            prev_day_close: None,
            quote_volume: Some(tick.vol),
            num_trades: Some(tick.count.cast_unsigned()),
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
    None
}

async fn process_htx_incoming(
    msg: Message,
    write: &mut WsWrite,
    state: &TickerState,
    order_book_state: &OrderBookState,
    exchange_id: u64,
    tick_tx: &tokio::sync::broadcast::Sender<(String, u64)>,
) -> Result<IncomingAction, Box<dyn std::error::Error + Send + Sync>> {
    let text = match msg {
        Message::Text(t) => t.to_string(),
        Message::Binary(data) => decode_ws_payload(&data).unwrap_or_default(),
        Message::Ping(data) => {
            let _ = write.send(Message::Pong(data)).await;
            return Ok(IncomingAction::Continue);
        }
        Message::Close(_) => return Ok(IncomingAction::Disconnect),
        _ => return Ok(IncomingAction::Continue),
    };
    if text.is_empty() {
        return Ok(IncomingAction::Continue);
    }
    if let Some(pong) = handle_htx_text(&text, state, order_book_state, exchange_id, tick_tx).await
    {
        let _ = write.send(text_message(pong)).await;
    }
    Ok(IncomingAction::Continue)
}

async fn send_htx_texts_interleaved(
    write: &mut WsWrite,
    read: &mut WsRead,
    messages: &[String],
    state: &TickerState,
    order_book_state: &OrderBookState,
    exchange_id: u64,
    tick_tx: &tokio::sync::broadcast::Sender<(String, u64)>,
) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    for body in messages {
        loop {
            tokio::select! {
                biased;
                msg = read.next() => {
                    match msg {
                        None => return Ok(()),
                        Some(Err(error)) => return Err(error.into()),
                        Some(Ok(incoming)) => {
                            if matches!(
                                process_htx_incoming(incoming, write, state, order_book_state, exchange_id, tick_tx).await?,
                                IncomingAction::Disconnect
                            ) {
                                return Ok(());
                            }
                        }
                    }
                }
                result = write.send(text_message(body.clone())) => {
                    if result.is_err() {
                        return Ok(());
                    }
                    break;
                }
            }
        }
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
    let (ws_stream, _) = connect_async(HTX_WS_URL).await?;
    let (mut write, mut read) = ws_stream.split();
    let mut subscribed: HashSet<String> = HashSet::new();

    loop {
        let wanted = merged_spot_symbols(registry, order_book_registry, exchange_id).await;
        if wanted != subscribed {
            let symbols: Vec<String> = wanted.iter().cloned().collect();
            super::logging::watchlist_updated("HTX", exchange_id, &symbols);
            if !symbols.is_empty() {
                let messages = build_htx_subscription_messages(&symbols);
                super::logging::websocket_ready(
                    "HTX",
                    exchange_id,
                    symbols.len(),
                    "ticker + kline.1day + depth.step0",
                );
                send_htx_texts_interleaved(
                    &mut write,
                    &mut read,
                    &messages,
                    state,
                    order_book_state,
                    exchange_id,
                    tick_tx,
                )
                .await?;
                let snapshot_state = state.clone();
                let snapshot_symbols = symbols.clone();
                tokio::spawn(async move {
                    fetch_htx_midnight_prices(&snapshot_state, &snapshot_symbols, exchange_id)
                        .await;
                });
            }
            subscribed = wanted;
        }

        tokio::select! {
            () = registry.wait_for_change() => {}
            () = order_book_registry.wait_for_change() => {}
            msg = read.next() => {
                match msg {
                    None => break,
                    Some(Err(error)) => return Err(error.into()),
                    Some(Ok(incoming)) => {
                        if matches!(
                            process_htx_incoming(incoming, &mut write, state, order_book_state, exchange_id, tick_tx).await?,
                            IncomingAction::Disconnect
                        ) {
                            break;
                        }
                    }
                }
            }
        }
    }
    Ok(())
}
